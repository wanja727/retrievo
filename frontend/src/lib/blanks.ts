import type { QuestionCard } from "./api/types";
import { splitPoint, type Mark } from "./cards";

/**
 * 빈칸 채우기 카드 (docs/roadmap.md "빈칸 채우기 카드"). 포인트 문장의 뼈대는 보이고 핵심 낱말만 빈칸이다.
 * 낱말을 적으면 정해 둔 답과 같은지만 본다. 모델을 부르지 않아서 채점이 늘 같고 바로 끝난다.
 *
 * 빈칸은 포인트 문장에 표시를 넣어 적는다: "찍어 둔 {스냅샷|snapshot}과 지금 값을 비교해요".
 * 중괄호 안의 첫 낱말이 문장에 원래 있던 말이고, 그 뒤는 같은 답으로 받아 주는 말이다.
 * 표시를 걷어 낸 문장이 서버가 준 포인트와 글자까지 같아야 빈칸 카드가 된다.
 * 콘텐츠 저장소에서 포인트를 고치면 그 질문은 저절로 뒤집는 카드로 돌아간다 (엉뚱한 자리에 빈칸이 생기지 않는다).
 */

/** 빈칸 하나. answers의 첫 낱말이 문장에 원래 있던 말이다 */
export interface Blank {
  answers: string[];
}

/** 포인트 하나: 글과 빈칸이 번갈아 나온다. aside는 문장 끝 괄호의 덧붙임으로, 답을 확인한 뒤에만 보인다 */
export interface BlankPoint {
  parts: (string | Blank)[];
  aside: string | null;
}

const MARK = /\{([^{}]+)\}/g;

/** 표시를 걷어 낸 원래 문장 */
export function plainOf(marked: string): string {
  return marked.replace(MARK, (_, inner: string) => inner.split("|")[0]);
}

/** 표시를 넣은 포인트 문장을 글과 빈칸으로 나눈다. 빈칸은 문장 끝 괄호(덧붙임) 밖에만 둔다 */
export function parseBlankPoint(marked: string): BlankPoint {
  const { main, aside } = splitPoint(marked);
  const parts: (string | Blank)[] = [];
  let last = 0;
  for (const m of main.matchAll(MARK)) {
    if (m.index > last) parts.push(main.slice(last, m.index));
    parts.push({ answers: m[1].split("|").map((a) => a.trim()) });
    last = m.index + m[0].length;
  }
  if (last < main.length) parts.push(main.slice(last));
  return { parts, aside: aside === null ? null : plainOf(aside) };
}

export function blanksOf(point: BlankPoint): Blank[] {
  return point.parts.filter((p): p is Blank => typeof p !== "string");
}

/** 질문마다 적어 둔 빈칸. 열쇠는 "레슨 키/질문 키"(예: jpa-n-plus-1/q1), 값은 포인트 순서대로 표시를 넣은 문장 */
export type BlankSpecs = Record<string, string[]>;

/**
 * 이 카드를 빈칸 카드로 낼 수 있으면 포인트마다의 빈칸을, 아니면 null(뒤집는 카드로 낸다).
 * 모든 포인트에 빈칸이 있어야 한다: 빈칸 없는 포인트를 그대로 보여 주면 답의 일부를 먼저 보여 주게 된다
 */
export function blankPoints(card: Pick<QuestionCard, "lessonKey" | "anchor" | "points">, specs: BlankSpecs): BlankPoint[] | null {
  const spec = specs[`${card.lessonKey}/${card.anchor}`];
  if (!spec || spec.length !== card.points.length) return null;
  if (spec.some((marked, i) => plainOf(marked) !== card.points[i])) return null;
  const points = spec.map(parseBlankPoint);
  return points.every((p) => blanksOf(p).length > 0) ? points : null;
}

/** 견줄 때 무시하는 것: 띄어쓰기, 영문 대소문자, 코드 표시(`)와 낱말을 잇는 기호(@ _ - .) */
export function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[\s`@_\-.'"]/g, "");
}

/** 적은 답이 받아 주는 답 가운데 하나와 같은가. 비워 두면 틀린 것이다 */
export function isRight(input: string, blank: Blank): boolean {
  const typed = normalize(input);
  return typed !== "" && blank.answers.some((a) => normalize(a) === typed);
}

/** 화면에 보이는 정답: 코드 표시를 뗀 원래 낱말 */
export function shownAnswer(blank: Blank): string {
  return blank.answers[0].replace(/`/g, "");
}

const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

function isHangul(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0xac00 && code <= 0xd7a3;
}

function choseong(ch: string): string {
  return CHOSEONG[Math.floor((ch.charCodeAt(0) - 0xac00) / 588)];
}

/** 힌트 단계. 0은 없음, 1은 초성, 2는 첫 글자까지 */
export type HintLevel = 0 | 1 | 2;

/**
 * 빈칸의 힌트. 한글 낱말은 1단계에서 초성("ㅅㄴㅅ"), 2단계에서 첫 글자와 나머지 초성("스ㄴㅅ")을 보인다.
 * 영문 낱말(flush, DTO)은 초성이 없어서 1단계에 첫 글자, 2단계에 둘째 글자까지 보이고 나머지는 점이다.
 * 한글에 섞인 숫자와 영문("1차 캐시")은 그대로 보인다. 띄어쓰기는 늘 그대로다
 */
export function hintFor(blank: Blank, level: HintLevel): string {
  if (level === 0) return "";
  const chars = [...shownAnswer(blank)];
  if (chars.some(isHangul)) {
    const first = chars.findIndex((c) => c !== " ");
    return chars.map((c, i) => (isHangul(c) && !(level === 2 && i === first) ? choseong(c) : c)).join("");
  }
  let shown = 0;
  return chars.map((c) => (c === " " ? c : shown++ < level ? c : "·")).join("");
}

/** 빈칸의 너비(em). 글자 수를 짐작할 수 있게 정답의 길이를 따른다. 한글은 한 칸, 영문과 숫자는 반 칸 남짓 */
export function blankWidth(blank: Blank): number {
  const width = [...shownAnswer(blank)].reduce((sum, c) => sum + (isHangul(c) ? 1 : c === " " ? 0.3 : 0.62), 0);
  return Math.max(1.6, Math.round(width * 10) / 10);
}

/** 채점한 포인트 하나: 빈칸마다 맞았는지와 힌트를 봤는지 */
export interface PointResult {
  right: boolean[];
  hinted: boolean;
}

export function gradePoint(point: BlankPoint, inputs: readonly string[], hint: HintLevel): PointResult {
  return { right: blanksOf(point).map((b, i) => isRight(inputs[i] ?? "", b)), hinted: hint > 0 };
}

/**
 * 채점 결과로 매기는 표시. 모든 빈칸을 힌트 없이 맞혀야 "기억났어요"다.
 * 힌트를 본 포인트는 맞혔어도 가물가물한 것이다: 혼자서는 꺼내지 못했다
 */
export function markOf(results: readonly PointResult[]): Mark {
  return results.every((r) => !r.hinted && r.right.every(Boolean)) ? "known" : "hazy";
}

export function rightCount(results: readonly PointResult[]): { right: number; total: number } {
  const all = results.flatMap((r) => r.right);
  return { right: all.filter(Boolean).length, total: all.length };
}
