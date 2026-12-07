import { describe, expect, it } from "vitest";
import { hasKey, marksFromPoints } from "./api";

describe("written homework marking", () => {
  it("rounds marks like the API", () => {
    expect(marksFromPoints(2, 3, 10)).toBe(7);
    expect(marksFromPoints(1, 3, 6)).toBe(2);
    expect(marksFromPoints(0, 0, 10)).toBe(0);
  });

  it("only treats a question with points and a model answer as keyed", () => {
    expect(hasKey(null)).toBe(false);
    expect(hasKey({ id: "q", type: "SHORT_ANSWER" })).toBe(false);
    expect(
      hasKey({
        id: "q",
        type: "SHORT_ANSWER",
        stem: { en: "Why?" },
        maxLength: 1000,
        pointCount: 1,
        modelAnswer: { en: "Because" },
        points: [{ en: "Reason" }],
      }),
    ).toBe(true);
  });
});
