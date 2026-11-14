import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import logoLight from "@/assets/student-logo-light.png.asset.json";
import logoDark from "@/assets/student-logo-dark.png.asset.json";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Home,
  CalendarDays,
  BookOpen,
  ClipboardList,
  User,
  GraduationCap,
  CheckSquare,
  FileText,
  Megaphone,
  CalendarHeart,
  Bell,
  Settings,
  Sparkles,
  Shield,
  Presentation,
  Search,
  Moon,
  Sun,
  X,
  LogOut,
  type LucideIcon,
  RotateCcw,
} from "lucide-react";
import { RoleNav, type NavItem, type RoleKind } from "./role-nav";
import { Button } from "@/components/ui/button";
import { useI18n, LANGUAGES, type Lang } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import type { Role } from "@/lib/demo-data";
import { searchContent, type SearchHit } from "@/lib/content-client";
import LatticeLoader from "@/components/ui/LatticeLoader";
import {
  announcements,
  assignments,
  courses,
  events,
  materials,
  teachers,
  courseById,
} from "@/lib/demo-data";

export const roleKind = (role: Role): RoleKind =>
  role === "teacher" ? "teacher" : role === "admin" || role === "superadmin" ? "admin" : "student";

export const roleHome = (role: Role) => {
  const kind = roleKind(role);
  return kind === "teacher" ? "/teacher" : kind === "admin" ? "/admin" : "/";
};

const ROLE_CONFIG: Record<
  RoleKind,
  { brand: string; icon: LucideIcon; main: NavItem[]; more: NavItem[] }
> = {
  student: {
    brand: "Student TM",
    icon: GraduationCap,
    main: [
      { to: "/", icon: Home, key: "nav.home" },
      { to: "/schedule", icon: CalendarDays, key: "nav.schedule" },
      { to: "/courses", icon: BookOpen, key: "nav.courses" },
      { to: "/tasks", icon: ClipboardList, key: "nav.tasks" },
      { to: "/profile", icon: User, key: "nav.profile" },
    ],
    more: [
      { to: "/grades", icon: GraduationCap, key: "nav.grades" },
      { to: "/attendance", icon: CheckSquare, key: "nav.attendance" },
      { to: "/makeups", icon: RotateCcw, key: "nav.makeups" },
      { to: "/exams", icon: FileText, key: "nav.exams" },
      { to: "/materials", icon: BookOpen, key: "nav.materials" },
      { to: "/announcements", icon: Megaphone, key: "nav.announcements" },
      { to: "/events", icon: CalendarHeart, key: "nav.events" },
      { to: "/notifications", icon: Bell, key: "nav.notifications" },
      { to: "/assistant", icon: Sparkles, key: "nav.ai" },
      { to: "/settings", icon: Settings, key: "nav.settings" },
    ],
  },
  teacher: {
    brand: "Teacher TM",
    icon: Presentation,
    main: [
      { to: "/teacher", icon: Presentation, key: "nav.dashboard" },
      { to: "/schedule", icon: CalendarDays, key: "nav.schedule" },
      { to: "/courses", icon: BookOpen, key: "nav.courses" },
      { to: "/materials", icon: FileText, key: "nav.materials" },
      { to: "/tasks", icon: ClipboardList, key: "nav.tasks" },
      { to: "/grades", icon: GraduationCap, key: "nav.grades" },
      { to: "/attendance", icon: CheckSquare, key: "nav.attendance" },
      { to: "/makeups", icon: RotateCcw, key: "nav.makeups" },
      { to: "/announcements", icon: Megaphone, key: "nav.announcements" },
    ],
    more: [
      { to: "/events", icon: CalendarHeart, key: "nav.events" },
      { to: "/notifications", icon: Bell, key: "nav.notifications" },
      { to: "/assistant", icon: Sparkles, key: "nav.ai" },
      { to: "/profile", icon: User, key: "nav.profile" },
      { to: "/settings", icon: Settings, key: "nav.settings" },
    ],
  },
  admin: {
    brand: "Admin TM",
    icon: Shield,
    main: [{ to: "/admin", icon: Shield, key: "nav.controlCenter" }],
    more: [
      { to: "/announcements", icon: Megaphone, key: "nav.announcements" },
      { to: "/events", icon: CalendarHeart, key: "nav.events" },
      { to: "/notifications", icon: Bell, key: "nav.notifications" },
      { to: "/profile", icon: User, key: "nav.profile" },
      { to: "/settings", icon: Settings, key: "nav.settings" },
    ],
  },
};

export function AppShell({ children, allow }: { children: ReactNode; allow?: Role[] }) {
  const { t, lang, setLang } = useI18n();
  const { dark, toggle } = useTheme();
  const { user, ready, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [searchOpen, setSearchOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allowed = !user || !allow || allow.includes(user.role);

  useEffect(() => {
    if (!ready) return;
    if (!user) navigate({ to: "/auth", replace: true });
    else if (!allowed) navigate({ to: roleHome(user.role), replace: true });
  }, [ready, user, allowed, navigate]);

  useEffect(() => {
    if (!ready || !user) {
      setUnread(0);
      return;
    }

    let active = true;
    const refreshUnread = async () => {
      try {
        const response = await fetch("/api/content?type=notifications", { credentials: "include" });
        if (!response.ok) return;
        const payload = (await response.json()) as { items?: Array<{ read: boolean }> };
        if (active) setUnread(payload.items?.filter((item) => !item.read).length ?? 0);
      } catch {
        // Keep the last known badge count while the service is temporarily unavailable.
      }
    };

    void refreshUnread();
    const interval = window.setInterval(() => void refreshUnread(), 30_000);
    window.addEventListener("focus", refreshUnread);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshUnread);
    };
  }, [ready, user?.id]);

  if (!ready || !user || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground transition-colors duration-200">
        <LatticeLoader label={t("loading")} pattern="orbit" color="currentColor" cellSize={7} gap={2} fontSize={14} step={90} showTimer={false} />
      </div>
    );
  }

  const kind = roleKind(user.role);
  const config = ROLE_CONFIG[kind];
  const BrandIcon = config.icon;
  const home = roleHome(user.role);
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  const handleLogout = () => {
    logout();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <div data-role={kind} data-theme={dark ? "dark" : "light"} className="app-shell min-h-screen bg-background text-foreground">
      <div className="md:pl-20 lg:pl-64">
        {/* Sticky header */}
        <header
          className={
            pathname.startsWith("/assistant")
              ? "app-header assistant-top-blur sticky top-0 z-30 border-b border-transparent"
              : "app-header sticky top-0 z-30 border-b border-border/80 bg-background shadow-soft"
          }
        >
          <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 md:h-16 md:px-6 xl:px-10">
            <Link to={home} preload="intent" className="flex shrink-0 items-center" aria-label={config.brand}>
              <img src={logoLight.url} width={640} height={96} alt="Student TM" className="h-6 w-auto dark:hidden" />
              <img src={logoDark.url} width={640} height={100} alt="Student TM" className="hidden h-6 w-auto dark:block" />
            </Link>
            <span className="hidden rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary sm:inline-flex md:hidden">
              {t(`role.${kind}`)}
            </span>
            <Button variant="outline"
              onClick={() => setSearchOpen(true)}
              aria-label={t("search.placeholder")}
              className="glass-control tap-target ml-auto flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted md:w-64 md:justify-start lg:w-80"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden truncate sm:inline">{t("search.placeholder")}</span>
              <kbd className="ml-auto hidden rounded-md border border-border px-1.5 text-[10px] font-medium lg:inline">⌘K</kbd>
            </Button>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              aria-label={t("settings.language")}
              className="glass-control tap-target hidden rounded-xl border border-border bg-card/60 px-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:block"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.code.toUpperCase()}</option>
              ))}
            </select>
            <Button variant="outline" size="icon"
              type="button"
              onClick={toggle}
              aria-label={dark ? "Включить светлую тему" : "Включить ночную тему"}
              title={dark ? "Светлая тема" : "Ночная тема"}
              className="glass-control tap-target flex items-center justify-center rounded-xl border border-border bg-card/60 p-2 text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
            >
              <span key={dark ? "sun" : "moon"} className="block animate-rise">
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </span>
            </Button>
            <Link
              to="/notifications"
              aria-label={t("nav.notifications")}
              onClick={() => toast("Уведомления", { description: unread > 0 ? `У вас ${unread} непрочитанных уведомления` : "Новых уведомлений нет" })}
              className="glass-control tap-target relative flex items-center justify-center rounded-xl border border-border px-3 text-muted-foreground transition-colors hover:bg-muted"
            >
              <Bell className="h-4 w-4" />
              {unread > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                  {unread}
                </span>
              ) : null}
            </Link>
            <Link
              to="/profile"
              aria-label={t("nav.profile")}
              className="hidden shrink-0 items-center gap-2 rounded-xl py-1 pl-1 pr-2 transition-colors hover:bg-muted lg:flex"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{initials}</span>
              <span className="max-w-32 truncate text-sm font-medium">{user.name}</span>
            </Link>
          </div>
        </header>

        <main
          className={`app-main mx-auto max-w-[90rem] px-4 pb-28 pt-5 md:px-6 md:pb-10 md:pt-6 xl:px-10 xl:pt-8${
            pathname.startsWith("/assistant") ? " assistant-main" : ""
          }`}
        >
          {children}
        </main>
      </div>

      <RoleNav
        kind={kind}
        main={config.main}
        more={config.more}
        isActive={isActive}
        userName={user.name}
        initials={initials}
        onLogout={handleLogout}
        dark={dark}
        onToggleTheme={toggle}
      />

      {searchOpen ? <SearchOverlay onClose={() => setSearchOpen(false)} /> : null}
    </div>
  );
}

type SearchResult = { key: string; label: string; hint: string; to: string };

function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Debounced server search across published announcements, events and materials.
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setRemote([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const id = window.setTimeout(() => {
      searchContent(query)
        .then((payload) => setRemote(payload.items))
        .catch(() => setRemote([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q]);

  const localResults = useMemo<SearchResult[]>(() => {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    const out: SearchResult[] = [];
    courses.forEach((c) => {
      if (c.name.toLowerCase().includes(query))
        out.push({ key: `course-${c.id}`, label: c.name, hint: t("nav.courses"), to: "/courses" });
    });
    teachers.forEach((tc) => {
      if (tc.name.toLowerCase().includes(query))
        out.push({ key: `teacher-${tc.id}`, label: tc.name, hint: t("schedule.teacher"), to: "/courses" });
    });
    assignments.forEach((a) => {
      if (a.title.toLowerCase().includes(query))
        out.push({
          key: `task-${a.id}`,
          label: a.title,
          hint: courseById(a.courseId)?.name ?? t("nav.tasks"),
          to: "/tasks",
        });
    });
    materials.forEach((m) => {
      if (m.title.toLowerCase().includes(query))
        out.push({ key: `material-${m.id}`, label: m.title, hint: t("nav.materials"), to: "/materials" });
    });
    announcements.forEach((a) => {
      if (a.title.toLowerCase().includes(query) || a.body.toLowerCase().includes(query))
        out.push({ key: `ann-${a.id}`, label: a.title, hint: t("nav.announcements"), to: "/announcements" });
    });
    events.forEach((e) => {
      if (e.title.toLowerCase().includes(query) || e.description.toLowerCase().includes(query))
        out.push({ key: `event-${e.id}`, label: e.title, hint: t("nav.events"), to: "/events" });
    });
    return out;
  }, [q, t]);

  const results = useMemo<SearchResult[]>(() => {
    const seen = new Set<string>();
    const merged: SearchResult[] = [];
    const push = (r: SearchResult) => {
      const dedupe = `${r.label.toLowerCase()}|${r.to}`;
      if (seen.has(dedupe)) return;
      seen.add(dedupe);
      merged.push(r);
    };
    remote.forEach((hit) =>
      push({ key: `remote-${hit.kind}-${hit.id}`, label: hit.title, hint: hit.hint, to: hit.to }),
    );
    localResults.forEach(push);
    return merged.slice(0, 12);
  }, [remote, localResults]);

  useEffect(() => setActive(0), [results.length, q]);

  const openResult = (index: number) => {
    const target = results[index];
    if (!target) return;
    onClose();
    void navigate({ to: target.to });
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      openResult(active);
    }
  };

  const suggestions = [courses[0]!.name, courses[1]!.name, "Prepare presentation", "English Week"];

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t("search.placeholder")}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-search mx-auto mt-16 w-[min(40rem,92vw)] animate-sheet-enter overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={t("search.placeholder")}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-activedescendant={results[active] ? `search-option-${active}` : undefined}
            className="h-12 flex-1 bg-transparent text-sm outline-none"
          />
          <button
            onClick={onClose}
            aria-label={t("close")}
            className="tap-target text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2" role="listbox">
          {!q ? (
            <>
              <p className="px-3 py-2 text-xs font-medium text-muted-foreground">
                {t("search.suggestions")}
              </p>
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => setQ(s)}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  {s}
                </button>
              ))}
            </>
          ) : results.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {searching ? t("search.searching") : t("search.noResults")}
            </p>
          ) : (
            results.map((r, i) => (
              <Link
                key={r.key}
                id={`search-option-${i}`}
                role="option"
                aria-selected={i === active}
                to={r.to}
                onClick={onClose}
                onMouseEnter={() => setActive(i)}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                  i === active ? "bg-muted" : ""
                }`}
              >
                <span className="min-w-0 truncate font-medium">{r.label}</span>
                <span className="max-w-40 truncate text-xs text-muted-foreground">{r.hint}</span>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
