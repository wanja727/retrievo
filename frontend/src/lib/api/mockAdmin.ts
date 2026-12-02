import type { AdminDay, AdminMetrics, AdminOverrideDetail } from "./types";

/*
 * 운영 지표 화면(/admin)의 목 응답. 실제 응답과 형식이 같다. 숫자는 예시다.
 * 오늘은 2026-12-02(수), 이번 주는 11-30(월)부터, 최근 7일은 11-26부터다
 */

/** 11-03부터 12-02까지 30일. 답한 사람, 가입, 채점 수 */
const DAILY: [number, number, number][] = [
  [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 3], [1, 1, 5], [2, 0, 9], [1, 0, 4],
  [2, 1, 11], [1, 0, 6], [0, 0, 0], [2, 1, 12], [3, 1, 15], [2, 0, 10], [3, 1, 18], [2, 0, 9], [1, 0, 4], [3, 0, 16],
  [4, 2, 22], [3, 1, 19], [5, 0, 27], [4, 1, 24], [3, 1, 21], [2, 0, 14], [5, 1, 33], [6, 1, 38], [5, 1, 29], [4, 1, 31],
];

const mockDaily: AdminDay[] = DAILY.map(([active, joined, graded], i) => ({
  date: new Date(Date.UTC(2026, 10, 3 + i)).toISOString().slice(0, 10),
  active,
  joined,
  graded,
  costWon: Math.round(graded * 0.32 * 10) / 10,
}));

export const mockAdminMetrics: AdminMetrics = {
  generatedAt: "2026-12-02T01:12:00Z",
  today: "2026-12-02",
  weekStart: "2026-11-30",
  recentFrom: "2026-11-26",
  excludedAdmins: 1,
  users: { total: 14, joinedRecent: 5, today: 4, thisWeek: 9 },
  daily: mockDaily,
  retention: {
    day1: { returned: 7, eligible: 11 },
    day7: { returned: 3, eligible: 6 },
    cohorts: [
      { weekStart: "2026-11-30", learners: 2, day1: { returned: 1, eligible: 1 }, day7: { returned: 0, eligible: 0 } },
      { weekStart: "2026-11-23", learners: 5, day1: { returned: 3, eligible: 5 }, day7: { returned: 0, eligible: 1 } },
      { weekStart: "2026-11-16", learners: 3, day1: { returned: 2, eligible: 3 }, day7: { returned: 2, eligible: 3 } },
      { weekStart: "2026-11-09", learners: 2, day1: { returned: 1, eligible: 2 }, day7: { returned: 1, eligible: 2 } },
      { weekStart: "2026-11-02", learners: 0, day1: { returned: 0, eligible: 0 }, day7: { returned: 0, eligible: 0 } },
      { weekStart: "2026-10-26", learners: 0, day1: { returned: 0, eligible: 0 }, day7: { returned: 0, eligible: 0 } },
      { weekStart: "2026-10-19", learners: 0, day1: { returned: 0, eligible: 0 }, day7: { returned: 0, eligible: 0 } },
      { weekStart: "2026-10-12", learners: 0, day1: { returned: 0, eligible: 0 }, day7: { returned: 0, eligible: 0 } },
    ],
  },
  learning: {
    lessons: { total: 38, recent: 17 },
    reviews: { total: 212, recent: 96 },
    reviewsPassed: { total: 171, recent: 80 },
    graduated: { total: 9, recent: 6 },
  },
  grading: {
    answers: { total: 486, recent: 233 },
    today: 31,
    inputTokens: 612_400,
    outputTokens: 98_300,
    costWon: 154.6,
    costWonRecent: 73.2,
    models: [
      { model: "claude-haiku-5-5", answers: 486, inputTokens: 612_400, outputTokens: 98_300, costWon: 154.6 },
    ],
    failed: { total: 3, recent: 2 },
    limited: { total: 1, recent: 0 },
  },
  overrides: {
    count: { total: 6, recent: 4 },
    recent: [
      {
        id: 6,
        createdAt: "2026-12-02T00:41:00Z",
        questionKey: "dev/jpa-n-plus-1/q2",
        questionText: "N+1 문제를 fetch join으로 풀 때 주의할 점은 무엇인가요?",
        pointIndex: 1,
        pointText: "컬렉션을 fetch join하면 페이징을 메모리에서 한다",
        graderComment: "페이징 문제를 언급했지만 메모리에서 처리된다는 점은 말하지 않았어요.",
      },
      {
        id: 5,
        createdAt: "2026-12-01T12:05:00Z",
        questionKey: "dev/transaction-isolation/q1",
        questionText: "트랜잭션 격리 수준을 높이면 무엇을 잃나요?",
        pointIndex: 0,
        pointText: "동시에 처리할 수 있는 양이 줄어든다",
        graderComment: "성능이 떨어진다고만 했고 동시성은 말하지 않았어요.",
      },
    ],
  },
};

export const mockAdminOverrides: Record<number, AdminOverrideDetail> = {
  6: { id: 6, nickname: "예시 사용자", answerText: "fetch join과 페이징을 같이 쓰면 경고가 나고 전부 가져와서 잘라요." },
  5: { id: 5, nickname: "예시 사용자", answerText: "락을 더 오래 잡아서 느려져요." },
};
