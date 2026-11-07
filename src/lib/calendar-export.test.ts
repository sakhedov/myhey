import { describe, expect, it } from "vitest";
import { buildWeeklyIcs } from "./calendar-export";

describe("buildWeeklyIcs", () => {
  it("creates a weekly event with a 15-minute reminder on the right weekday", () => {
    const ics = buildWeeklyIcs(
      [{ id: "l1", title: "Math", weekday: 3, start: "09:00", end: "10:20", location: "A-101" }],
      new Date(2026, 10, 2, 12, 0), // Monday 2 Nov 2026
    );
    expect(ics).toContain("DTSTART:20261104T090000");
    expect(ics).toContain("DTEND:20261104T102000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=16");
    expect(ics).toContain("TRIGGER:-PT15M");
  });
});
