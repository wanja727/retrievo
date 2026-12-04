import type { LessonProgress } from "./lessonProgress";

/*
 * 레슨 화면의 과정별 묶음.
 * 레슨이 150개에 가까워져 한 줄로 늘어놓으면 고를 수 없다. 과정마다 접어 두고 하나씩 펼쳐 본다.
 */

export interface LessonUnit {
  unit: string;
  /** 과정 안에서 배우는 순서대로 */
  lessons: LessonProgress[];
  /** 배운 레슨 수 (학습 완료부터) */
  learned: number;
}

/** 과정은 서버가 준 순서(레슨이 놓인 순서)대로, 레슨은 과정 안 순서대로 */
export function lessonUnits(all: LessonProgress[]): LessonUnit[] {
  const groups = new Map<string, LessonProgress[]>();
  for (const p of all) {
    groups.set(p.lesson.unit, [...(groups.get(p.lesson.unit) ?? []), p]);
  }
  return [...groups.entries()].map(([unit, ps]) => ({
    unit,
    lessons: [...ps].sort((a, b) => a.lesson.orderInUnit - b.lesson.orderInUnit || a.lesson.id - b.lesson.id),
    learned: ps.filter((p) => p.best >= 1).length,
  }));
}

/** 처음에 펼쳐 둘 과정: 가장 최근에 배운 레슨이 있는 과정. 아직 배운 것이 없으면 첫 과정 */
export function unitToOpen(units: LessonUnit[]): string | null {
  let latest: { unit: string; on: string } | null = null;
  for (const u of units) {
    for (const p of u.lessons) {
      if (p.learnedOn !== null && (latest === null || p.learnedOn > latest.on)) {
        latest = { unit: u.unit, on: p.learnedOn };
      }
    }
  }
  return latest?.unit ?? units[0]?.unit ?? null;
}

/**
 * 저장해 둔 펼친 과정 목록을 읽는다. 레슨을 보고 돌아왔을 때 보던 자리를 잇는 데 쓴다.
 * 읽을 수 없거나 저장한 적이 없으면 null (처음 펼칠 과정을 쓴다). 지금 없는 과정은 뺀다
 */
export function parseOpenUnits(raw: string | null, units: LessonUnit[]): string[] | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return null;
    const known = new Set(units.map((u) => u.unit));
    return v.filter((x): x is string => typeof x === "string" && known.has(x));
  } catch {
    return null;
  }
}
