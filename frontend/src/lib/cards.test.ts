import { describe, expect, it } from "vitest";
import type { QuestionCard } from "./api/types";
import {
  buildDeck,
  flip,
  inCollection,
  inUnit,
  isFinished,
  isMarked,
  markedCards,
  missedCards,
  recentCards,
  recentLessons,
  setMark,
  sizeChoices,
  splitPoint,
  startRun,
  step,
  toggleMark,
  unitsOf,
} from "./cards";

function card(id: number, unit: string, weak = false): QuestionCard {
  return {
    coreQuestionId: id,
    lessonKey: `lesson-${id}`,
    lessonTitle: `레슨 ${id}`,
    unit,
    anchor: "q1",
    text: `질문 ${id}`,
    points: ["포인트"],
    blanks: null,
    modelAnswer: "모범 답",
    weak,
    marked: false,
    missedOn: weak ? "2026-12-10" : null,
    learnedOn: "2026-12-01",
  };
}

/** 늘 같은 순서를 내는 난수 */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const cards = [
  card(1, "JPA"),
  card(2, "JPA", true),
  card(3, "Spring"),
  card(4, "DB", true),
  card(5, "DB"),
  card(6, "DB"),
];

describe("카드 고르기", () => {
  it("과정을 서버가 준 순서대로 세어 준다", () => {
    expect(unitsOf(cards)).toEqual([
      { unit: "JPA", count: 2 },
      { unit: "Spring", count: 1 },
      { unit: "DB", count: 3 },
    ]);
  });

  it("과정을 고르면 그 과정의 카드만 남는다", () => {
    expect(inUnit(cards, "DB").map((c) => c.coreQuestionId)).toEqual([4, 5, 6]);
    expect(inUnit(cards, null)).toHaveLength(6);
  });

  it("카드 수보다 적은 장수만 고를 수 있다", () => {
    expect(sizeChoices(6)).toEqual([]);
    expect(sizeChoices(10)).toEqual([]);
    expect(sizeChoices(11)).toEqual([10]);
    expect(sizeChoices(40)).toEqual([10, 30]);
  });

  it("전부를 고르면 모든 카드가 한 번씩 들어간다", () => {
    const deck = buildDeck(cards, null, null, seeded());
    expect(deck.map((c) => c.coreQuestionId).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("장수를 줄이면 복습에서 놓친 적이 있는 질문이 먼저 들어간다", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const deck = buildDeck(cards, null, 3, seeded(seed));
      expect(deck).toHaveLength(3);
      expect(deck.filter((c) => c.weak).map((c) => c.coreQuestionId).sort()).toEqual([2, 4]);
    }
  });

  it("과정을 고르면 그 안에서만 고른다", () => {
    const deck = buildDeck(cards, "DB", 2, seeded());
    expect(deck).toHaveLength(2);
    expect(deck.every((c) => c.unit === "DB")).toBe(true);
    expect(deck.some((c) => c.coreQuestionId === 4)).toBe(true);
  });

  it("한 레슨의 질문은 붙여서 질문 순서대로 낸다", () => {
    const lessons = ["a", "b", "c", "d", "e"].flatMap((key, l) =>
      [1, 2, 3, 4].map((q) => ({ ...card(l * 10 + q, "JPA", q === 3), lessonKey: key, anchor: `q${q}` })),
    );
    for (const seed of [1, 2, 3]) {
      const deck = buildDeck(lessons, null, null, seeded(seed));
      expect(deck).toHaveLength(20);
      for (let i = 0; i < deck.length; i += 4) {
        const group = deck.slice(i, i + 4);
        expect(new Set(group.map((c) => c.lessonKey)).size).toBe(1);
        expect(group.map((c) => c.anchor)).toEqual(["q1", "q2", "q3", "q4"]);
      }
    }
    // 장수를 줄여 레슨의 일부만 뽑혀도 남은 질문의 순서는 지킨다
    const few = buildDeck(lessons, null, 7, seeded());
    for (const key of new Set(few.map((c) => c.lessonKey))) {
      const ids = few.filter((c) => c.lessonKey === key).map((c) => c.coreQuestionId);
      expect(ids).toEqual([...ids].sort((x, y) => x - y));
      const at = few.map((c, i) => (c.lessonKey === key ? i : -1)).filter((i) => i >= 0);
      expect(at[at.length - 1] - at[0]).toBe(at.length - 1);
    }
  });

  it("레슨의 순서는 섞는다", () => {
    const many = Array.from({ length: 20 }, (_, i) => card(i + 1, "JPA"));
    const order = buildDeck(many, null, null, seeded()).map((c) => c.coreQuestionId);
    expect(order).not.toEqual(many.map((c) => c.coreQuestionId));
  });
});

describe("카드 넘기기", () => {
  it("뒤집으면 뒷면, 다시 뒤집으면 앞면이다", () => {
    const run = flip(startRun());
    expect(run.flipped).toBe(true);
    expect(flip(run).flipped).toBe(false);
  });

  it("옆 카드로 가면 앞면부터 본다", () => {
    const run = step(flip(startRun()), 1, 3);
    expect(run).toEqual({ index: 1, flipped: false, marked: [] });
    expect(step(flip(run), -1, 3)).toEqual({ index: 0, flipped: false, marked: [] });
  });

  it("첫 카드에서는 앞으로 갈 곳이 없다", () => {
    const run = flip(startRun());
    expect(step(run, -1, 3)).toBe(run);
  });

  it("마지막 카드에서 다음으로 가면 끝나고, 더 가지 않는다", () => {
    let run = startRun();
    for (let i = 0; i < 3; i++) {
      expect(isFinished(run, 3)).toBe(false);
      run = step(run, 1, 3);
    }
    expect(isFinished(run, 3)).toBe(true);
    expect(step(run, 1, 3)).toBe(run);
  });

  it("표시는 켜고 끌 수 있고, 뒤집지 않아도 된다", () => {
    const on = toggleMark(startRun());
    expect(isMarked(on)).toBe(true);
    expect(isMarked(toggleMark(on))).toBe(false);
  });

  it("표시한 카드만 묶음의 순서대로 골라낸다", () => {
    const deck = cards.slice(0, 3);
    // 셋째를 먼저, 첫째를 나중에 표시한다
    let run = toggleMark(step(step(startRun(), 1, 3), 1, 3));
    run = toggleMark(step(step(run, -1, 3), -1, 3));
    expect(run.marked).toEqual([0, 2]);
    expect(markedCards(deck, run).map((c) => c.coreQuestionId)).toEqual([1, 3]);
  });

  it("자리를 짚어 표시를 켜고 끌 수 있고, 이미 그 상태면 그대로다", () => {
    const on = setMark(startRun(), 2, true);
    expect(on.marked).toEqual([2]);
    expect(setMark(on, 2, true)).toBe(on);
    expect(setMark(on, 2, false).marked).toEqual([]);
  });

  it("표시해 둔 채로 시작할 수 있다", () => {
    expect(isMarked(startRun([0, 1]))).toBe(true);
  });
});

describe("포인트 나누기", () => {
  it("문장 끝의 괄호를 덧붙임으로 뗀다", () => {
    expect(splitPoint("연관 데이터를 한 번에 가져와요 (fetch join을 말하면 돼요)")).toEqual({
      main: "연관 데이터를 한 번에 가져와요",
      aside: "fetch join을 말하면 돼요",
    });
  });

  it("문장 가운데의 괄호는 떼지 않는다", () => {
    const point = "값이 달라지는 것(반복 불가능 읽기)을 막아요";
    expect(splitPoint(point)).toEqual({ main: point, aside: null });
  });
});

describe("카드 모음", () => {
  const learned = (id: number, lesson: string, learnedOn: string, weak = false): QuestionCard => ({
    ...card(id, "JPA", weak),
    lessonKey: lesson,
    lessonTitle: lesson,
    learnedOn,
  });
  // 서버가 주는 순서: 레슨 순서, 질문 순서
  const all = [
    learned(1, "a", "2026-12-01"),
    learned(2, "a", "2026-12-01", true),
    learned(3, "b", "2026-12-09"),
    learned(4, "c", "2026-12-05", true),
    learned(5, "d", "2026-12-09"),
    // 레슨의 질문이 나중에 늘면 그 질문만 늦게 배운다. 레슨을 배운 날은 가장 늦은 날이다
    learned(6, "e", "2026-12-02"),
    learned(7, "e", "2026-12-12"),
  ];

  it("놓친 질문만 서버가 준 순서대로 모은다", () => {
    expect(missedCards(all).map((c) => c.coreQuestionId)).toEqual([2, 4]);
  });

  it("최근에 배운 레슨을 최근 것부터 고르고, 같은 날이면 과정의 뒤쪽이 먼저다", () => {
    expect(recentLessons(all).map((l) => l.lessonKey)).toEqual(["e", "d", "b"]);
    expect(recentLessons(all, 1).map((l) => l.lessonKey)).toEqual(["e"]);
  });

  it("최근에 배운 레슨의 질문을 모두, 서버가 준 순서대로 모은다", () => {
    expect(recentCards(all).map((c) => c.coreQuestionId)).toEqual([3, 5, 6, 7]);
  });

  it("모음을 고르면 그 카드만 남고, 전체는 그대로다", () => {
    expect(inCollection(all, "missed")).toHaveLength(2);
    expect(inCollection(all, "recent")).toHaveLength(4);
    expect(inCollection(all, "all")).toHaveLength(all.length);
    expect(inCollection(all, "marked")).toEqual([]);
    const saved = all.map((c) => ({ ...c, marked: c.coreQuestionId === 5 }));
    expect(inCollection(saved, "marked").map((c) => c.coreQuestionId)).toEqual([5]);
  });
});
