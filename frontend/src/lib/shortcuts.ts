import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { formatLines, parseLines } from "./grading";

/**
 * 문제 풀이의 키보드 조작. PC에서 처음 써 보는 사람이 마우스 없이 풀 수 있게 한다.
 *
 * - Enter: 화면 아래의 주 버튼(제출, 다음)을 누른다. 어디서나 동작한다 (components/ui/buttons.tsx의 BottomActions)
 * - 글자 키(A~D, 숫자, O와 X): 보기를 고른다. 마우스와 키보드를 쓰는 넓은 화면에서만 동작하고, 화면의 안내에서 끌 수 있다.
 *   글자 하나짜리 단축키는 끌 수 있어야 한다 (WCAG 2.1.4). 음성 입력이나 화면 낭독기의 글자 키와 부딪히기 때문이다
 *
 * 키는 e.key가 아니라 e.code로 읽는다. 한글 입력 상태에서는 A를 눌러도 e.key가 "ㅁ"이나 "Process"로 온다.
 */

/** 글자 키 단축키와 그 안내를 보이는 조건. globals.css의 .kbd-hint와 같다 */
export const KEYBOARD_MEDIA = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

const OFF_KEY = "retrievo.shortcutsOff";
const CHANGED = "retrievo:shortcuts";

/** 숫자 키(위쪽 줄과 숫자 패드)가 가리키는 수. 1~9만 쓴다 */
export function digitOf(code: string): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? Number(m[1]) : null;
}

/** 보기 고르기: A~H나 1~9가 가리키는 보기의 자리(0부터). 보기 수를 넘으면 null */
export function choiceIndex(code: string, count: number): number | null {
  const letter = /^Key([A-H])$/.exec(code);
  const index = letter ? letter[1].charCodeAt(0) - 65 : (digitOf(code) ?? 0) - 1;
  return index >= 0 && index < count ? index : null;
}

/** O/X 고르기 */
export function oxOf(code: string): "O" | "X" | null {
  return code === "KeyO" ? "O" : code === "KeyX" ? "X" : null;
}

/** 줄 고르기: 고른 줄 목록("2,4")에서 한 줄을 넣거나 뺀다. 남은 줄이 없으면 null */
export function toggleLine(selected: string | null, line: number): string | null {
  const set = new Set(parseLines(selected ?? ""));
  if (set.has(line)) set.delete(line);
  else set.add(line);
  return set.size ? formatLines(set) : null;
}

/** 보기 수에 맞는 안내의 글자 범위. 예: 4개면 "A~D" */
export function letterRange(count: number): string {
  return count <= 1 ? "A" : `A~${"ABCDEFGH"[Math.min(count, 8) - 1]}`;
}

type KeyTarget = "typing" | "control" | "choice" | "page";

/**
 * 키를 누른 자리. typing: 글을 적는 칸, control: 버튼과 링크(Enter는 그 버튼의 것이다),
 * choice: 보기, 체크 항목, 고르는 코드 줄(고르는 버튼이라 Enter를 제출로 쓴다. 키보드로는 Space로 고른다), page: 그 밖
 */
export function keyTarget(target: EventTarget | null): KeyTarget {
  if (!(target instanceof HTMLElement)) return "page";
  if (target.isContentEditable || target.matches("input, textarea, select")) return "typing";
  if (target.matches('[role="radio"], [role="checkbox"], [data-choice]')) return "choice";
  if (target.closest("button, a[href], summary")) return "control";
  return "page";
}

/**
 * 화면 전체의 keydown. 안내 시트나 레슨 다시 읽기 같은 창(aria-modal)이 떠 있는 동안에는 부르지 않는다.
 * 누르고 있어서 반복되는 키도 넘기지 않는다: Enter를 누르고 있다고 문제가 줄줄이 넘어가면 안 된다
 * repeat을 켜면 반복되는 키도 넘긴다 (카드 복습에서 화살표를 누르고 있으면 카드가 이어서 넘어간다). 받는 쪽이 e.repeat을 보고 가린다
 */
export function useKeydown(handler: (e: KeyboardEvent) => void, { repeat = false }: { repeat?: boolean } = {}) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || (e.repeat && !repeat)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    handler(e);
  });
  useEffect(() => {
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

/** 조합 키 없이 누른 글자 키인가. Ctrl+C 같은 브라우저 단축키를 가로채지 않는다 */
export function plainKey(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey;
}

function readOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) !== null;
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(KEYBOARD_MEDIA);
  media.addEventListener("change", onChange);
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    media.removeEventListener("change", onChange);
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 글자 키 단축키가 지금 동작하는가: 넓은 화면이고 마우스를 쓰며, 사용자가 끄지 않았다 */
function readOn(): boolean {
  return window.matchMedia(KEYBOARD_MEDIA).matches && !readOff();
}

/**
 * 글자 키 단축키의 상태. on이면 동작한다. off는 사용자가 껐는지(안내 문구를 고르는 데 쓴다).
 * 끈 것은 이 브라우저에 남는다
 */
export function useShortcuts(): { on: boolean; off: boolean; toggle: () => void } {
  const on = useSyncExternalStore(subscribe, readOn, () => false);
  const off = useSyncExternalStore(subscribe, readOff, () => false);
  const toggle = () => {
    try {
      if (readOff()) localStorage.removeItem(OFF_KEY);
      else localStorage.setItem(OFF_KEY, "1");
    } catch {
      // 저장하지 못하면 바뀌지 않을 뿐이다
    }
    window.dispatchEvent(new Event(CHANGED));
  };
  return { on, off, toggle };
}
