import { describe, expect, it } from "vitest";
import type { StudyDay } from "./activity";
import {
  calendarWeeks,
  dayLabel,
  defaultDay,
  durationLabel,
  firstMonth,
  monthDates,
  monthSeconds,
  monthSummary,
  monthTitle,
  percent,
  shiftMonth,
  unitRecallRows,
  yearMonths,
} from "./report";

describe("percent", () => {
  it("표본이 없으면 null, 있으면 반올림한 백분율", () => {
    expect(percent({ correct: 0, total: 0 })).toBeNull();
    expect(percent({ correct: 2, total: 3 })).toBe(67);
  });
});

describe("unitRecallRows", () => {
  it("낮은 과정부터 늘어놓고, 표본이 모자란 과정은 숫자 없이 맨 뒤에 둔다", () => {
    const rows = unitRecallRows([
      { unit: "JPA", correct: 9, total: 12 },
      { unit: "네트워크", correct: 3, total: 3 },
      { unit: "DB", correct: 5, total: 8 },
    ]);
    expect(rows.map((r) => [r.unit, r.percent])).toEqual([
      ["DB", 63],
      ["JPA", 75],
      ["네트워크", null],
    ]);
  });
});

describe("달력", () => {
  it("달을 앞뒤로 옮기고 해를 넘긴다", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthDates("2026-02")).toHaveLength(28);
    expect(monthDates("2026-12").at(-1)).toBe("2026-12-31");
  });

  it("주는 월요일부터이고 그 달이 아닌 칸은 비운다", () => {
    // 2026-12-01은 화요일, 12-31은 목요일
    const weeks = calendarWeeks("2026-12");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks[4].slice(3)).toEqual(["2026-12-31", null, null, null]);
  });

  it("기록을 받는 26주의 첫날이 든 달까지 넘겨 볼 수 있다", () => {
    expect(firstMonth("2026-12-12")).toBe("2026-01");
    expect(firstMonth("2026-03-01")).toBe("2025-04");
    expect(yearMonths("2026-03-01")).toHaveLength(12);
    expect(yearMonths("2026-03-01").at(-1)).toBe("2026-03");
    expect(monthTitle("2025-12", true)).toBe("25년 12월");
    expect(monthTitle("2026-01", false)).toBe("1월");
  });
});

describe("학습한 시간", () => {
  it("그 달의 시간만 더한다", () => {
    const days = [
      { date: "2026-11-30", seconds: 600 },
      { date: "2026-12-01", seconds: 900 },
      { date: "2026-12-12", seconds: 1500 },
    ];
    expect(monthSeconds("2026-12", days)).toBe(2400);
    expect(monthSeconds("2026-10", days)).toBe(0);
  });

  it("분과 시간으로 말하고 1분이 안 되면 말하지 않는다", () => {
    expect([59, 60, 2820, 3600, 12_000].map(durationLabel)).toEqual(["", "1분", "47분", "1시간", "3시간 20분"]);
  });
});

describe("달력에서 고른 날", () => {
  const day = (date: string, mark: "none" | "some" | "done", isToday = false) => ({
    date,
    lessons: 0,
    reviews: 0,
    size: 0,
    mark,
    isToday,
    future: false,
  });

  it("이번 달은 오늘, 지난 달은 마지막으로 학습한 날을 골라 둔다", () => {
    expect(defaultDay([day("2026-12-11", "done"), day("2026-12-12", "none", true)])).toBe("2026-12-12");
    expect(defaultDay([day("2026-11-03", "some"), day("2026-11-20", "done"), day("2026-11-21", "none")])).toBe("2026-11-20");
    expect(defaultDay([day("2026-10-01", "none")])).toBeNull();
  });

  it("날짜와 요일로 말한다", () => {
    expect(dayLabel("2026-12-12")).toBe("12일 토요일");
    expect(dayLabel("2026-11-01")).toBe("1일 일요일");
  });
});

describe("monthSummary", () => {
  const day = (mark: StudyDay["mark"], lessons: number, reviews: number): StudyDay => ({
    date: "",
    lessons,
    reviews,
    size: 0,
    mark,
    isToday: false,
    future: false,
  });

  it("학습한 날, 다 한 날, 레슨과 복습 수를 센다", () => {
    expect(monthSummary([day("done", 1, 4), day("some", 0, 2), day("none", 0, 0)])).toEqual({
      studied: 2,
      done: 1,
      lessons: 1,
      reviews: 6,
    });
  });
});
