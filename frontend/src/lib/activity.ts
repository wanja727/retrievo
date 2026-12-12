import type { ConceptStatus, DayActivity, LessonSummary } from "./api/types";

/*
 * 날마다 얼마나 학습했는지 (2026-12-12). 오늘 화면의 이번 주와 기록 화면의 달력이 함께 쓴다.
 * - 표시: 답을 낸 날은 "조금 한 날", 그 가운데 오늘 할 일(복습과 새 레슨)을 다 한 날은 "다 한 날".
 *   새 레슨을 몇 개 배워야 하는지는 그날 쓰던 하루 학습량이 정한다 (DayActivity.lessonGoal, 고르지 않았으면 1개)
 * - 막대: 레슨과 복습을 한 막대에 쌓는다. 레슨 하나는 복습 질문 하나보다 조금 두껍게, 레슨마다 같은 크기로 그린다
 * 화면에 보이는 숫자는 센 개수(레슨 수, 복습 수)뿐이다.
 */

/**
 * 막대에서 레슨 하나가 차지하는 크기. 복습 질문 하나가 1이다.
 * 처음에는 읽는 시간과 문제 수로 예상 시간을 잡았는데, 레슨이 막대를 거의 다 차지해 복습이 묻혔다 (2026-12-12 사용자 의견)
 */
export const LESSON_SIZE = 3;

/** 레슨마다 배움을 마친 날. 레슨의 개념이 모두 배움을 마쳤을 때 가장 늦은 날이다. 아직인 레슨은 없다 */
export function lessonDoneDates(concepts: ConceptStatus[]): Map<number, string> {
  const byLesson = new Map<number, ConceptStatus[]>();
  for (const c of concepts) {
    byLesson.set(c.lessonId, [...(byLesson.get(c.lessonId) ?? []), c]);
  }
  const done = new Map<number, string>();
  for (const [lessonId, cs] of byLesson) {
    if (cs.some((c) => c.learnedOn === null)) continue;
    done.set(lessonId, cs.map((c) => c.learnedOn as string).reduce((a, b) => (a > b ? a : b)));
  }
  return done;
}

/** none: 답을 내지 않은 날. some: 조금 한 날. done: 그날 복습을 남기지 않았고 새 레슨도 마친 날 */
export type DayMark = "none" | "some" | "done";

export interface StudyDay {
  date: string;
  /** 그날 배움을 마친 레슨 수 */
  lessons: number;
  /** 그날 한 복습 수 */
  reviews: number;
  /** 막대의 크기: 레슨은 하나에 LESSON_SIZE, 복습은 하나에 1 */
  size: number;
  mark: DayMark;
  isToday: boolean;
  future: boolean;
}

export interface StudyInput {
  today: string;
  /** 답을 낸 날 (서버의 DayActivity.Day) */
  activity: DayActivity[];
  lessons: LessonSummary[];
  concepts: ConceptStatus[];
}

/**
 * dates의 날마다 학습한 양과 표시.
 * 다 한 날은 오늘 화면의 "오늘 할 일을 다 했어요"와 같은 기준이다: 복습을 남기지 않았고, 새 레슨을 그날의 학습량만큼 마쳤다.
 * 그날까지 모든 레슨을 배워서 새로 배울 레슨이 없었으면 거기까지로 다 한 날이다.
 * 학습량을 나중에 바꿔도 지난 날의 표시는 그대로다: 서버가 날마다 그날의 값을 준다
 */
export function studyDays(dates: string[], { today, activity, lessons, concepts }: StudyInput): StudyDay[] {
  const byDate = new Map(activity.map((a) => [a.date, a]));
  const doneOn = lessonDoneDates(concepts);
  const finished = lessons.flatMap((lesson) => {
    const date = doneOn.get(lesson.id);
    return date ? [{ lesson, date }] : [];
  });
  return dates.map((date) => {
    const a = byDate.get(date);
    const learned = finished.filter((f) => f.date === date);
    const reviews = a?.reviews ?? 0;
    const answered = (a?.count ?? 0) > 0 || learned.length > 0;
    const nothingNew = finished.filter((f) => f.date <= date).length >= lessons.length;
    const goal = a?.lessonGoal ?? 1;
    const mark: DayMark = !answered ? "none" : a?.cleared && (learned.length >= goal || nothingNew) ? "done" : "some";
    return {
      date,
      lessons: learned.length,
      reviews,
      size: learned.length * LESSON_SIZE + reviews,
      mark,
      isToday: date === today,
      future: date > today,
    };
  });
}

/** 막대의 높이를 정할 때 기준이 되는 가장 큰 날의 크기. 0으로 나누지 않게 1 이상이다 */
export function maxSize(days: StudyDay[]): number {
  return Math.max(1, ...days.map((d) => d.size));
}
