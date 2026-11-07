import { describe, expect, it } from "vitest";
import {
  ashgabat,
  buildAssistantContext,
  nextLessons,
  upcomingExams,
} from "@/lib/assistant-context";
import { courses, lessons } from "@/lib/demo-data";

// Saturday 7 Nov 2026, 14:10 UTC = 19:10 in Ashgabat (UTC+5).
const NOW = new Date("2026-11-07T14:10:00Z");
const base = { userId: "u1", name: "Aman", email: "student@demo.com", groupName: "1B", now: NOW };

describe("assistant app-data context", () => {
  it("uses Ashgabat time (UTC+5)", () => {
    expect(ashgabat(NOW)).toMatchObject({
      date: "2026-11-07",
      time: "19:10",
      weekdayName: "Saturday",
    });
  });

  it("finds the next lesson after a Saturday evening on Monday at 09:00", () => {
    const [first] = nextLessons(NOW, lessons, 1);
    expect(first?.weekdayName).toBe("Monday");
    expect(first?.date).toBe("2026-11-09");
    expect(first?.lesson.start).toBe("09:00");
  });

  it("lists only future exams, soonest first", () => {
    const list = upcomingExams(new Date());
    const today = ashgabat(new Date()).date;
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((e) => e.date >= today)).toBe(true);
    expect(list.map((e) => e.date)).toEqual([...list.map((e) => e.date)].sort());
  });

  it("gives students their grades and exam schedule", () => {
    const text = buildAssistantContext({ ...base, role: "student", now: new Date() });
    expect(text).toContain("## Grades (GPA");
    expect(text).toContain("midterm exam: Introduction to Programming (IP)");
  });

  it("limits teachers to their own courses and hides student grades", () => {
    const text = buildAssistantContext({ ...base, email: "teacher@demo.com", role: "teacher" });
    expect(text).toContain("## Courses this teacher teaches\n- Physics (PHY)");
    expect(text).not.toContain("Calculus (CALC), 4 credits");
    expect(text).not.toContain("## Grades");
  });

  it("gives admins account counts and every course", () => {
    const text = buildAssistantContext({
      ...base,
      email: "admin@demo.com",
      role: "admin",
      userCounts: { student: 1, teacher: 1, admin: 1 },
    });
    expect(text).toContain("- student: 1");
    for (const c of courses) expect(text).toContain(`${c.name} (${c.code})`);
    expect(text).not.toContain("## Grades");
  });
});
