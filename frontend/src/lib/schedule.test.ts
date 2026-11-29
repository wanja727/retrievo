import { describe, expect, it } from "vitest";
import { daysBetween, nextReviewLine } from "./schedule";

describe("nextReviewLine", () => {
  const today = "2026-11-18";
  const next = (dueDate: string | null, graduated = false) => ({ stage: 2, dueDate, graduated, relearn: false });

  it("언제 다시 묻는지를 말하고 단계 숫자는 보여 주지 않는다", () => {
    expect(nextReviewLine(next("2026-11-19"), today)).toBe("내일 다시 물어볼게요.");
    expect(nextReviewLine(next("2026-11-22"), today)).toBe("4일 뒤에 다시 물어볼게요.");
  });

  it("졸업했으면 더 묻지 않는다고 말한다", () => {
    expect(nextReviewLine(next(null, true), today)).toBe("마지막 복습까지 통과했어요. 이 질문은 이제 묻지 않아요.");
  });

  it("일정에 반영되지 않은 답은 연습이라고 말한다", () => {
    expect(nextReviewLine(null, today)).toBe("연습으로 남겼어요. 다음 복습 날은 그대로예요.");
  });
});

describe("daysBetween", () => {
  it("달이 바뀌어도 날 수를 센다", () => {
    expect(daysBetween("2026-10-28", "2026-11-18")).toBe(21);
  });
});
