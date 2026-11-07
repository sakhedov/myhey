// The assistant ends each answer with "[[next]] q1 | q2 | q3" — follow-up
// questions the UI shows as chips. Split them off and hide a half-streamed marker.
export const FOLLOWUP_MARK = "[[next]]";

export function splitAnswer(text: string, streaming = false) {
  const i = text.indexOf(FOLLOWUP_MARK);
  if (i >= 0) {
    const followups = text
      .slice(i + FOLLOWUP_MARK.length)
      .split("|")
      .map((s) => s.replace(/^[\s\-*•\d.)]+/, "").trim())
      .filter((s) => s.length > 1 && s.length < 140)
      .slice(0, 3);
    return { body: text.slice(0, i).trimEnd(), followups: streaming ? [] : followups };
  }
  if (streaming) {
    for (let k = FOLLOWUP_MARK.length - 1; k > 0; k--) {
      if (text.endsWith(FOLLOWUP_MARK.slice(0, k)))
        return { body: text.slice(0, -k), followups: [] };
    }
  }
  return { body: text, followups: [] as string[] };
}
