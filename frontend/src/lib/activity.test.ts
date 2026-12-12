import { describe, expect, it } from "vitest";
import { lessonMinutes, maxMinutes, studyDays, type StudyInput } from "./activity";
import type { ConceptStatus, LessonSummary } from "./api/types";

const lesson = (id: number, questionCount = 3): LessonSummary => ({
  id,
  key: `l${id}`,
  unit: "JPA",
  title: "",
  questionCount,
  orderInUnit: id,
});

const concept = (lessonId: number, learnedOn: string | null): ConceptStatus => ({
  conceptId: lessonId,
  conceptName: "",
  lessonId,
  lessonTitle: "",
  stage: learnedOn ? 1 : 0,
  graduated: false,
  learnedOn,
  dueDate: null,
  graduatedAt: null,
  bestStage: learnedOn ? 1 : 0,
});

describe("lessonMinutes", () => {
  it("읽는 시간에 레슨 문제를 푸는 시간(문제마다 2분)을 더한다", () => {
    expect(lessonMinutes(lesson(1, 5), { l1: 8 })).toBe(18);
  });

  it("읽는 시간을 모르면 10분으로 잡는다", () => {
    expect(lessonMinutes(lesson(1, 0), {})).toBe(10);
  });
});

describe("studyDays", () => {
  const input: StudyInput = {
    today: "2026-12-10",
    activity: [
      { date: "2026-12-07", count: 9, reviews: 4, cleared: true },
      { date: "2026-12-08", count: 6, reviews: 6, cleared: true },
      { date: "2026-12-09", count: 3, reviews: 2, cleared: false },
      { date: "2026-12-10", count: 1, reviews: 0, cleared: true },
    ],
    lessons: [lesson(1), lesson(2), lesson(3)],
    concepts: [concept(1, "2026-12-07"), concept(2, "2026-12-09"), concept(3, null)],
    readMinutes: { l1: 8, l2: 12 },
  };
  const dates = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
  const days = studyDays(dates, input);

  it("복습을 남기지 않고 새 레슨도 마친 날만 다 한 날이다", () => {
    expect(days.map((d) => d.mark)).toEqual([
      "none", // 답을 내지 않았다
      "done", // 복습을 다 하고 레슨 하나를 마쳤다
      "some", // 복습은 다 했지만 레슨을 배우지 않았다
      "some", // 레슨은 마쳤지만 복습을 남겼다
      "some", // 답은 냈지만 레슨을 마치지 않았다
      "none",
    ]);
  });

  it("레슨은 읽는 시간만큼 복습 질문 하나보다 크게 잡는다", () => {
    expect(days[1]).toMatchObject({ lessons: 1, reviews: 4, lessonMinutes: 14, reviewMinutes: 8 });
    expect(days[2]).toMatchObject({ lessons: 0, reviews: 6, lessonMinutes: 0, reviewMinutes: 12 });
    expect(maxMinutes(days)).toBe(22);
  });

  it("오늘과 오늘 뒤의 날을 표시한다", () => {
    expect(days.map((d) => d.isToday)).toEqual([false, false, false, false, true, false]);
    expect(days.at(-1)?.future).toBe(true);
  });

  it("새로 배울 레슨이 남지 않았으면 복습만으로 다 한 날이다", () => {
    const all = { ...input, lessons: [lesson(1), lesson(2)] };
    expect(studyDays(["2026-12-08", "2026-12-10"], all).map((d) => d.mark)).toEqual(["some", "done"]);
  });

  it("기록이 없어도 0으로 나누지 않는다", () => {
    expect(maxMinutes(studyDays(dates, { ...input, activity: [], concepts: [] }))).toBe(1);
  });
});
