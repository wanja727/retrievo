import type { ReviewNext } from "./api/types";

/*
 * 복습 일정 표시 (ADR-027: 배운 날 그 질문의 문제를 맞히면 1일, 3일, 7일, 18일 뒤에 복습하고 네 번 통과하면 졸업).
 * 단계 계산은 백엔드 CoreQuestionSchedule이 한다. 화면은 받은 값을 문장으로만 바꾼다.
 */

/** 서비스 날짜(YYYY-MM-DD). 하루는 KST 새벽 4시에 바뀐다 (백엔드 ServiceDates와 같다). offsetDays만큼 앞뒤로 옮긴다 */
export function serviceDate(offsetDays = 0, now: number = Date.now()): string {
  const shifted = now + (9 - 4) * 3_600_000 + offsetDays * 86_400_000;
  return new Date(shifted).toISOString().slice(0, 10);
}

/** 두 날짜(YYYY-MM-DD) 사이의 날 수 */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/**
 * 복습한 뒤 다음 일정을 한 줄로. 단계 숫자는 보여 주지 않고 언제 다시 묻는지만 말한다.
 * review가 null이면 일정에 반영되지 않은 연습이다
 */
export function nextReviewLine(review: ReviewNext | null, today: string): string {
  if (!review) return "연습으로 남겼어요. 다음 복습 날은 그대로예요.";
  if (review.graduated || review.dueDate === null) return "마지막 복습까지 통과했어요. 이 질문은 이제 묻지 않아요.";
  const days = daysBetween(today, review.dueDate);
  return days <= 1 ? "내일 다시 물어볼게요." : `${days}일 뒤에 다시 물어볼게요.`;
}

/** 질문 하나에 2분으로 잡는다 */
export function minutesFor(count: number): number {
  return count * 2;
}
