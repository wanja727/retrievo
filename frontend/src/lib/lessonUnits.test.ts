import { describe, expect, it } from "vitest";
import type { LessonProgress } from "./lessonProgress";
import { lessonUnits, parseOpenUnits, unitToOpen } from "./lessonUnits";

function progress(id: number, unit: string, orderInUnit: number, patch: Partial<LessonProgress> = {}): LessonProgress {
  return {
    lesson: { id, key: `l${id}`, unit, title: `레슨 ${id}`, questionCount: 3, orderInUnit },
    state: "new",
    passed: 0,
    dueDate: null,
    best: 0,
    learnedOn: null,
    ...patch,
  };
}

const learned = (on: string): Partial<LessonProgress> => ({ state: "managed", passed: 1, best: 1, learnedOn: on });

describe("lessonUnits", () => {
  it("과정은 처음 나온 순서대로, 레슨은 과정 안 순서대로 묶는다", () => {
    const units = lessonUnits([
      progress(1, "JPA", 2),
      progress(2, "DB", 1),
      progress(3, "JPA", 1),
      progress(4, "DB", 2),
    ]);
    expect(units.map((u) => u.unit)).toEqual(["JPA", "DB"]);
    expect(units[0].lessons.map((p) => p.lesson.id)).toEqual([3, 1]);
    expect(units[1].lessons.map((p) => p.lesson.id)).toEqual([2, 4]);
  });

  it("배운 레슨 수는 학습 완료부터 센다", () => {
    const [jpa] = lessonUnits([
      progress(1, "JPA", 1, learned("2026-12-01")),
      // 풀기 시작했지만 같은 날 모두 맞히지 못한 레슨은 세지 않는다
      progress(2, "JPA", 2, { state: "managed", best: 0, learnedOn: "2026-12-02" }),
      progress(3, "JPA", 3),
    ]);
    expect(jpa.learned).toBe(1);
  });
});

describe("unitToOpen", () => {
  it("가장 최근에 배운 레슨이 있는 과정을 펼친다", () => {
    const units = lessonUnits([
      progress(1, "JPA", 1, learned("2026-11-20")),
      progress(2, "DB", 1, learned("2026-12-02")),
      progress(3, "스프링", 1),
    ]);
    expect(unitToOpen(units)).toBe("DB");
  });

  it("배운 것이 없으면 첫 과정을 펼친다", () => {
    expect(unitToOpen(lessonUnits([progress(1, "JPA", 1), progress(2, "DB", 1)]))).toBe("JPA");
    expect(unitToOpen([])).toBeNull();
  });
});

describe("parseOpenUnits", () => {
  const units = lessonUnits([progress(1, "JPA", 1), progress(2, "DB", 1)]);

  it("저장한 목록에서 지금 있는 과정만 남긴다", () => {
    expect(parseOpenUnits('["DB","없어진 과정"]', units)).toEqual(["DB"]);
  });

  it("모두 접어 둔 것도 그대로 잇는다", () => {
    expect(parseOpenUnits("[]", units)).toEqual([]);
  });

  it("저장한 적이 없거나 읽을 수 없으면 null이다", () => {
    expect(parseOpenUnits(null, units)).toBeNull();
    expect(parseOpenUnits("{", units)).toBeNull();
    expect(parseOpenUnits('"JPA"', units)).toBeNull();
  });
});
