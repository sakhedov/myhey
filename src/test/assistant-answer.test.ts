import { describe, expect, it } from "vitest";
import { splitAnswer } from "@/lib/assistant-answer";
import { buildAssistantContext } from "@/lib/assistant-context";

describe("assistant answer follow-ups", () => {
  it("splits up to three follow-up questions off the answer", () => {
    const r = splitAnswer(
      "Экзамен 13 ноября.\n\n[[next]] Где аудитория? | Что повторить? | Кто принимает? | Ещё",
    );
    expect(r.body).toBe("Экзамен 13 ноября.");
    expect(r.followups).toEqual(["Где аудитория?", "Что повторить?", "Кто принимает?"]);
  });

  it("hides a half-streamed marker while the answer is still arriving", () => {
    expect(splitAnswer("Готово.\n[[ne", true).body).toBe("Готово.\n");
  });
});

describe("assistant calendar context", () => {
  // Saturday 7 Nov 2026, 19:10 in Ashgabat.
  const text = buildAssistantContext({
    userId: "u1",
    name: "Aman",
    email: "student@demo.com",
    groupName: "1B",
    role: "student",
    now: new Date("2026-11-07T14:10:00Z"),
  });
  it("maps the coming dates to weekdays", () => {
    expect(text).toContain("- 2026-11-08 Sunday (tomorrow)");
    expect(text).toContain("- 2026-11-13 Friday");
  });
  it("marks Saturday morning lessons as finished in the evening and Sunday as free", () => {
    expect(text).toContain(
      "09:00–10:20 English for Special Purposes (ESP), lecture, teacher D. Allanurov (finished)",
    );
    expect(text).toContain("- Tomorrow 2026-11-08 (Sunday):\n  - No lessons.");
  });
});
