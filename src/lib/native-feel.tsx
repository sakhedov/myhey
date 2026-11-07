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


/** iOS-style swipe from the left edge navigates back. */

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
  usePageTransition();
  return (
    <>
      <IosInstallSheet />
    </>
  );
}
