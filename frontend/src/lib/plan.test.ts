import { describe, expect, it } from "vitest";
import type { MyPlan } from "./api/types";
import { planSummary, reviewsLesson } from "./plan";

const free: MyPlan = { plan: "FREE", until: null, enforced: true, full: false, freeLessonsPerUnit: 2, dailyGrading: 3 };

describe("reviewsLesson", () => {
  it("무료는 과정마다 앞쪽 레슨만 복습한다", () => {
    expect(reviewsLesson(free, { orderInUnit: 1 })).toBe(true);
    expect(reviewsLesson(free, { orderInUnit: 2 })).toBe(true);
    expect(reviewsLesson(free, { orderInUnit: 3 })).toBe(false);
  });

  it("모든 레슨을 복습할 수 있으면 순서와 상관없다", () => {
    expect(reviewsLesson({ ...free, full: true }, { orderInUnit: 9 })).toBe(true);
  });
});

describe("planSummary", () => {
  it("제한을 적용하지 않으면 모든 기능이 무료", () => {
    expect(planSummary({ ...free, enforced: false, full: true }).note).toBe("모든 기능을 무료로 써요");
  });

  it("이용권이 있으면 이름과 끝나는 날", () => {
    const s = planSummary({ ...free, plan: "YEARLY", until: "2027-03-01T03:00:00Z", full: true, dailyGrading: 60 });
    expect(s.name).toBe("연 구독");
    expect(s.note).toContain("2027년 3월 1일까지");
  });

  it("무료면 범위와 채점 한도", () => {
    expect(planSummary(free).note).toBe("과정마다 앞 2개 레슨을 복습하고, 하루 3번 채점해요");
  });
});
