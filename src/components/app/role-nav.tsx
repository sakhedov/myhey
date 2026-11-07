import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { LogOut, Moon, Sun, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const MobileGlassNav = lazy(() => import("./mobile-glass-nav"));

export type NavItem = { to: string; icon: LucideIcon; key: string };
export type RoleKind = "student" | "teacher" | "admin";

interface RoleNavProps {
  kind: RoleKind;
  main: NavItem[];
  more: NavItem[];
  isActive: (to: string) => boolean;
  userName: string;
  initials: string;
  onLogout: () => void;
  dark: boolean;
  onToggleTheme: () => void;
}

const ACTIVE_STYLES: Record<RoleKind, { phone: string; dock: string; indicator: string }> = {
  student: {
    phone: "bg-primary-soft text-primary",
    dock: "bg-primary text-primary-foreground",
    indicator: "rounded-full",
  },
  teacher: {
    phone: "text-primary",
    dock: "bg-primary-soft text-primary ring-1 ring-primary/40",
    indicator: "rounded-xl",
  },
  admin: {
    phone: "bg-primary text-primary-foreground",
    dock: "bg-primary text-primary-foreground",
    indicator: "rounded-lg",
  },
};

export function RoleNav({
  kind,
  main,
  more,
  isActive,
  userName,
  initials,
  onLogout,
  dark,
  onToggleTheme,
}: RoleNavProps) {
  const { t } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);
  const styles = ACTIVE_STYLES[kind];

  // Keep the admin's key destinations visible in the mobile bottom navigation.
  // Every role gets four main tabs + "More" so the bar layout is identical.
  const all = [...main, ...more];
  const pick = (paths: string[]) =>
    paths.map((p) => all.find((i) => i.to === p)).filter(Boolean) as NavItem[];
  const phoneItems =
    kind === "admin"
      ? pick(["/admin", "/announcements", "/events", "/profile"])
      : kind === "teacher"
        ? pick(["/teacher", "/schedule", "/courses", "/grades"])
        : ([main[0], main[1], main[2], main[4]].filter(Boolean) as NavItem[]);
  const phoneSheet = all.filter((i) => !phoneItems.includes(i));
  const moreActive = more.some((m) => isActive(m.to));

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  return (
    <>
      {/* Phone: full-width tab bar */}
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <MobileGlassNav items={phoneItems} isActive={isActive} moreActive={phoneSheet.some((m) => isActive(m.to))} onMore={() => setSheetOpen(true)} dark={dark} label={t(`role.${kind}`)} />
        </Suspense>
      </ClientOnly>

      {/* Tablet (compact rail) + desktop (full sidebar) */}
      <aside
        aria-label={t(`role.${kind}`)}
        className="app-sidebar fixed inset-y-0 left-0 z-30 hidden w-20 flex-col border-r border-border/80 bg-background md:flex lg:w-64"
      >
        <div className="flex h-16 shrink-0 items-center justify-center px-3 lg:justify-start lg:px-5">
          <span className="rounded-lg bg-primary-soft px-2 py-1 text-[11px] font-semibold text-primary lg:text-xs">
            {t(`role.${kind}`)}
          </span>
        </div>
        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {[
            { items: main, label: null as string | null },
            { items: more, label: t("nav.more") },
          ].map((group, gi) =>
            group.items.length ? (
              <div key={gi} className={gi ? "mt-4 border-t border-border/70 pt-4" : ""}>
                {group.label ? (
                  <p className="mb-2 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground lg:block">
                    {group.label}
                  </p>
                ) : null}
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active = isActive(item.to);
                    return (
                      <li key={item.to}>
                        <Link
                          to={item.to}
                          preload="intent"
                          title={t(item.key)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-11 items-center justify-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors lg:justify-start",
                            active
                              ? "bg-primary text-primary-foreground shadow-soft"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <item.icon className="h-5 w-5 shrink-0 lg:h-4.5 lg:w-4.5" />
                          <span className="sr-only truncate lg:not-sr-only">{t(item.key)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null,
          )}
        </nav>
        <div className="flex shrink-0 flex-col items-center gap-2 border-t border-border/80 p-3 lg:flex-row">
          <Avatar className="size-9 shrink-0" title={userName}>
            <AvatarFallback className="bg-primary-soft text-xs font-semibold text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="hidden min-w-0 flex-1 leading-tight lg:block">
            <p className="truncate text-sm font-semibold">{userName}</p>
            <p className="truncate text-xs text-muted-foreground">{t(`role.${kind}`)}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onLogout}
            title={t("settings.logout")}
            aria-label={t("settings.logout")}
            className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut data-icon="inline-start" />
          </Button>
        </div>
      </aside>

      {sheetOpen ? (
        <div
          className="fixed inset-0 z-40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t("nav.more")}
        >
          <button
            aria-label={t("close")}
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 bg-background/70 backdrop-blur-sm"
          />
          <div className="mobile-more-sheet absolute inset-x-0 bottom-0 max-h-[85dvh] animate-sheet-enter overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-border bg-background/80 p-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-card backdrop-blur-2xl md:inset-x-auto md:bottom-24 md:left-1/2 md:w-[32rem] md:-translate-x-1/2 md:rounded-3xl md:border md:pt-4">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/30 md:hidden" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  {initials}
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-semibold">{userName}</p>
                  <p className="text-xs text-primary">{t(`role.${kind}`)}</p>
                </div>
              </div>
              <button
                onClick={() => setSheetOpen(false)}
                aria-label={t("close")}
                className="tap-target flex items-center justify-center rounded-xl text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {phoneSheet.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setSheetOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-center text-xs font-medium transition-colors",
                      active
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-5 w-5" />
                    {t(item.key)}
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={dark ? "Включить светлую тему" : "Включить ночную тему"}
              className="tap-target mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {dark ? "Светлая тема" : "Ночная тема"}
            </button>
            <button
              onClick={() => {
                setSheetOpen(false);
                onLogout();
              }}
              className="tap-target mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-destructive"
            >
              <LogOut className="h-4 w-4" />
              {t("settings.logout")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
