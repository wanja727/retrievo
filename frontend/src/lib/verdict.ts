import type { ExplanationResult } from "./api/types";

/*
 * 설명 답의 포인트별 판정을 화면에 보일 글로 바꾼다. 판정은 채점한 그대로다 (points[i].included).
 * 학습자가 판정을 바로잡던 것("맞게 말했어요")은 뺐다 (2026-12-18). 채점이 이상하면 의견으로 받는다.
 * 통과 여부와 일정은 서버가 정한다. 화면은 받은 값을 보여 주기만 한다.
 */

type Graded = Pick<ExplanationResult, "points">;

/** 결과 화면의 제목 */
export function verdictHeadline(result: Graded): string {
  const total = result.points.length;
  const hit = result.points.filter((p) => p.included).length;
  if (hit < total) return `포인트 ${total}개 가운데 ${hit}개를 말했어요`;
  return total === 1 ? "포인트를 말했어요" : `포인트 ${total}개를 모두 말했어요`;
}
