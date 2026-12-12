import type { ConceptStatus, DayActivity, LessonSummary } from "./api/types";
import { minutesFor } from "./schedule";

/*
 * 날마다 얼마나 학습했는지 (2026-12-12). 오늘 화면의 이번 주와 기록 화면의 달력이 함께 쓴다.
 * - 표시: 답을 낸 날은 "조금 한 날", 그 가운데 오늘 할 일(복습과 새 레슨 1개)을 다 한 날은 "다 한 날"
 * - 막대: 레슨과 복습을 한 막대에 쌓는다. 높이는 예상 시간이다. 레슨은 읽는 시간이 있어 복습 질문 하나보다 크다
 * 화면에 보이는 숫자는 센 개수(레슨 수, 복습 수)뿐이다. 예상 시간은 막대의 높이에만 쓰고 숫자로 보이지 않는다.
 */

/** 읽는 시간을 모르는 레슨에 잡는 값(분) */
export const DEFAULT_READ_MINUTES = 10;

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

/** 레슨 하나를 배우는 데 드는 예상 시간(분): 읽는 시간에 레슨 문제를 푸는 시간을 더한다 */
export function lessonMinutes(lesson: LessonSummary, readMinutes: Record<string, number>): number {
  return (readMinutes[lesson.key] ?? DEFAULT_READ_MINUTES) + minutesFor(lesson.questionCount);
}

/** none: 답을 내지 않은 날. some: 조금 한 날. done: 그날 복습을 남기지 않았고 새 레슨도 마친 날 */
export type DayMark = "none" | "some" | "done";

export interface StudyDay {
  date: string;
  /** 그날 배움을 마친 레슨 수 */
  lessons: number;
  /** 그날 한 복습 수 */
  reviews: number;
  /** 막대에서 레슨과 복습이 차지하는 크기(예상 시간, 분) */
  lessonMinutes: number;
  reviewMinutes: number;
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
  /** 레슨 key마다 읽는 시간(분). 레슨 자료에서 온다 */
  readMinutes: Record<string, number>;
}

/**
 * dates의 날마다 학습한 양과 표시.
 * 다 한 날은 오늘 화면의 "오늘 할 일을 다 했어요"와 같은 기준이다: 복습을 남기지 않았고, 새 레슨을 하나 마쳤다.
 * 그날까지 모든 레슨을 배워서 새로 배울 레슨이 없었으면 복습만으로 다 한 날이다
 */
export function studyDays(dates: string[], { today, activity, lessons, concepts, readMinutes }: StudyInput): StudyDay[] {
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
    const mark: DayMark = !answered ? "none" : a?.cleared && (learned.length > 0 || nothingNew) ? "done" : "some";
    return {
      date,
      lessons: learned.length,
      reviews,
      lessonMinutes: learned.reduce((sum, f) => sum + lessonMinutes(f.lesson, readMinutes), 0),
      reviewMinutes: minutesFor(reviews),
      mark,
      isToday: date === today,
      future: date > today,
    };
  });
}

/** 막대의 높이를 정할 때 기준이 되는 가장 큰 날의 예상 시간. 0으로 나누지 않게 1 이상이다 */
export function maxMinutes(days: StudyDay[]): number {
  return Math.max(1, ...days.map((d) => d.lessonMinutes + d.reviewMinutes));
}
