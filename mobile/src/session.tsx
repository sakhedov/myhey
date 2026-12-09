import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Uniwind } from "uniwind";

export type DemoRole = "student" | "teacher" | "admin";
export type ThemePref = "system" | "light" | "dark";

export const DEMO_ACCOUNTS: { role: DemoRole; name: string; email: string; color: string }[] = [
  { role: "student", name: "Abbaskaramzad Suleyman", email: "student@student.tm", color: "#3B82F6" },
  { role: "teacher", name: "Teacher Demo", email: "teacher@student.tm", color: "#10B981" },
  { role: "admin", name: "Admin Demo", email: "admin@student.tm", color: "#8B5CF6" },
];

type Ctx = {
  ready: boolean;
  role: DemoRole | null;
  signIn: (r: DemoRole) => void;
  signOut: () => void;
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;
};
const SessionCtx = createContext<Ctx>(null as unknown as Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<DemoRole | null>(null);
  const [theme, setThemeState] = useState<ThemePref>("dark");

  useEffect(() => {
    Promise.all([AsyncStorage.getItem("stm.role"), AsyncStorage.getItem("stm.theme")]).then(([r, t]) => {
      if (r === "student" || r === "teacher" || r === "admin") setRole(r);
      const th = t === "light" || t === "system" ? t : "dark";
      setThemeState(th);
      Uniwind.setTheme(th);
      setReady(true);
    });
  }, []);

  const value: Ctx = {
    ready,
    role,
    signIn: (r) => { setRole(r); void AsyncStorage.setItem("stm.role", r); },
    signOut: () => { setRole(null); void AsyncStorage.removeItem("stm.role"); },
    theme,
    setTheme: (t) => { setThemeState(t); Uniwind.setTheme(t); void AsyncStorage.setItem("stm.theme", t); },
  };
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);
export const accountFor = (r: DemoRole) => DEMO_ACCOUNTS.find((a) => a.role === r)!;
