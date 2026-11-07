import { useEffect, useState } from "react";
import { RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

type Status = "online" | "offline" | "restored";

/** Shows a notice when the internet connection drops or comes back, with a reload button. */
export function ConnectionNotice() {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status>("online");

  useEffect(() => {
    if (!navigator.onLine) setStatus("offline");
    const goOffline = () => setStatus("offline");
    const goOnline = () => setStatus((s) => (s === "offline" ? "restored" : s));
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (status === "online") return null;
  const offline = status === "offline";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-rise mb-4 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
        offline ? "border-destructive/30 bg-destructive/10" : "border-success/30 bg-success/10"
      }`}
    >
      {offline ? (
        <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Wifi className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{offline ? t("net.offline") : t("net.online")}</p>
        <p className="mt-0.5 text-muted-foreground">{offline ? t("net.offlineHint") : t("net.onlineHint")}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="tap-target mt-3 inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          {t("net.reload")}
        </button>
      </div>
      {!offline ? (
        <button
          type="button"
          onClick={() => setStatus("online")}
          aria-label={t("net.dismiss")}
          className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
