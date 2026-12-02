import type { LessonSummary } from "./api/types";

/** 둘러보기에서 먼저 보여 줄 레슨. 레슨 사이트의 첫 레슨이다 */
export const TRY_LESSON_KEY = "jpa-n-plus-1";

/** 둘러보기 레슨: 정해 둔 레슨, 없으면 문제가 있는 첫 레슨. 풀 문제가 있는 레슨이 없으면 null */
export function pickTryLesson(lessons: LessonSummary[]): LessonSummary | null {
  const withQuestions = lessons.filter((l) => l.questionCount > 0);
  return withQuestions.find((l) => l.key === TRY_LESSON_KEY) ?? withQuestions[0] ?? null;
}
