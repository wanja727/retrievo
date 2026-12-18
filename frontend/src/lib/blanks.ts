import type { QuestionCard } from "./api/types";
import { splitPoint } from "./cards";

/**
 * 빈칸 채우기 카드 (docs/roadmap.md "빈칸 채우기 카드"). 포인트 문장의 뼈대는 보이고 핵심 낱말만 빈칸이다.
 * 낱말을 적으면 정해 둔 답과 같은지만 본다. 모델을 부르지 않아서 채점이 늘 같고 바로 끝난다.
 * 이 파일은 화면을 모른다. 매일 복습의 확인을 빈칸 채우기로 바꿀 때 그대로 가져다 쓴다.
 *
 * 빈칸은 문장에 표시를 넣어 적는다: "찍어 둔 {스냅샷|snapshot}과 지금 값을 비교해요".
 * 중괄호 안의 첫 낱말이 문장에 원래 있던 말이고, 그 뒤는 같은 답으로 받아 주는 말이다.
 *
 * 빈칸 문장은 채점용 포인트(points)와 따로 쓴다 (2026-12-05). 문제 파일의 질문마다 blanks 항목으로 적고, 카드에 실려 온다 (2026-12-06).
 * 쓰는 기준은 docs/content-format.md "빈칸 문장". 콘텐츠 저장소의 검사(dev-lessons scripts/blanks.mjs)가 checkSpec과 같은 기준으로 본다. 포인트는 말로 한 답을 모델이 채점하려고 쓴
 * 완결된 문장이라 길고, "하나 이상 말하면 돼요"처럼 빈칸에는 뜻이 없는 조건이 붙는다.
 * 빈칸 문장은 꺼내기 위한 줄이다: 한 줄에 한 가지, 짧게, 답이 다른 줄이나 질문에 보이지 않게 쓴다 (checkSpec).
 * 카드 복습의 뒷면도 이 줄을 빈칸 없이 보여 준다 (recallLines). 질문 하나의 짧은 답이 한 벌이다.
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

/**
 * 화면에 그릴 조각. 코드 표시(`) 안에 빈칸이 있으면 글이 빈칸에서 잘려 표시의 짝이 조각마다 어긋난다:
 * "`SELECT ... {FOR UPDATE}`로 읽는"의 뒤 조각은 "`로 읽는"이라, 따로 그리면 "로 읽는"이 코드로 보인다 (2026-12-18).
 * 앞 조각에서 열린 표시는 그 조각 끝에서 닫고, 다음 글 조각에서 다시 열어 조각마다 짝이 맞게 한다
 */
export function shownParts(point: BlankPoint): (string | Blank)[] {
  let open = false;
  return point.parts.map((part) => {
    if (typeof part !== "string") return part;
    const text = open ? "`" + part : part;
    open = text.split("`").length % 2 === 0;
    // 다시 열자마자 닫히는 표시("``")는 빈 코드라 걷어 낸다
    return (open ? text + "`" : text).replaceAll("``", "");
  });
}

export function blanksOf(point: BlankPoint): Blank[] {
  return point.parts.filter((p): p is Blank => typeof p !== "string");
}

/**
 * 이 질문을 빈칸으로 확인할 수 있으면 줄마다의 빈칸을, 아니면 null(말이나 글로 답한다).
 * 모든 줄에 빈칸이 있어야 한다: 빈칸 없는 줄을 그대로 보여 주면 답의 일부를 먼저 보여 주게 된다
 */
export function blankPoints(card: Pick<QuestionCard, "blanks">): BlankPoint[] | null {
  const spec = card.blanks;
  if (!spec || spec.length === 0) return null;
  const points = spec.map(parseBlankPoint);
  return points.every((p) => blanksOf(p).length > 0) ? points : null;
}

/** 뒤집는 카드의 뒷면에 보일 줄: 빈칸 문장을 적어 둔 질문은 그 줄을 빈칸 없이, 아니면 null(포인트를 보인다) */
export function recallLines(card: Pick<QuestionCard, "blanks">): string[] | null {
  return blankPoints(card) && card.blanks ? card.blanks.map(plainOf) : null;
}

/** 한 줄의 길이 한도(괄호 덧붙임은 빼고 센다). 넘으면 한 줄에 두 가지를 담은 것이다 */
export const MAX_LINE = 45;
/** 질문 하나의 줄 수 한도. 넘으면 질문이 너무 크다 */
export const MAX_LINES = 4;

/** 글에 낱말이 보이는가. 영문과 숫자는 낱말 단위로 본다 ("id"는 "IDENTITY" 안에 있어도 보이는 것이 아니다) */
function shows(text: string, word: string): boolean {
  const t = text.toLowerCase().replace(/`/g, "");
  const w = word.toLowerCase();
  if (/^[\x20-\x7e]+$/.test(w)) {
    const inWord = (ch: string | undefined) => ch !== undefined && /[a-z0-9_]/.test(ch);
    for (let at = t.indexOf(w); at !== -1; at = t.indexOf(w, at + 1)) {
      if (!inWord(t[at - 1]) && !inWord(t[at + w.length])) return true;
    }
    return false;
  }
  return t.replace(/\s/g, "").includes(w.replace(/\s/g, ""));
}

/**
 * 빈칸 문장이 기준에 맞는지 본다. 어긋난 곳을 글로 돌려주고, 없으면 빈 목록이다.
 * 콘텐츠 저장소가 올리기 전에 같은 기준으로 검사한다(dev-lessons scripts/blanks.mjs). 기준을 바꾸면 두 곳을 함께 고친다.
 * - 줄은 1~4개이고 모든 줄에 빈칸이 있다
 * - 한 줄은 괄호 덧붙임을 빼고 45자를 넘지 않는다
 * - 빈칸의 답이 화면에 함께 보이는 글(질문, 다른 줄, 같은 줄의 빈칸 밖)에 나오지 않는다. 괄호 덧붙임은 답을 확인한 뒤에만 보여서 따지지 않는다
 * - 줄이 앞줄에 기대는 말로 시작하거나 "그것", "거기"로 앞줄을 가리키지 않는다. 줄만 읽어도 무엇을 묻는지 알 수 있어야 한다
 *   (주어가 빠진 줄까지는 잡지 못한다. 그것은 쓰는 사람이 본다)
 */
const LEANING = /^(그 뒤|그래서|그러면|그럼|그때|이때|있으면|없으면|아니면)|그것|거기/;

export function checkSpec(lines: readonly string[], question = ""): string[] {
  const issues: string[] = [];
  if (lines.length < 1 || lines.length > MAX_LINES) issues.push(`줄이 ${lines.length}개예요 (1~${MAX_LINES}개)`);
  const points = lines.map(parseBlankPoint);
  const visible = points.map((p) => p.parts.map((part) => (typeof part === "string" ? part : "□")).join(""));
  points.forEach((point, i) => {
    const length = [...point.parts.map((part) => (typeof part === "string" ? part : shownAnswer(part))).join("")].length;
    if (blanksOf(point).length === 0) issues.push(`${i + 1}번째 줄에 빈칸이 없어요`);
    if (length > MAX_LINE) issues.push(`${i + 1}번째 줄이 ${length}자예요 (${MAX_LINE}자까지)`);
    const leaning = LEANING.exec(visible[i].trim());
    if (leaning) issues.push(`${i + 1}번째 줄이 앞줄에 기대요 ("${leaning[0]}")`);
    for (const blank of blanksOf(point)) {
      const answer = shownAnswer(blank);
      if (shows(question, answer)) issues.push(`${i + 1}번째 줄의 답 "${answer}"가 질문에 보여요`);
      visible.forEach((text, j) => {
        if (shows(text, answer)) issues.push(`${i + 1}번째 줄의 답 "${answer}"가 ${j + 1}번째 줄에 보여요`);
      });
    }
  });
  return issues;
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

/**
 * 적는 도중에 "맞았어요"를 보여도 되는가. 한글을 조합하는 중(composing)에는 판정하지 않는다:
 * "커미"에 ㅅ을 붙이는 중처럼 글자가 아직 바뀌고 있어서, 스쳐 가는 모양이 답과 같아질 수 있다.
 * 맞으면 화면은 그 칸을 잠근다. 받아 주는 답 하나가 다른 답의 앞부분일 때("커밋"과 "커밋하다")는
 * 짧은 답에서 먼저 맞아 거기서 잠긴다: 짧은 답도 받아 주는 답이라 틀리게 잠기는 일은 없다.
 * 적는 도중에는 틀렸다고 하지 않는다
 */
export function isRightSoFar(input: string, blank: Blank, composing: boolean): boolean {
  return !composing && isRight(input, blank);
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

/** 힌트 단계. 0은 없음, 1은 초성, 2는 첫 글자까지, 3은 정답 */
export type HintLevel = 0 | 1 | 2 | 3;
export const ANSWER_LEVEL = 3;

/**
 * 빈칸의 힌트. 한글 낱말은 1단계에서 초성("ㅅㄴㅅ"), 2단계에서 첫 글자와 나머지 초성("스ㄴㅅ")을 보인다.
 * 영문 낱말(flush, DTO)은 초성이 없어서 1단계에 첫 글자, 2단계에 둘째 글자까지 보이고 나머지는 점이다.
 * 한글에 섞인 숫자와 영문("1차 캐시")은 그대로 보인다. 띄어쓰기는 늘 그대로다.
 * 3단계는 정답 그대로다: 몰라도 보고 직접 적어야 넘어간다
 */
export function hintFor(blank: Blank, level: HintLevel): string {
  if (level === 0) return "";
  if (level === ANSWER_LEVEL) return shownAnswer(blank);
  const chars = [...shownAnswer(blank)];
  if (chars.some(isHangul)) {
    const first = chars.findIndex((c) => c !== " ");
    return chars.map((c, i) => (isHangul(c) && !(level === 2 && i === first) ? choseong(c) : c)).join("");
  }
  let shown = 0;
  return chars.map((c) => (c === " " ? c : shown++ < level ? c : "·")).join("");
}

/**
 * 칸 안에 흐리게 깔아 두는 힌트에서 아직 적지 않은 부분. 적은 글자 수만큼 힌트의 앞을 걷어 낸다.
 * 띄어쓰기는 세지 않는다: "쓰기지연"처럼 붙여 적어도 남은 힌트가 밀리지 않는다
 */
export function hintRest(hint: string, typed: string): string {
  let left = [...typed].filter((c) => c.trim() !== "").length;
  const chars = [...hint];
  let i = 0;
  while (i < chars.length && left > 0) {
    if (chars[i] !== " ") left -= 1;
    i += 1;
  }
  // 띄어 쓴 바로 뒤라면 힌트의 띄어쓰기도 이미 적은 것이다
  if (chars[i] === " " && /\s$/.test(typed)) i += 1;
  return chars.slice(i).join("");
}

/** 답을 적는 글자: 한글, 영문, 숫자. 칸 옆의 작은 표시("한", "EN", "12")로 알려 준다 */
export type BlankScript = "ko" | "en" | "num";

/** 문장에 원래 있던 말의 글자를 따른다. 다른 표기(Hibernate, 하이버네이트)로 적어도 받아 주는 것은 그대로다 */
export function scriptOf(blank: Blank): BlankScript {
  const answer = shownAnswer(blank);
  if ([...answer].some(isHangul)) return "ko";
  return /^[\d\s.,]+$/.test(answer) ? "num" : "en";
}

/** 문장에 있던 말 말고도 받아 주는 답 (같은 뜻의 말, 다른 표기). 정답을 보여 줄 때 함께 알린다 */
export function otherAnswers(blank: Blank): string[] {
  const seen = new Set([normalize(blank.answers[0])]);
  const others: string[] = [];
  for (const answer of blank.answers.slice(1)) {
    const key = normalize(answer);
    if (seen.has(key)) continue;
    seen.add(key);
    others.push(answer.replace(/`/g, ""));
  }
  return others;
}

/** 글자 하나가 차지하는 너비(em). 한글은 한 칸, 영문과 숫자는 반 칸 남짓 */
function charWidth(c: string): number {
  return isHangul(c) ? 1 : c === " " ? 0.3 : 0.62;
}

/** 칸 안에 깔아 두는 글자 자리 하나. show는 힌트로 보이는 글자이고, 아직 모르는 자리는 빈 밑줄("")이다. 띄어쓰기는 밑줄 없는 틈(" ")이다 */
export interface Slot {
  show: string;
  width: number;
}

/**
 * 아직 적지 않은 글자의 자리. 힌트가 없어도 글자 수만큼 밑줄이 깔려서 몇 글자인지 알 수 있고,
 * 힌트를 보면 그 자리에 초성이나 첫 글자가 올라온다. 적은 만큼 앞에서부터 사라진다
 */
export function slotsLeft(blank: Blank, level: HintLevel, typed: string): Slot[] {
  const answer = [...shownAnswer(blank)];
  const shown = level === 0 ? answer.map((c) => (c === " " ? " " : "·")) : [...hintFor(blank, level)];
  const rest = [...hintRest(shown.join(""), typed)];
  const from = answer.length - rest.length;
  return rest.map((c, i) => ({ show: c === "·" ? "" : c, width: charWidth(answer[from + i]) }));
}

/** 빈칸의 너비(em). 글자 수를 짐작할 수 있게 정답의 길이를 따른다 */
export function blankWidth(blank: Blank): number {
  const width = [...shownAnswer(blank)].reduce((sum, c) => sum + charWidth(c), 0);
  return Math.max(1.6, Math.round(width * 10) / 10);
}

/**
 * 보고도 통과로 치는 힌트 단계 (2026-12-14). 졸업 확인(마지막 복습)은 힌트 없이, 그 전의 확인은 첫 힌트(한글은 초성, 영문은 첫 글자)까지다.
 * 받아 주는 답이 여럿인 빈칸에서는 개념을 알아도 어느 낱말을 적으라는 것인지 몰라 힌트를 본다. 첫 힌트는 그것을 알려 주는 정도다.
 * 백엔드 CoreQuestionSchedule.freeHints와 같은 기준이다. 바꾸면 두 곳을 함께 고친다
 */
export function freeHints(last: boolean): HintLevel {
  return last ? 0 : 1;
}

/** 채점한 포인트 하나: 빈칸마다 맞았는지와, 봐도 되는 것보다 힌트를 더 봤는지 */
export interface PointResult {
  right: boolean[];
  hinted: boolean;
}

/** free: 보고도 통과로 치는 힌트 단계 (freeHints). 적지 않으면 힌트를 하나라도 보면 놓친 것이다 */
export function gradePoint(point: BlankPoint, inputs: readonly string[], hint: HintLevel, free: HintLevel = 0): PointResult {
  return { right: blanksOf(point).map((b, i) => isRight(inputs[i] ?? "", b)), hinted: hint > free };
}

/** 빈칸을 채운 결과의 표시. 카드 복습에도 같은 표시가 있었으나 2026-12-13에 없앴다 */
export type Mark = "known" | "hazy";

/**
 * 채점 결과로 매기는 표시. 모든 빈칸을 맞히고 힌트를 봐도 되는 만큼만 봤어야 "기억났어요"다.
 * 힌트를 더 본 포인트는 맞혔어도 가물가물한 것이다: 혼자서는 꺼내지 못했다
 */
export function markOf(results: readonly PointResult[]): Mark {
  return results.every((r) => !r.hinted && r.right.every(Boolean)) ? "known" : "hazy";
}

export function rightCount(results: readonly PointResult[]): { right: number; total: number } {
  const all = results.flatMap((r) => r.right);
  return { right: all.filter(Boolean).length, total: all.length };
}
