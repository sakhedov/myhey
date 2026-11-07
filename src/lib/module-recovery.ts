/** Runs before module scripts, so even bootstrap import failures can recover. */
export function installModuleRecovery(target: Window) {
  const marker = "stm.module-recovery-at";
  const isModuleFailure = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error ?? "");
    return /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Loading chunk .+ failed|Unable to preload CSS/i.test(message);
  };
  const recover = (error: unknown) => {
    if (!isModuleFailure(error)) return;
    try {
      const previous = Number(target.sessionStorage.getItem(marker));
      const now = Date.now();
      // A second failure keeps the error screen instead of looping indefinitely.
      if (previous && now - previous < 60_000) return;
      target.sessionStorage.setItem(marker, String(now));
      target.location.reload();
    } catch {
      // Storage can be blocked; never risk an unguarded reload loop.
    }
  };
  const onError = (event: Event) => {
    const element = event.target as { tagName?: string; type?: string } | null;
    // A module <script> that fails to load fires a non-bubbling error on the element itself.
    if (element && element.tagName === "SCRIPT" && element.type === "module") {
      recover("Importing a module script failed.");
      return;
    }
    const errorEvent = event as ErrorEvent;
    recover(errorEvent.error ?? errorEvent.message);
  };
  target.addEventListener("error", onError, true);
  target.addEventListener("unhandledrejection", (event) => recover(event.reason));
  // Vite reports failed chunk preloads with its own event.
  target.addEventListener("vite:preloadError", (event) => recover((event as Event & { payload?: unknown }).payload ?? "Unable to preload CSS"));
  // Errors caught by the app's error screen never reach window listeners; expose recovery to it.
  (target as Window & { __stmRecoverModule?: (error: unknown) => void }).__stmRecoverModule = recover;
}

/** Called by error screens: reloads (at most once a minute) when a page failed to load its code. */
export function recoverFromModuleError(error: unknown) {
  if (typeof window === "undefined") return;
  (window as Window & { __stmRecoverModule?: (error: unknown) => void }).__stmRecoverModule?.(error);
}

export const moduleRecoveryScript = `(${installModuleRecovery.toString()})(window);`;