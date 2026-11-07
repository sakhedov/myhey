import { useEffect, useRef, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

/** Short vibration pulse; silently ignored where unsupported (iOS Safari). */
export function haptic(pattern: number | number[] = 8) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
  } catch {
    /* unsupported */
  }
}

/** Sets the home-screen icon badge where the Badging API exists. */
export function setAppBadge(count: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0) void nav.setAppBadge?.(count);
    else void nav.clearAppBadge?.();
  } catch {
    /* unsupported */
  }
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const PULL_TRIGGER = 72;

function PullToRefresh() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const state = useRef({ startY: 0, active: false, fired: false });

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[role=dialog], textarea, input, [data-no-ptr]")) return;
      state.current = { startY: e.touches[0]!.clientY, active: true, fired: false };
    };
    const onMove = (e: TouchEvent) => {
      if (!state.current.active) return;
      const dy = (e.touches[0]?.clientY ?? state.current.startY) - state.current.startY;
      if (dy <= 0 || window.scrollY > 0) {
        setPull(0);
        return;
      }
      const eased = Math.min(110, dy * 0.5);
      if (eased >= PULL_TRIGGER && !state.current.fired) {
        state.current.fired = true;
        haptic(10);
      }
      setPull(eased);
    };
    const onEnd = async () => {
      if (!state.current.active) return;
      state.current.active = false;
      if (state.current.fired) {
        setRefreshing(true);
        setPull(PULL_TRIGGER);
        try {
          await Promise.all([queryClient.invalidateQueries(), router.invalidate()]);
          window.dispatchEvent(new Event("focus"));
        } finally {
          setTimeout(() => {
            setRefreshing(false);
            setPull(0);
          }, 400);
        }
      } else setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [queryClient, router]);

  if (pull === 0 && !refreshing) return null;
  const progress = Math.min(1, pull / PULL_TRIGGER);
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center"
      style={{ transform: `translateY(calc(env(safe-area-inset-top) + ${pull - 40}px))`, transition: state.current.active ? "none" : "transform .25s ease" }}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card shadow-lg">
        <div
          className={`h-5 w-5 rounded-full border-2 border-primary border-t-transparent ${refreshing ? "animate-spin" : ""}`}
          style={{ transform: refreshing ? undefined : `rotate(${progress * 300}deg)`, opacity: 0.4 + progress * 0.6 }}
        />
      </div>
    </div>
  );
}

/** iOS-style swipe from the left edge navigates back. */
function useEdgeSwipeBack() {
  const router = useRouter();
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      tracking = t.clientX < 24 && window.history.length > 1;
      startX = t.clientX;
      startY = t.clientY;
    };
    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      if (t && t.clientX - startX > 90 && Math.abs(t.clientY - startY) < 60) {
        haptic(8);
        router.history.back();
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [router]);
}

/** Light vibration on any button / link / tab press. */
function useTapHaptics() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      const el = (e.target as HTMLElement | null)?.closest("button, a, [role=button], [role=tab], label");
      if (el && !(el as HTMLButtonElement).disabled) haptic(6);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
}

function Splash() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  useEffect(() => {
    if (!isStandalone() || sessionStorage.getItem("stm.splash")) {
      setPhase("gone");
      return;
    }
    sessionStorage.setItem("stm.splash", "1");
    const a = setTimeout(() => setPhase("hide"), 650);
    const b = setTimeout(() => setPhase("gone"), 1050);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  if (phase === "gone") return null;
  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-background transition-opacity duration-400"
      style={{ opacity: phase === "hide" ? 0 : 1 }}
    >
      <img src="/icons/logo-128.webp" width={88} height={88} alt="" className="h-22 w-22 rounded-3xl shadow-xl" />
      <p className="text-lg font-semibold tracking-tight text-foreground">Student TM</p>
      <div className="h-1 w-24 overflow-hidden rounded-full bg-muted">
        <div className="splash-bar h-full w-1/2 rounded-full bg-primary" />
      </div>
    </div>
  );
}

const IOS_TEXT: Record<string, { title: string; body: string; step1: string; step2: string; ok: string }> = {
  ru: { title: "Установите Student TM", body: "Откройте приложение с экрана «Домой» — без адресной строки, как обычное приложение.", step1: "Нажмите «Поделиться» внизу Safari", step2: "Выберите «На экран «Домой»»", ok: "Понятно" },
  en: { title: "Install Student TM", body: "Open it from your Home Screen — full screen, just like a regular app.", step1: "Tap Share at the bottom of Safari", step2: "Choose “Add to Home Screen”", ok: "Got it" },
  tk: { title: "Student TM-i guruň", body: "Programmany «Öý» ekranyndan açyň — adaty programma ýaly doly ekranda.", step1: "Safari-de «Paýlaş» düwmesine basyň", step2: "«Öý ekranyna goş» saýlaň", ok: "Düşnükli" },
};

function IosInstallSheet() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState("ru");
  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (!ios || !safari || isStandalone() || window.self !== window.top) return;
    const dismissed = Number(localStorage.getItem("stm.iosInstallDismissed") ?? 0);
    if (Date.now() - dismissed < 1000 * 60 * 60 * 24 * 7) return;
    setLang((localStorage.getItem("stm.lang") ?? document.documentElement.lang ?? "ru").slice(0, 2));
    const t = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
  }, []);
  if (!open) return null;
  const tx = IOS_TEXT[lang] ?? IOS_TEXT["ru"]!;
  const close = () => {
    localStorage.setItem("stm.iosInstallDismissed", String(Date.now()));
    setOpen(false);
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end bg-foreground/30 backdrop-blur-sm" onClick={close} role="dialog" aria-modal="true" aria-label={tx.title}>
      <div className="sheet-in w-full rounded-t-[28px] border-t border-border bg-card p-6 pb-[calc(24px+env(safe-area-inset-bottom))] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-muted" />
        <div className="flex items-center gap-4">
          <img src="/icons/icon-192.png" width={56} height={56} alt="" className="h-14 w-14 rounded-2xl" />
          <div>
            <p className="text-lg font-semibold text-foreground">{tx.title}</p>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{tx.body}</p>
          </div>
        </div>
        <ol className="mt-5 space-y-3 text-sm text-foreground">
          <li className="flex items-center gap-3 rounded-2xl bg-muted p-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">1</span>
            <span className="flex-1">{tx.step1}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-muted p-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">2</span>
            <span className="flex-1">{tx.step2}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
          </li>
        </ol>
        <button type="button" onClick={close} className="mt-5 w-full rounded-2xl bg-primary py-3.5 text-sm font-semibold text-primary-foreground">{tx.ok}</button>
      </div>
    </div>
  );
}

/** Re-triggers the page enter animation on every route change. */
function usePageTransition() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    const main = document.querySelector<HTMLElement>(".app-main, main");
    if (!main) return;
    main.classList.remove("page-enter");
    void main.offsetWidth;
    main.classList.add("page-enter");
  }, [pathname]);
}

export function NativeFeel() {
  useTapHaptics();
  useEdgeSwipeBack();
  usePageTransition();
  return (
    <>
      <Splash />
      <PullToRefresh />
      <IosInstallSheet />
    </>
  );
}
