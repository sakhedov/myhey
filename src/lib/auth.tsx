import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Role } from "./demo-data";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  studentCode?: string;
  phone?: string;
  staffCode?: string;
  office?: string;
  officeHours?: string;
  accessLevel?: string;
}

interface AuthCtx {
  user: SessionUser | null;
  ready: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<{ ok: boolean }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; needsConfirmation?: boolean }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean }>;
  updatePassword: (password: string) => Promise<{ ok: boolean }>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<SessionUser>) => void;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  ready: false,
  login: async () => ({ ok: false }),
  register: async () => ({ ok: false }),
  requestPasswordReset: async () => ({ ok: false }),
  updatePassword: async () => ({ ok: false }),
  logout: async () => {},
  updateUser: () => {},
});

// Attach the signed-in user's token to every same-origin /api/* request so the
// existing screens keep calling fetch("/api/...") unchanged.
let currentToken: string | null = null;
if (typeof window !== "undefined" && !(window as { __apiAuthPatched?: boolean }).__apiAuthPatched) {
  (window as { __apiAuthPatched?: boolean }).__apiAuthPatched = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const isApi = url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`);
    if (isApi && currentToken) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (!headers.has("authorization")) headers.set("authorization", `Bearer ${currentToken}`);
      return originalFetch(input, { ...init, headers });
    }
    return originalFetch(input, init);
  };
}

async function loadUser(session: Session | null): Promise<SessionUser | null> {
  currentToken = session?.access_token ?? null;
  if (!session) return null;
  const meta = session.user.user_metadata ?? {};
  const base = {
    id: session.user.id,
    name: (meta["name"] as string | undefined) ?? session.user.email?.split("@")[0] ?? "",
    email: session.user.email ?? "",
  };
  try {
    const response = await fetch("/api/profile");
    const profile = response.ok ? ((await response.json()) as Partial<SessionUser> | null) : null;
    return { ...base, ...profile, id: base.id, role: (profile?.role as Role | undefined) ?? "student" };
  } catch {
    return { ...base, role: "student" };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let lastUserId: string | null = null;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      currentToken = session?.access_token ?? null;
      const id = session?.user.id ?? null;
      // Token refreshes keep the same user; only reload the profile when the user changes.
      if (id === lastUserId && event !== "USER_UPDATED") return;
      lastUserId = id;
      setTimeout(() => {
        void loadUser(session).then((u) => {
          setUser(u);
          setReady(true);
        });
      }, 0);
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        setUser(null);
        setReady(true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const login = useCallback(async (email: string, password: string, _remember: boolean) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) return { ok: false };
    setUser(await loadUser(data.session));
    return { ok: true };
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: `${window.location.origin}/auth` },
    });
    if (error) return { ok: false };
    if (!data.session) return { ok: true, needsConfirmation: true };
    setUser(await loadUser(data.session));
    return { ok: true };
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth?mode=reset`,
    });
    return { ok: !error };
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return { ok: !error };
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    currentToken = null;
    setUser(null);
  }, []);

  const updateUser = useCallback((patch: Partial<SessionUser>) => setUser((current) => (current ? { ...current, ...patch } : current)), []);

  return (
    <Ctx.Provider value={{ user, ready, login, register, requestPasswordReset, updatePassword, logout, updateUser }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
