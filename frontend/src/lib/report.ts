import type { StudyDay } from "./activity";
import type { Rate, UnitRecall } from "./api/types";
import { RECALL_MIN_SAMPLES } from "./home";

/*
 * 기록 화면의 계산 (2026-12-12 다시 설계). 오늘 화면이 지금 할 일과 요약을 맡고, 기록 화면은 쌓인 것을 길게 보여 준다:
 * 학습한 날(달력, 열두 달, 학습한 양과 시간의 막대) → 내 기억 곡선 → 과정별 기억률.
 * 날마다의 표시와 막대는 오늘 화면과 함께 쓰는 lib/activity.ts에 있다.
 */

/** 정답률(0~100, 반올림). 표본이 없으면 null: 화면은 숫자 대신 아직 없다고 말한다 */
export function percent(rate: Rate): number | null {
  if (rate.total === 0) return null;
  return Math.round((rate.correct / rate.total) * 100);
}

export interface UnitRecallRow extends UnitRecall {
  /** 기억률(%). 복습한 횟수가 모자라면 null */
  percent: number | null;
}

/** 과정별 기억률을 낮은 과정부터. 표본이 모자란 과정은 숫자 없이 맨 뒤에 둔다 */
export function unitRecallRows(units: UnitRecall[]): UnitRecallRow[] {
  const rows = units.map((u) => ({ ...u, percent: u.total < RECALL_MIN_SAMPLES ? null : percent(u) }));
  const known = rows.filter((r) => r.percent !== null).sort((a, b) => (a.percent as number) - (b.percent as number));
  return [...known, ...rows.filter((r) => r.percent === null)];
}

/** 날짜(YYYY-MM-DD)가 든 달(YYYY-MM) */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** 달(YYYY-MM)을 delta달만큼 옮긴다 */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** 그 달의 날짜를 1일부터 */
export function monthDates(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/** 달력의 줄(주)마다 월요일부터 일요일까지 7칸. 그 달이 아닌 칸은 null이다 */
export function calendarWeeks(month: string): (string | null)[][] {
  const dates = monthDates(month);
  const lead = (new Date(`${dates[0]}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...dates];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** 연간 보기가 보여 주는 달 수. 서버는 53주를 줘서(ReportController.ACTIVITY_DAYS) 이번 달까지의 열두 달이 모두 들어 있다 */
export const YEAR_MONTHS = 12;

/** 이번 달까지의 열두 달을 이른 달부터 */
export function yearMonths(today: string): string[] {
  const last = monthOf(today);
  return Array.from({ length: YEAR_MONTHS }, (_, i) => shiftMonth(last, i - (YEAR_MONTHS - 1)));
}

/** 달력에서 넘겨 볼 수 있는 가장 이른 달: 연간 보기의 첫 달 */
export function firstMonth(today: string): string {
  return yearMonths(today)[0];
}

/** 연간 보기의 달 이름. 해가 바뀌는 1월과 맨 앞의 달에는 해를 붙인다: "25년 12월", "1월" */
export function monthTitle(month: string, withYear: boolean): string {
  const name = `${Number(month.slice(5))}월`;
  return withYear ? `${month.slice(2, 4)}년 ${name}` : name;
}

/** 그 달에 학습한 시간(초)의 합 */
export function monthSeconds(month: string, studyTime: { date: string; seconds: number }[]): number {
  return studyTime.filter((d) => monthOf(d.date) === month).reduce((sum, d) => sum + d.seconds, 0);
}

/** 학습한 시간을 "47분", "3시간 20분"으로. 1분이 안 되면 빈 글: 화면은 그 문장을 보여 주지 않는다 */
export function durationLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/**
 * 달력에서 처음에 골라 둘 날. 이번 달이면 오늘, 지난 달이면 그 달에 마지막으로 학습한 날이다. 학습한 날이 없는 지난 달은 없다(null)
 */
export function defaultDay(days: StudyDay[]): string | null {
  const today = days.find((d) => d.isToday);
  if (today) return today.date;
  const studied = days.filter((d) => d.mark !== "none");
  return studied.length > 0 ? studied[studied.length - 1].date : null;
}

/** "12일 토요일" */
export function dayLabel(date: string): string {
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(date.slice(8))}일 ${weekday}요일`;
}

export interface MonthSummary {
  /** 답을 낸 날 수 */
  studied: number;
  /** 그 가운데 할 일을 다 한 날 수 */
  done: number;
  lessons: number;
  reviews: number;
}

export function monthSummary(days: StudyDay[]): MonthSummary {
  return {
    studied: days.filter((d) => d.mark !== "none").length,
    done: days.filter((d) => d.mark === "done").length,
    lessons: days.reduce((sum, d) => sum + d.lessons, 0),
    reviews: days.reduce((sum, d) => sum + d.reviews, 0),
  };
}
