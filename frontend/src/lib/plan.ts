import type { LessonSummary, MyPlan } from "./api/types";

/** 이 레슨을 내 요금제로 복습할 수 있는지. 레슨 당일 문제는 요금제와 상관없이 늘 풀 수 있다 */
export function reviewsLesson(plan: MyPlan, lesson: Pick<LessonSummary, "orderInUnit">): boolean {
  return plan.full || lesson.orderInUnit <= plan.freeLessonsPerUnit;
}

const PLAN_NAMES: Record<MyPlan["plan"], string> = {
  FREE: "무료",
  MONTHLY: "월 구독",
  YEARLY: "연 구독",
  PASS_3M: "3개월 패스",
  GRANT: "이용권",
};

/** "나" 화면에 쓰는 요금제 이름과 한 줄 설명 */
export function planSummary(plan: MyPlan): { name: string; note: string } {
  // 유료 제한을 켜지 않은 동안에는 요금제의 구분이 없다: 모두 무료다
  if (!plan.enforced) {
    return { name: "무료", note: "모든 기능을 무료로 써요" };
  }
  if (plan.plan !== "FREE" && plan.until) {
    return { name: PLAN_NAMES[plan.plan], note: `${formatDay(plan.until)}까지 모든 레슨을 복습해요` };
  }
  return {
    name: PLAN_NAMES.FREE,
    note: `과정마다 앞 ${plan.freeLessonsPerUnit}개 레슨을 복습하고, 하루 ${plan.dailyGrading}번 채점해요`,
  };
}

function formatDay(instant: string): string {
  const d = new Date(instant);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}
