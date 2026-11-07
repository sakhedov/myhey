export interface CalendarItem {
  id: string;
  title: string;
  location?: string;
  description?: string;
  weekday: number; // 1 = Monday
  start: string; // "HH:MM"
  end: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function stamp(d: Date) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

/** Builds a weekly-recurring iCalendar file (local floating time) from the timetable. */
export function buildWeeklyIcs(items: CalendarItem[], now = new Date(), weeks = 16) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Student TM//Schedule//EN", "CALSCALE:GREGORIAN"];
  for (const it of items) {
    const [sh, sm] = it.start.split(":").map(Number);
    const [eh, em] = it.end.split(":").map(Number);
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + it.weekday - 1);
    const s = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm);
    const e = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.id}@student-tm`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(s)}`,
      `DTEND:${stamp(e)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[it.weekday - 1]};COUNT=${weeks}`,
      `SUMMARY:${esc(it.title)}`,
      ...(it.location ? [`LOCATION:${esc(it.location)}`] : []),
      ...(it.description ? [`DESCRIPTION:${esc(it.description)}`] : []),
      "BEGIN:VALARM",
      "TRIGGER:-PT15M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(it.title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcs(content: string, filename = "student-tm-schedule.ics") {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
