import { useState } from "react";
import { CheckCircle2, Clock, Upload } from "lucide-react";
import { Card, Pill } from "@/components/app/ui-kit";
import { useI18n, type Lang } from "@/lib/i18n";
import { attendance, courseById, teacherOfCourse } from "@/lib/demo-data";

type Status = "pending" | "review" | "accepted" | "overdue";

const L: Record<Lang, Record<"title"|"missed"|"due"|"submit"|Status|"none"|"count", string>> = {
  tk: { title: "Otrabotkalar", missed: "Goýberilen sapak", due: "Möhleti", submit: "Hasabat tabşyr", pending: "Garaşylýar", review: "Barlanýar", accepted: "Kabul edildi", overdue: "Möhleti geçen", none: "Otrabotka ýok", count: "işlenmeli" },
  ru: { title: "Отработки", missed: "Пропущено занятие", due: "Срок", submit: "Сдать отчёт", pending: "Требуется", review: "На проверке", accepted: "Зачтено", overdue: "Просрочено", none: "Отработок нет", count: "к отработке" },
  en: { title: "Make-up work", missed: "Missed class", due: "Due", submit: "Submit report", pending: "Pending", review: "Under review", accepted: "Accepted", overdue: "Overdue", none: "No make-ups", count: "to make up" },
};
type _S = Status;
const tone: Record<_S, string> = { pending: "warning", review: "primary", accepted: "success", overdue: "danger" };

const base = attendance
  .flatMap((a) => a.history.filter((h) => h.status === "absent").map((h) => ({ courseId: a.courseId, date: h.date })))
  .slice(0, 6)
  .map((m, i) => {
    const due = new Date(new Date(m.date).getTime() + 14 * 86400000).toISOString().slice(0, 10);
    const status: Status = i === 0 ? "accepted" : due < new Date().toISOString().slice(0, 10) ? "overdue" : "pending";
    return { id: `${m.courseId}-${m.date}`, ...m, due, status };
  });

export function MakeupsSection() {
  const { lang } = useI18n();
  const s = L[lang];
  const [over, setOver] = useState<Record<string, Status>>({});
  const items = base.map((b) => ({ ...b, status: over[b.id] ?? b.status }));
  const open = items.filter((i) => i.status === "pending" || i.status === "overdue").length;

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">{s.title}</h2>
        {open > 0 && <Pill tone="warning">{open} {s.count}</Pill>}
      </div>
      {items.length === 0 ? (
        <Card className="py-6 text-center text-sm text-muted-foreground">{s.none}</Card>
      ) : (
        <div className="space-y-3">
          {items.map((m) => (
            <Card key={m.id} className="border-l-4 border-l-primary">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{courseById(m.courseId)?.name}</p>
                  <p className="text-xs text-muted-foreground">{teacherOfCourse(m.courseId)?.name}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{s.missed}: {m.date}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />{s.due}: {m.due}</p>
                </div>
                <Pill tone={tone[m.status]}>
                  {m.status === "accepted" && <CheckCircle2 className="mr-1 inline h-3 w-3" />}{s[m.status]}
                </Pill>
              </div>
              {(m.status === "pending" || m.status === "overdue") && (
                <button
                  onClick={() => setOver((o) => ({ ...o, [m.id]: "review" }))}
                  className="tap-target mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-opacity active:opacity-80"
                >
                  <Upload className="h-4 w-4" />{s.submit}
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
