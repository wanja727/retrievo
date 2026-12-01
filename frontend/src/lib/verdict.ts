import type { ExplanationResult } from "./api/types";

/*
 * 설명 답의 포인트별 판정을 화면에 보일 값으로 바꾼다.
 * 채점한 모델의 판정(points[i].included)과, 빠졌다는 판정을 학습자가 "맞게 말했어요"라고 인정한 것(accepted)을 합친다.
 * 통과 여부와 일정은 서버가 정한다. 화면은 받은 값을 보여 주기만 한다.
 */

/** said: 들어 있다고 판정됨. accepted: 빠졌다고 판정됐지만 내가 맞게 말했다고 인정함. missing: 빠짐 */
export type PointVerdict = "said" | "accepted" | "missing";

type Graded = Pick<ExplanationResult, "points" | "accepted">;

export function pointVerdicts(result: Graded): PointVerdict[] {
  // 프런트가 백엔드보다 먼저 배포되는 동안에는 accepted가 없는 응답이 온다. 그때는 인정한 것이 없는 것으로 본다
  const accepted: number[] = result.accepted ?? [];
  return result.points.map((p, i) => (p.included ? "said" : accepted.includes(i) ? "accepted" : "missing"));
}

/** 결과 화면의 제목. 인정한 포인트도 말한 것으로 센다 */
export function verdictHeadline(result: Graded): string {
  const verdicts = pointVerdicts(result);
  const total = verdicts.length;
  const hit = verdicts.filter((v) => v !== "missing").length;
  if (hit < total) return `포인트 ${total}개 가운데 ${hit}개를 말했어요`;
  return total === 1 ? "포인트를 말했어요" : `포인트 ${total}개를 모두 말했어요`;
}
