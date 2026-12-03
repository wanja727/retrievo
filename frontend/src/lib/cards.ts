import type { QuestionCard } from "./api/types";

/**
 * 카드 복습: 배운 핵심 질문을 한 장씩 넘기며 빠르게 다시 꺼내 본다 (docs/roadmap.md "카드 복습").
 * 무엇을 몇 장 낼지 고르는 일과, 넘기면서 스스로 매긴 표시를 다룬다. 화면 상태만 다루고 서버에는 아무것도 보내지 않는다:
 * 스스로 매긴 표시는 채점보다 후해서 복습 일정에 반영하지 않는다.
 */

/** 한 번에 볼 장수. null은 전부 */
export type DeckSize = number | null;

export const DECK_SIZES: readonly number[] = [10, 30];

/** 고를 수 있는 과정과 그 과정의 카드 수. 서버가 준 순서(과정 순서)를 따른다 */
export function unitsOf(cards: readonly QuestionCard[]): { unit: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c.unit, (counts.get(c.unit) ?? 0) + 1);
  return [...counts].map(([unit, count]) => ({ unit, count }));
}

/** 고른 과정의 카드. unit이 null이면 전부 */
export function inUnit(cards: readonly QuestionCard[], unit: string | null): QuestionCard[] {
  return unit === null ? [...cards] : cards.filter((c) => c.unit === unit);
}

/** 고를 수 있는 장수: 카드 수보다 적은 것만. "전부"는 늘 고를 수 있어서 여기에 넣지 않는다 */
export function sizeChoices(available: number): number[] {
  return DECK_SIZES.filter((n) => n < available);
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 이번에 넘겨 볼 카드 묶음. 복습에서 놓친 적이 있는 질문(weak)을 먼저 넣고 나머지로 채운 뒤, 낼 순서는 섞는다.
 * 섞는 이유: 레슨 순서대로 내면 앞 카드가 다음 카드의 단서가 되고, 놓친 것만 앞에 몰려 있으면 처음부터 기가 꺾인다
 */
export function buildDeck(
  cards: readonly QuestionCard[],
  unit: string | null,
  size: DeckSize,
  random: () => number = Math.random,
): QuestionCard[] {
  const pool = inUnit(cards, unit);
  const weak = shuffled(pool.filter((c) => c.weak), random);
  const rest = shuffled(pool.filter((c) => !c.weak), random);
  const picked = [...weak, ...rest].slice(0, size ?? pool.length);
  return shuffled(picked, random);
}

/** 뒷면을 본 뒤 스스로 매긴 표시 */
export type Mark = "known" | "hazy";

export interface CardRun {
  /** 지금 카드의 자리(0부터). 다 넘겼으면 카드 수와 같다 */
  index: number;
  /** 지금 카드의 뒷면을 보고 있는지 */
  flipped: boolean;
  /** 카드마다의 표시. 아직 안 넘긴 카드는 없다 */
  marks: Mark[];
}

export function startRun(): CardRun {
  return { index: 0, flipped: false, marks: [] };
}

/** 뒷면을 본다. 이미 보고 있으면 그대로다 */
export function flip(run: CardRun): CardRun {
  return run.flipped ? run : { ...run, flipped: true };
}

/** 표시하고 다음 카드로. 뒷면을 보기 전에는 표시할 수 없다 (답을 떠올려 보고 확인한 뒤에 매긴다) */
export function mark(run: CardRun, value: Mark): CardRun {
  if (!run.flipped) return run;
  return { index: run.index + 1, flipped: false, marks: [...run.marks, value] };
}

/** 바로 앞 카드로 돌아가 표시를 다시 매긴다. 잘못 눌렀을 때 쓴다. 첫 카드에서는 그대로다 */
export function back(run: CardRun): CardRun {
  if (run.index === 0) return run;
  return { index: run.index - 1, flipped: true, marks: run.marks.slice(0, -1) };
}

export function isFinished(run: CardRun, total: number): boolean {
  return run.index >= total;
}

/** 가물가물하다고 표시한 카드 */
export function hazyCards(deck: readonly QuestionCard[], run: CardRun): QuestionCard[] {
  return deck.filter((_, i) => run.marks[i] === "hazy");
}

/** 포인트 끝의 괄호는 없어도 되는 덧붙임이다 (docs/content-format.md). 카드에서는 본문과 덧붙임을 나눠 보인다 */
export function splitPoint(point: string): { main: string; aside: string | null } {
  const m = /^(.*\S)\s*\(([^()]*)\)\s*$/.exec(point);
  return m ? { main: m[1], aside: m[2] } : { main: point, aside: null };
}
