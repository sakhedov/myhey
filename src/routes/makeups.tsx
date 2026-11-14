import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { PageHeader } from "@/components/app/ui-kit";
import { MakeupsSection } from "@/components/app/MakeupsSection";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/makeups")({
  head: () => ({
    meta: [
      { title: "Otrabotkalar — Student TM" },
      { name: "description", content: "Missed classes to make up, deadlines and report status." },
      { property: "og:title", content: "Otrabotkalar — Student TM" },
      { property: "og:description", content: "Missed classes, make-up deadlines and statuses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MakeupsPage,
});

function MakeupsPage() {
  const { t } = useI18n();
  return (
    <AppShell allow={["student", "teacher"]}>
      <PageHeader title={t("nav.makeups")} />
      <MakeupsSection />
    </AppShell>
  );
}
