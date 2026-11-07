// Server-only helpers for /api/* routes: verify the caller's bearer token and
// return a user-scoped client (RLS applies) plus the caller's role.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Actor = {
  id: string;
  name: string;
  email: string;
  role: string;
  groupName: string | null;
  supabase: ReturnType<typeof createUserClient>;
};

function createUserClient(token: string) {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export async function getActor(request: Request): Promise<Actor> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token.split(".").length !== 3) throw new Response("Unauthorized", { status: 401 });

  const supabase = createUserClient(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Response("Unauthorized", { status: 401 });
  const user = data.user;

  const [{ data: role }, { data: profile }] = await Promise.all([
    supabase.rpc("primary_role", { _user_id: user.id }),
    supabase.from("profiles").select("name, email, group_name").eq("user_id", user.id).maybeSingle(),
  ]);

  return {
    id: user.id,
    name: profile?.name || (user.user_metadata?.["name"] as string | undefined) || user.email?.split("@")[0] || "",
    email: profile?.email || user.email || "",
    role: typeof role === "string" ? role : "student",
    groupName: profile?.group_name ?? null,
    supabase,
  };
}

export function isAdmin(actor: Actor) {
  return actor.role === "admin" || actor.role === "superadmin";
}

export function requireRole(actor: Actor, roles: string[]) {
  if (!roles.includes(actor.role)) throw new Response("Forbidden", { status: 403 });
}

export async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
