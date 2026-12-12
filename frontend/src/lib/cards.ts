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

/**
 * 미리 골라 둔 카드 모음 (2026-12-13). 과정과 장수를 고르는 것은 "무엇을 볼지"를 학습자가 직접 짜야 해서,
 * 자주 찾는 두 가지를 한 번에 고를 수 있게 했다.
 * - all: 배운 것 전체. 과정을 골라 좁힐 수 있다
 * - missed: 최근 30일의 복습에서 놓친 질문만
 * - recent: 가장 최근에 배운 레슨 몇 개의 질문만
 * - marked: 다시 볼 카드로 표시해 둔 질문만. 표시는 서버에 남아서 다음에 들어와도, 다른 기기에서도 모인다
 */
export type Collection = "all" | "missed" | "recent" | "marked";

/** "최근에 배운 레슨"에 넣는 레슨 수. 날짜로 끊지 않는다: 한동안 쉬었다 돌아와도 모음이 비지 않는다 */
export const RECENT_LESSONS = 3;

/** 최근 30일의 복습에서 놓친 질문. 서버가 준 순서(레슨 순서, 질문 순서) 그대로다 */
export function missedCards(cards: readonly QuestionCard[]): QuestionCard[] {
  // 앞 버전의 서버는 이 칸을 주지 않는다 (배포가 화면보다 늦을 때). 없는 것도 놓치지 않은 것으로 본다
  return cards.filter((c) => c.missedOn != null);
}

/**
 * 가장 최근에 배운 레슨들. 레슨을 배운 날은 그 레슨의 질문 가운데 가장 늦게 배운 날이다.
 * 같은 날 배운 레슨은 과정의 뒤쪽이 먼저다 (배우는 순서가 보통 그렇다). 최근에 배운 것부터 준다
 */
export function recentLessons(cards: readonly QuestionCard[], lessons = RECENT_LESSONS): { lessonKey: string; lessonTitle: string }[] {
  const seen = new Map<string, { lessonKey: string; lessonTitle: string; learnedOn: string; at: number }>();
  cards.forEach((c, at) => {
    const lesson = seen.get(c.lessonKey);
    const learnedOn = c.learnedOn ?? "";
    if (!lesson) seen.set(c.lessonKey, { lessonKey: c.lessonKey, lessonTitle: c.lessonTitle, learnedOn, at });
    else if (learnedOn > lesson.learnedOn) lesson.learnedOn = learnedOn;
  });
  return [...seen.values()]
    .sort((a, b) => (a.learnedOn === b.learnedOn ? b.at - a.at : a.learnedOn < b.learnedOn ? 1 : -1))
    .slice(0, lessons)
    .map(({ lessonKey, lessonTitle }) => ({ lessonKey, lessonTitle }));
}

/** 가장 최근에 배운 레슨들의 질문. 서버가 준 순서 그대로다 */
export function recentCards(cards: readonly QuestionCard[], lessons = RECENT_LESSONS): QuestionCard[] {
  const keys = new Set(recentLessons(cards, lessons).map((l) => l.lessonKey));
  return cards.filter((c) => keys.has(c.lessonKey));
}

/** 고른 모음의 카드 */
export function inCollection(cards: readonly QuestionCard[], which: Collection): QuestionCard[] {
  if (which === "missed") return missedCards(cards);
  if (which === "recent") return recentCards(cards);
  // 앞 버전의 서버는 marked를 주지 않는다. 없는 것은 표시하지 않은 것으로 본다
  if (which === "marked") return cards.filter((c) => c.marked === true);
  return [...cards];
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
 * 이번에 넘겨 볼 카드 묶음. 복습에서 놓친 적이 있는 질문(weak)을 먼저 넣고 나머지로 채운 뒤, 낼 순서는 레슨 단위로 섞는다.
 * 레슨의 순서는 섞는다: 놓친 것만 앞에 몰려 있으면 처음부터 기가 꺾이고, 과정의 순서대로면 늘 같은 차례가 된다.
 * 한 레슨의 질문은 붙여서 질문 순서(q1, q2, ...)대로 낸다 (2026-12-06). 한 레슨의 질문은 앞 질문 위에 다음 질문을 쌓아서,
 * 흩어지면 무엇을 묻는지 알기 어렵다. 처음에는 앞 카드가 다음 카드의 단서가 되지 않게 전부 섞었는데, 그 단서가 레슨의 흐름이었다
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
  const picked = new Set([...weak, ...rest].slice(0, size ?? pool.length));
  // pool은 서버가 준 순서(레슨 순서, 질문 순서)라서, 걸러 내기만 하면 레슨 안의 질문 순서가 남는다
  const lessons = new Map<string, QuestionCard[]>();
  for (const c of pool) {
    if (!picked.has(c)) continue;
    lessons.set(c.lessonKey, [...(lessons.get(c.lessonKey) ?? []), c]);
  }
  return shuffled([...lessons.values()], random).flat();
}

/**
 * 카드를 넘기는 동안의 상태 (2026-12-13에 다시 짰다).
 * 전에는 뒷면을 본 뒤 "기억났어요"나 "가물가물해요"를 눌러야 다음 카드로 갔다. 실물 카드처럼 앞뒤로 자유롭게 넘기고,
 * 다시 보고 싶은 카드에만 표시를 켜고 끄게 바꿨다: "기억났어요"는 눌러도 남는 것이 없었다 (사용자 의견)
 */
export interface CardRun {
  /** 지금 카드의 자리(0부터). 다 넘겼으면 카드 수와 같다 */
  index: number;
  /** 지금 카드의 뒷면을 보고 있는지 */
  flipped: boolean;
  /** 다시 볼 카드로 표시한 자리. 작은 것부터 */
  marked: number[];
}

/** marked: 처음부터 표시해 둘 자리. 다시 볼 카드만 넘겨 볼 때는 모두 표시한 채로 시작해, 이제 아는 카드의 표시를 끈다 */
export function startRun(marked: readonly number[] = []): CardRun {
  return { index: 0, flipped: false, marked: [...marked] };
}

/** 지금 카드를 뒤집는다. 뒷면에서 누르면 앞면으로 돌아온다 */
export function flip(run: CardRun): CardRun {
  return { ...run, flipped: !run.flipped };
}

/**
 * 옆 카드로 간다 (by: 1은 다음, -1은 앞). 옮겨 간 카드는 앞면이다: 답을 먼저 보면 꺼내기가 아니라 읽기다.
 * 첫 카드에서 앞으로는 가지 않는다. 마지막 카드에서 다음으로 가면 끝난다
 */
export function step(run: CardRun, by: 1 | -1, total: number): CardRun {
  const index = Math.min(Math.max(run.index + by, 0), total);
  return index === run.index ? run : { ...run, index, flipped: false };
}

/** 그 자리의 카드를 표시하거나(on) 표시를 끈다. 이미 그 상태면 그대로다 */
export function setMark(run: CardRun, index: number, on: boolean): CardRun {
  if (run.marked.includes(index) === on) return run;
  const marked = on ? [...run.marked, index].sort((a, b) => a - b) : run.marked.filter((i) => i !== index);
  return { ...run, marked };
}

/** 지금 카드를 다시 볼 카드로 표시하거나 표시를 끈다. 앞면에서도 된다 */
export function toggleMark(run: CardRun): CardRun {
  return setMark(run, run.index, !run.marked.includes(run.index));
}

export function isMarked(run: CardRun): boolean {
  return run.marked.includes(run.index);
}

export function isFinished(run: CardRun, total: number): boolean {
  return run.index >= total;
}

/** 다시 볼 카드로 표시한 카드. 묶음의 순서 그대로다 */
export function markedCards(deck: readonly QuestionCard[], run: CardRun): QuestionCard[] {
  return deck.filter((_, i) => run.marked.includes(i));
}

/** 포인트 끝의 괄호는 없어도 되는 덧붙임이다 (docs/content-format.md). 카드에서는 본문과 덧붙임을 나눠 보인다 */
export function splitPoint(point: string): { main: string; aside: string | null } {
  const m = /^(.*\S)\s*\(([^()]*)\)\s*$/.exec(point);
  return m ? { main: m[1], aside: m[2] } : { main: point, aside: null };
}
