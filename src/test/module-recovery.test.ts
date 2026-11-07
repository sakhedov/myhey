import { describe, expect, it, vi } from "vitest";
import { installModuleRecovery } from "@/lib/module-recovery";

describe("module loading recovery", () => {
  function setup() {
    const listeners = new Map<string, (event: Record<string, unknown>) => void>();
    const storage = new Map<string, string>();
    const reload = vi.fn();
    const target = {
      addEventListener: (name: string, handler: (event: Record<string, unknown>) => void) => listeners.set(name, handler),
      sessionStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) },
      location: { reload },
    };
    installModuleRecovery(target as unknown as Window);
    return { listeners, reload, target };
  }

  it("reloads once for Safari's failed module import", () => {
    const { listeners, reload } = setup();
    listeners.get("error")?.({ error: new TypeError("Importing a module script failed.") });
    listeners.get("error")?.({ error: new TypeError("Importing a module script failed.") });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("recovers rejected dynamic imports without reloading for ordinary errors", () => {
    const { listeners, reload } = setup();
    listeners.get("unhandledrejection")?.({ reason: new Error("Invalid input") });
    expect(reload).not.toHaveBeenCalled();
    listeners.get("unhandledrejection")?.({ reason: new TypeError("Failed to fetch dynamically imported module: /assets/page.js") });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads when a module script tag fails to load", () => {
    const { listeners, reload } = setup();
    listeners.get("error")?.({ target: { tagName: "SCRIPT", type: "module" } });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("lets the error screen trigger recovery for failed page code", () => {
    const { target, reload } = setup();
    (target as unknown as { __stmRecoverModule: (e: unknown) => void }).__stmRecoverModule(
      new TypeError("Importing a module script failed."),
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });
});