// Builds the role-scoped "what the app knows" brief for the AI study assistant.
// Pure function: the /api/assistant route loads database rows (already filtered
// by RLS for the caller) and passes them in together with the sample timetable.
import {
  announcements,
  assignments,
  attendance,
  courseById,
  courses,
  department,
  events,
  exams,
  faculty,
  gpa,
  grades,
  group,
  lessons,
  materials,
  program,
  students,
  teacherIdForAccount,
  teacherOfCourse,
  teachers,
  university,
  type Lesson,
} from "@/lib/demo-data";

export type AssistantPost = {
  type: string;
  title: string;
  body: string;
  date: string;
  place?: string;
  important?: boolean;
};
export type AssistantMaterial = {
  title: string;
  course: string;
  group: string;
  file: string;
  date: string;
};
export type AssistantNotification = { text: string; date: string; read: boolean };

export type AssistantContextInput = {
  userId: string;
  name: string;
  email: string;
  role: string;
  groupName: string | null;
  now: Date;
  posts?: AssistantPost[];
  uploadedMaterials?: AssistantMaterial[];
  notifications?: AssistantNotification[];
  userCounts?: Record<string, number>;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ASHGABAT_OFFSET_MS = 5 * 3600_000; // Turkmenistan is UTC+5 all year.

/** Wall-clock time in Ashgabat, read through UTC getters. */
export function ashgabat(now: Date) {
  const local = new Date(now.getTime() + ASHGABAT_OFFSET_MS);
  const date = local.toISOString().slice(0, 10);
  const time = local.toISOString().slice(11, 16);
  return { date, time, weekday: local.getUTCDay(), weekdayName: WEEKDAYS[local.getUTCDay()]! };
}

function addDays(date: string, days: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86400_000)
    .toISOString()
    .slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400_000,
  );
}

function relative(days: number) {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

const courseName = (id: string) => {
  const c = courseById(id);
  return c ? `${c.name} (${c.code})` : id;
};

function lessonLine(l: Lesson) {
  const room = l.room && l.room !== "—" ? `, room ${l.room}` : "";
  const status = l.cancelled ? " — CANCELLED" : "";
  return `${l.start}–${l.end} ${courseName(l.courseId)}, ${l.type}, teacher ${teacherOfCourse(l.courseId)?.name ?? "—"}${room}${status}`;
}

/** Next lessons from "now" (Ashgabat time), walking forward through the weekly timetable. */
export function nextLessons(now: Date, list: Lesson[], count = 3) {
  const { date, time, weekday } = ashgabat(now);
  const out: { date: string; weekdayName: string; lesson: Lesson }[] = [];
  for (let offset = 0; offset < 14 && out.length < count; offset++) {
    const day = (weekday + offset) % 7;
    const todays = list
      .filter((l) => l.weekday === day && !l.cancelled)
      .filter((l) => offset > 0 || l.start > time)
      .sort((a, b) => a.start.localeCompare(b.start));
    for (const lesson of todays) {
      if (out.length >= count) break;
      out.push({ date: addDays(date, offset), weekdayName: WEEKDAYS[day]!, lesson });
    }
  }
  return out;
}

/** Exams on or after today, soonest first. */
export function upcomingExams(now: Date, courseIds?: string[]) {
  const today = ashgabat(now).date;
  return exams
    .filter((e) => e.date >= today && (!courseIds || courseIds.includes(e.courseId)))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/** Date → weekday lookup for the next two weeks so the model never does calendar arithmetic. */
function calendarSection(now: Date) {
  const { date, weekday } = ashgabat(now);
  const lines: string[] = [];
  for (let o = 0; o < 14; o++) {
    const tag = o === 0 ? " (today)" : o === 1 ? " (tomorrow)" : "";
    lines.push(`- ${addDays(date, o)} ${WEEKDAYS[(weekday + o) % 7]}${tag}`);
  }
  return lines.join("\n");
}

/** Lessons for today (with progress) and tomorrow, resolved to real dates. */
export function dayPlan(now: Date, list: Lesson[]) {
  const { date, time, weekday } = ashgabat(now);
  const day = (offset: number) =>
    list
      .filter((l) => l.weekday === (weekday + offset) % 7)
      .sort((a, b) => a.start.localeCompare(b.start));
  const today = day(0).map(
    (l) =>
      `  - ${lessonLine(l)}${l.end <= time ? " (finished)" : l.start <= time ? " (in progress now)" : ""}`,
  );
  const tomorrow = day(1).map((l) => `  - ${lessonLine(l)}`);
  return [
    `- Today ${date} (${WEEKDAYS[weekday]}):`,
    ...(today.length ? today : ["  - No lessons."]),
    `- Tomorrow ${addDays(date, 1)} (${WEEKDAYS[(weekday + 1) % 7]}):`,
    ...(tomorrow.length ? tomorrow : ["  - No lessons."]),
  ].join("\n");
}

function weeklySchedule(list: Lesson[]) {
  const lines: string[] = [];
  for (let d = 1; d <= 7; d++) {
    const day = list
      .filter((l) => l.weekday === d % 7)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (day.length) lines.push(`- ${WEEKDAYS[d % 7]}: ${day.map(lessonLine).join("; ")}`);
  }
  return lines.join("\n") || "- No lessons.";
}

function examSection(now: Date, courseIds?: string[]) {
  const today = ashgabat(now).date;
  const all = exams
    .filter((e) => !courseIds || courseIds.includes(e.courseId))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!all.length) return "- No exams scheduled.";
  return all
    .map((e) => {
      const d = daysBetween(today, e.date);
      return `- ${e.type} exam: ${courseName(e.courseId)} on ${e.date} (${WEEKDAYS[new Date(`${e.date}T00:00:00Z`).getUTCDay()]}) at ${e.time}, room ${e.room} — ${relative(d)}${d < 0 ? " (already took place)" : ""}`;
    })
    .join("\n");
}

function assignmentSection(now: Date, courseIds?: string[]) {
  const today = ashgabat(now).date;
  const list = assignments
    .filter((a) => !courseIds || courseIds.includes(a.courseId))
    .slice()
    .sort((a, b) => a.dueInDays - b.dueInDays);
  if (!list.length) return "- No assignments.";
  return list
    .map((a) => {
      const due = addDays(today, a.dueInDays);
      const score = a.score != null ? `, score ${a.score}/100` : "";
      return `- "${a.title}" — ${courseName(a.courseId)}; due ${due} (${relative(a.dueInDays)}); status ${a.status}${score}. ${a.description}`;
    })
    .join("\n");
}

function postSection(posts: AssistantPost[], type: "announcement" | "event") {
  const fromDb = posts.filter((p) => (type === "event" ? p.type === "event" : p.type !== "event"));
  const lines = fromDb.map(
    (p) =>
      `- ${p.date}: ${p.important ? "[important] " : ""}${p.title}${p.place ? ` @ ${p.place}` : ""} — ${p.body.slice(0, 280)}`,
  );
  return lines;
}

export function buildAssistantContext(input: AssistantContextInput) {
  const { now, role } = input;
  const clock = ashgabat(now);
  const isStaffAdmin = role === "admin" || role === "superadmin";
  const posts = input.posts ?? [];
  const parts: string[] = [];

  parts.push(
    `## Now\n${clock.weekdayName}, ${clock.date}, ${clock.time} (Ashgabat time, UTC+5).`,
    `## Calendar (date → weekday)\n${calendarSection(now)}`,
    `## Current user\nName: ${input.name || "—"}\nEmail: ${input.email || "—"}\nRole: ${role}${role === "student" ? `\nGroup: ${input.groupName ?? group.name}` : ""}`,
    `## Institution\n${university.name} (${university.shortName}), ${university.city}. ${faculty.name}, ${department.name}, program ${program.name} (${program.degree}).`,
  );

  if (role === "teacher") {
    const teacherId = teacherIdForAccount(input.email, input.userId);
    const me = teachers.find((t) => t.id === teacherId);
    const mine = courses.filter((c) => c.teacherId === teacherId);
    const ids = mine.map((c) => c.id);
    const myLessons = lessons.filter((l) => ids.includes(l.courseId));
    parts.push(
      `## Teacher profile\n${me ? `${me.name}, ${me.title}, ${me.email}` : "—"}`,
      `## Courses this teacher teaches\n${mine.map((c) => `- ${c.name} (${c.code}), ${c.credits} credits, group ${group.name}, syllabus progress ${c.progress}%`).join("\n") || "- None"}`,
      `## Teacher's lessons today and tomorrow\n${dayPlan(now, myLessons)}`,
      `## Teacher's weekly timetable\n${weeklySchedule(myLessons)}`,
      `## Teacher's next lessons\n${
        nextLessons(now, myLessons)
          .map((n) => `- ${n.weekdayName} ${n.date}: ${lessonLine(n.lesson)}`)
          .join("\n") || "- None"
      }`,
      `## Exams for the teacher's courses\n${examSection(now, ids)}`,
      `## Assignments in the teacher's courses\n${assignmentSection(now, ids)}`,
      `## Students in group ${group.name} (${students.length})\n${students.map((s) => `- ${s.name} (${s.studentCode})`).join("\n")}`,
    );
  } else if (isStaffAdmin) {
    const counts = input.userCounts ?? {};
    parts.push(
      `## Registered accounts\n${
        Object.keys(counts).length
          ? Object.entries(counts)
              .map(([r, n]) => `- ${r}: ${n}`)
              .join("\n")
          : "- Unknown"
      }`,
      `## Teachers (${teachers.length})\n${teachers
        .map(
          (t) =>
            `- ${t.name}, ${t.title}, ${t.email}; teaches ${
              courses
                .filter((c) => c.teacherId === t.id)
                .map((c) => c.name)
                .join(", ") || "—"
            }`,
        )
        .join("\n")}`,
      `## Courses (${courses.length})\n${courses.map((c) => `- ${c.name} (${c.code}), ${c.credits} credits, teacher ${teacherOfCourse(c.id)?.name ?? "—"}, progress ${c.progress}%, group average ${c.grade}`).join("\n")}`,
      `## Group ${group.name} lessons today and tomorrow\n${dayPlan(now, lessons)}`,
      `## Group ${group.name} weekly timetable\n${weeklySchedule(lessons)}`,
      `## Exams\n${examSection(now)}`,
      `## Assignments\n${assignmentSection(now)}`,
      `## Students in group ${group.name}: ${students.length}`,
    );
  } else {
    const myLessons = lessons.filter((l) => l.groupId === group.id);
    parts.push(
      `## Courses\n${courses.map((c) => `- ${c.name} (${c.code}), ${c.credits} credits, teacher ${teacherOfCourse(c.id)?.name ?? "—"} (${teacherOfCourse(c.id)?.email ?? ""}), progress ${c.progress}%`).join("\n")}`,
      `## Lessons today and tomorrow\n${dayPlan(now, myLessons)}`,
      `## Weekly timetable (group ${group.name})\n${weeklySchedule(myLessons)}`,
      `## Next lessons\n${
        nextLessons(now, myLessons)
          .map((n) => `- ${n.weekdayName} ${n.date}: ${lessonLine(n.lesson)}`)
          .join("\n") || "- None"
      }`,
      `## Exams\n${examSection(now)}`,
      `## Assignments\n${assignmentSection(now)}`,
      `## Grades (GPA ${gpa})\n${grades.map((g) => `- ${courseName(g.courseId)}: total ${g.total} (${g.letter}); midterm ${g.midterm}, final ${g.final}, assignments ${g.assignments}, exams ${g.exams}`).join("\n")}`,
      `## Attendance\n${attendance.map((a) => `- ${courseName(a.courseId)}: ${a.percent}%`).join("\n")}`,
    );
  }

  const ownMaterials = materials.filter(
    (m) =>
      role !== "teacher" ||
      courses.find((c) => c.id === m.courseId)?.teacherId ===
        teacherIdForAccount(input.email, input.userId),
  );
  const uploaded = (input.uploadedMaterials ?? []).map(
    (m) => `- ${m.title} — ${m.course}, group ${m.group}, file ${m.file}, uploaded ${m.date}`,
  );
  parts.push(
    `## Study materials\n${[...uploaded, ...ownMaterials.map((m) => `- ${m.title} — ${courseName(m.courseId)} (${m.kind}, ${m.size})`)].join("\n") || "- None"}`,
    `## Announcements (newest first)\n${[...postSection(posts, "announcement"), ...announcements.map((a) => `- ${a.date}: ${a.important ? "[important] " : ""}${a.title} (${a.category}, by ${a.author}) — ${a.body}`)].join("\n")}`,
    `## Events\n${[...postSection(posts, "event"), ...events.map((e) => `- ${e.date}: ${e.title} @ ${e.place} — ${e.description} (${relative(daysBetween(clock.date, e.date))})`)].join("\n")}`,
  );
  const notes = input.notifications ?? [];
  if (notes.length) {
    parts.push(
      `## Recent notifications\n${notes.map((n) => `- ${n.date}: ${n.text}${n.read ? "" : " (unread)"}`).join("\n")}`,
    );
  }

  return parts.join("\n\n");
}
