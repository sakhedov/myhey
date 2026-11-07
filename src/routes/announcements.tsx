import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { EmptyState, PageHeader } from "@/components/app/ui-kit";
import { AnnouncementCard } from "@/components/app/cards";
import { useI18n } from "@/lib/i18n";
import { ChipTabs } from "@/components/app/chip-tabs";
import { announcements, type AnnCategory } from "@/lib/demo-data";
import { getContent, type AnnouncementItem } from "@/lib/content-client";
import { Megaphone } from "lucide-react";

export const Route = createFileRoute("/announcements")({
  head: () => ({
    meta: [
      { title: "Announcements — Student TM" },
      { name: "description", content: "University, faculty, department and group announcements in one feed." },
      { property: "og:title", content: "Announcements — Student TM" },
      { property: "og:description", content: "University and faculty announcements in one feed." },
    ],
  }),
  component: AnnouncementsPage,
});

const CATEGORIES: (AnnCategory | "all")[] = ["all", "university", "faculty", "department", "group", "emergency", "event"];

function AnnouncementsPage() {
  const { t } = useI18n();
  const [cat, setCat] = useState<AnnCategory | "all">("all");
  const [published, setPublished] = useState<AnnouncementItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getContent<{ items: AnnouncementItem[] }>("announcements")
      .then((response) => {
        if (active) setPublished(response.items);
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Unable to load announcements.");
      });
    return () => {
      active = false;
    };
  }, []);

  const list = [...published, ...announcements]
    .filter((a) => cat === "all" || a.category === cat)
    .slice()
    .sort((a, b) => Number(!!b.important) - Number(!!a.important) || b.date.localeCompare(a.date));

  return (
    <AppShell allow={["student", "teacher", "admin", "superadmin"]}>
      <PageHeader title={t("nav.announcements")} />

      <ChipTabs
        items={CATEGORIES.map((id) => ({ id, label: id, dot: id === "emergency" }))}
        value={cat}
        onChange={setCat}
        label={(c) => (c === "all" ? t("home.viewAll") : t(`ann.${c}`))}
      />

      {error ? <p role="alert" className="mb-4 text-sm text-destructive">{error}</p> : null}
      {list.length === 0 ? (
        <EmptyState message={t("empty.announcements")} icon={<Megaphone className="h-6 w-6" />} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {list.map((a) => (
            <AnnouncementCard key={a.id} a={a} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
