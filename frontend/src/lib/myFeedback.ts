import type { FeedbackStatus, MyFeedback } from "./api/types";

/*
 * 내가 보낸 의견 (/me/feedback)에 보이는 말과 새 답 표시.
 * 답을 봤는지는 서버에 남기지 않는다: 남기는 개인정보를 늘리지 않으려고 이 브라우저만 기억한다.
 * 그래서 다른 기기에서는 이미 본 답에도 표시가 한 번 더 붙을 수 있다.
 */
const SEEN_KEY = "retrievo.feedbackSeen";

const RESULT_LABEL: Record<FeedbackStatus, string> = {
  OPEN: "확인하기 전이에요",
  DONE: "반영했어요",
  DISMISSED: "그대로 두기로 했어요",
};

/** 답변이 왔는지. 한 줄 답이 없어도 처리 결과가 답변이다 */
export function answerLabel(row: Pick<MyFeedback, "status">): string {
  return row.status === "OPEN" ? "답변 대기 중" : "답변 완료";
}

/** 처리 결과를 나타내는 말. 레슨 요청과 면접 질문은 고칠 것이 있는 의견이 아니라서 "그대로 둔다"고 하지 않는다 */
export function resultLabel(row: Pick<MyFeedback, "status" | "category">): string {
  const asked = row.category === "LESSON_REQUEST" || row.category === "INTERVIEW";
  return asked && row.status === "DISMISSED" ? "이번에는 넣지 않기로 했어요" : RESULT_LABEL[row.status];
}

/** 마지막으로 본 뒤에 처리한 의견인가. seen은 그때까지 본 처리 시각(ms)이고, 본 적이 없으면 0이다 */
export function isFresh(row: Pick<MyFeedback, "resolvedAt">, seen: number): boolean {
  return row.resolvedAt !== null && Date.parse(row.resolvedAt) > seen;
}

/** 목록을 다 봤을 때 기억할 처리 시각(ms). 서버의 시각끼리만 견줘서 기기의 시계가 틀려도 된다 */
export function latestResolved(rows: readonly Pick<MyFeedback, "resolvedAt">[]): number {
  return rows.reduce((max, row) => (row.resolvedAt === null ? max : Math.max(max, Date.parse(row.resolvedAt))), 0);
}

/** "나" 화면의 줄에 적는 설명 */
export function myFeedbackNote(rows: readonly MyFeedback[], seen: number): string {
  const fresh = rows.filter((row) => isFresh(row, seen)).length;
  if (fresh > 0) return `새로 처리한 의견이 ${fresh}건 있어요`;
  return rows.length > 0 ? `보낸 의견 ${rows.length}건` : "보낸 의견의 결과와 답을 봐요";
}

export const feedbackSeen = {
  read(): number {
    try {
      return Number(window.localStorage.getItem(SEEN_KEY)) || 0;
    } catch {
      return 0;
    }
  },
  set(at: number): void {
    try {
      if (at > this.read()) window.localStorage.setItem(SEEN_KEY, String(at));
    } catch {
      // 남기지 못하면 다음에도 새 답으로 보일 뿐이다
    }
  },
};
