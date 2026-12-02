import { describe, expect, it } from "vitest";
import type { LessonSummary } from "./api/types";
import { pickTryLesson, TRY_LESSON_KEY } from "./tryLesson";

const lesson = (id: number, key: string, questionCount = 3): LessonSummary => ({
  id,
  key,
  unit: "JPA",
  title: `레슨 ${id}`,
  questionCount,
  orderInUnit: id,
});

describe("pickTryLesson", () => {
  it("정해 둔 레슨이 있으면 그 레슨", () => {
    expect(pickTryLesson([lesson(1, "oop"), lesson(2, TRY_LESSON_KEY)])?.id).toBe(2);
  });

  it("정해 둔 레슨에 문제가 없으면 문제가 있는 첫 레슨", () => {
    expect(pickTryLesson([lesson(1, "oop", 0), lesson(2, TRY_LESSON_KEY, 0), lesson(3, "jvm")])?.id).toBe(3);
  });

  it("풀 문제가 있는 레슨이 없으면 null", () => {
    expect(pickTryLesson([])).toBeNull();
    expect(pickTryLesson([lesson(1, "oop", 0)])).toBeNull();
  });
});
