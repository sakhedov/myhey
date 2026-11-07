import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { Card, EmptyState, SectionTitle } from "@/components/app/ui-kit";
import {
  AnnouncementCard,
  AssignmentCard,
  ScheduleCard,
  lessonStatus,
} from "@/components/app/cards";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { announcements, assignments, courseById, lessons, teacherOfCourse } from "@/lib/demo-data";
import { getContent, type AnnouncementItem } from "@/lib/content-client";
import {
  CalendarDays,
  GraduationCap,
  CheckSquare,
  ClipboardList,
  BookOpen,
  FileText,
  Clock,
  MapPin,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Home — Student TM" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "description",
        content: "Your next class, today's schedule, tasks and university announcements.",
      },
      { property: "og:title", content: "Home — Student TM" },
      {
        property: "og:description",
        content: "Your next class, today's schedule, tasks and announcements.",
      },
    ],
  }),
  component: HomePage,
});

const quickActions = [
  { to: "/schedule", key: "nav.schedule", icon: CalendarDays, tone: "bg-tile-blue" },
  { to: "/grades", key: "nav.grades", icon: GraduationCap, tone: "bg-tile-orange" },
  { to: "/attendance", key: "nav.attendance", icon: CheckSquare, tone: "bg-tile-green" },
  { to: "/tasks", key: "nav.tasks", icon: ClipboardList, tone: "bg-tile-violet" },
  { to: "/courses", key: "nav.courses", icon: BookOpen, tone: "bg-tile-pink" },
  { to: "/materials", key: "nav.materials", icon: FileText, tone: "bg-tile-teal" },
] as const;

function HomePage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [publishedAnnouncements, setPublishedAnnouncements] = useState<AnnouncementItem[]>([]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    void getContent<{ items: AnnouncementItem[] }>("announcements")
      .then((response) => {
        if (active) setPublishedAnnouncements(response.items);
      })
      .catch(() => {
        // Keep the static demo announcements visible if the network is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  const weekday = ((now.getDay() + 6) % 7) + 1;
  const todays = useMemo(
    () =>
      lessons.filter((l) => l.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start)),
    [weekday],
  );

  const mins = now.getHours() * 60 + now.getMinutes();
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const next =
    todays.find((l) => !l.cancelled && toMin(l.start) > mins) ?? todays.find((l) => !l.cancelled);
  const diff = next ? toMin(next.start) - mins : 0;

  const upcomingTasks = assignments
    .filter((a) => a.dueInDays >= 0 && a.status !== "graded")
    .sort((a, b) => a.dueInDays - b.dueInDays)
    .slice(0, 3);

  return (
    <AppShell allow={["student"]}>
      <div className="animate-rise space-y-8 lg:grid lg:grid-flow-dense lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:content-start lg:items-start lg:gap-x-8 lg:gap-y-8 lg:space-y-0 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,28rem)]">
        {next ? (
          <Card className="bg-primary text-primary-foreground shadow-card lg:col-start-1">
            <p className="text-xs font-medium opacity-80">
              {t("home.nextClass")}
            </p>
            <p className="mt-2 text-xl font-semibold">{courseById(next.courseId)?.name}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm opacity-90">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4" />
                {next.start} – {next.end}
              </span>
              {next.room && next.room !== "—" && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  {t("schedule.room")} {next.room}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm opacity-90">
              {t("schedule.teacher")}: {teacherOfCourse(next.courseId)?.name}
            </p>
            <p className="mt-4 inline-flex rounded-lg bg-primary-foreground/15 px-2.5 py-1 text-sm font-semibold">
              {diff > 0
                ? `${t("home.startsIn")} ${diff >= 60 ? `${Math.floor(diff / 60)} ${t("home.hours")} ` : ""}${diff % 60} ${t("home.minutes")}`
                : t("status.inProgress")}
            </p>
          </Card>
        ) : null}

        <section>
          <SectionTitle title={t("home.today")} to="/schedule" label={t("home.viewAll")} />
          {todays.length === 0 ? (
            <EmptyState message={t("home.noClasses")} />
          ) : (
            <div className="space-y-3">
              {todays.map((l) => (
                <ScheduleCard key={l.id} lesson={l} status={lessonStatus(l, now)} />
              ))}
            </div>
          )}
        </section>

        <div className="space-y-8 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:sticky lg:top-24">
        <section>
          <SectionTitle title={t("home.tasks")} to="/tasks" label={t("home.viewAll")} />
          {upcomingTasks.length === 0 ? (
            <EmptyState message={t("empty.tasks")} />
          ) : (
            <div className="space-y-3">
              {upcomingTasks.map((a) => (
                <AssignmentCard key={a.id} a={a} />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionTitle
            title={t("home.announcements")}
            to="/announcements"
            label={t("home.viewAll")}
          />
          <div className="space-y-3">
            {[...publishedAnnouncements, ...announcements]
              .slice()
              .sort((a, b) => Number(!!b.important) - Number(!!a.important))
              .slice(0, 2)
              .map((a) => (
                <AnnouncementCard key={a.id} a={a} />
              ))}
          </div>
        </section>
        </div>

        <section>
          <SectionTitle title={t("home.quickActions")} />
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {quickActions.map((q) => (
              <Link
                key={q.to}
                to={q.to}
                className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[26px] bg-card p-2 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-full text-tile-foreground ${q.tone}`}>
                  <q.icon className="size-5" strokeWidth={2.4} />
                </span>
                <span className="flex h-[2.5em] items-center text-[13px] font-semibold leading-tight">
                  <span className="line-clamp-2 text-center">{t(q.key)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <Link to="/assistant" className="block">
          <Card contentClassName="flex items-center justify-between gap-3 !py-0">
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight">{t("nav.ai")}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{t("ai.desc")}</p>
            </div>
            <span className="shrink-0 text-lg text-muted-foreground">›</span>
          </Card>
        </Link>
      </div>
    </AppShell>
  );
}
