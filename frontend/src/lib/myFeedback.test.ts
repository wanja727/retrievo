import { describe, expect, it } from "vitest";
import type { MyFeedback } from "./api/types";
import { answerLabel, isFresh, latestResolved, myFeedbackNote, resultLabel } from "./myFeedback";

const row = (id: number, resolvedAt: string | null): MyFeedback => ({
  id,
  createdAt: "2026-12-17T12:00:00Z",
  surface: "BLANKS",
  category: "OTHER",
  lessonKey: "dev/locking",
  lessonTitle: "낙관적 락과 비관적 락",
  section: "q4",
  targetText: "어떻게 고르나요?",
  message: "의견",
  status: resolvedAt ? "DONE" : "OPEN",
  resolvedAt,
  reply: null,
});

describe("resultLabel", () => {
  it("넣지 않은 레슨 요청과 면접 질문은 그대로 둔다고 하지 않는다", () => {
    expect(resultLabel({ status: "DISMISSED", category: "WRONG" })).toBe("그대로 두기로 했어요");
    expect(resultLabel({ status: "DISMISSED", category: "SERVICE" })).toBe("그대로 두기로 했어요");
    expect(resultLabel({ status: "DISMISSED", category: "LESSON_REQUEST" })).toBe("이번에는 넣지 않기로 했어요");
    expect(resultLabel({ status: "DONE", category: "INTERVIEW" })).toBe("반영했어요");
  });
});

describe("answerLabel", () => {
  it("처리하기 전이면 대기 중이고, 한 줄 답이 없어도 처리했으면 완료다", () => {
    expect(answerLabel({ status: "OPEN" })).toBe("답변 대기 중");
    expect(answerLabel({ status: "DONE" })).toBe("답변 완료");
    expect(answerLabel({ status: "DISMISSED" })).toBe("답변 완료");
  });
});

describe("새로 처리한 의견", () => {
  const rows = [row(3, null), row(2, "2026-12-18T10:00:00Z"), row(1, "2026-12-18T09:00:00Z")];

  it("본 적이 없으면 처리한 의견이 모두 새것이고, 처리하지 않은 의견은 아니다", () => {
    expect(rows.map((r) => isFresh(r, 0))).toEqual([false, true, true]);
    expect(myFeedbackNote(rows, 0)).toBe("새로 처리한 의견이 2건 있어요");
  });

  it("목록을 본 뒤에는 새것이 없고, 그 뒤에 처리한 것만 다시 새것이다", () => {
    const seen = latestResolved(rows);
    expect(myFeedbackNote(rows, seen)).toBe("보낸 의견 3건");
    expect(isFresh(row(3, "2026-12-18T10:00:01Z"), seen)).toBe(true);
  });

  it("보낸 의견이 없거나 처리한 것이 없어도 된다", () => {
    expect(latestResolved([])).toBe(0);
    expect(latestResolved([row(1, null)])).toBe(0);
    expect(myFeedbackNote([], 0)).toBe("보낸 의견의 결과와 답을 봐요");
  });
});
