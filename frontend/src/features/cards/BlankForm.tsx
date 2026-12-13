"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import {
  ANSWER_LEVEL,
  blanksOf,
  blankWidth,
  gradePoint,
  hintFor,
  isRightSoFar,
  otherAnswers,
  scriptOf,
  shownAnswer,
  slotsLeft,
  type Blank,
  type BlankPoint,
  type BlankScript,
  type HintLevel,
  type PointResult,
} from "@/lib/blanks";
import { Inline } from "./parts";

/**
 * 빈칸을 채우는 칸들과 그 결과 (docs/roadmap.md "빈칸 채우기 카드"). 매일 복습(check/BlankReview)이 쓴다. 카드 복습은 2026-12-11부터 뒤집는 카드만 낸다.
 * 판정은 lib/blanks.ts가 한다. 여기는 적는 동안의 화면만 맡는다.
 *
 * - 맞게 적은 칸은 그 자리에서 민트색과 체크로 바뀐다. 한글을 조합하는 중에는 판정하지 않고, 적는 도중에는 틀렸다고 하지 않는다.
 *   맞은 칸은 잠그고(더 고칠 수 없다) 커서를 아직 맞히지 못한 다음 칸으로 옮긴다
 * - 모든 칸이 맞으면 맞았다는 표시를 잠깐 보인 뒤 저절로 채점한다. 포기하고 넘어가는 길은 없다:
 *   모르면 힌트를 끝까지 봐서 정답을 보고, 그것을 직접 적어야 넘어간다 (2026-12-11)
 * - 힌트 버튼은 화면 아래에 하나다 (bar). 커서가 있는 칸의 힌트를 한 단계씩 더 본다: 초성, 첫 글자, 정답.
 *   커서가 없으면 아직 맞히지 못한 첫 칸이다. 힌트는 칸 안에 흐리게 깔리고, 적는 동안에도 아직 적지 않은 부분은 계속 보인다.
 *   받아 주는 다른 답(같은 뜻의 말, 한글과 영문 표기)의 힌트도 같은 단계로 그 칸이 있는 줄 밑에 글로 보이고, 한 번 나오면 남는다
 * - 폰에서 자판이 뜨면 버튼 영역이 자판 바로 위로 올라온다 (useKeyboardInset). 누를 때 칸의 커서를 뺏지 않아 자판이 내려가지 않는다
 * - 칸의 앞머리에 답을 적는 글자("한", "EN", "12")가 있다. 맞으면 그 자리가 체크로 바뀐다
 *
 * 키보드: 첫 칸에 커서가 있다. 칸에서 위나 아래 화살표, 또는 세미콜론(;)을 누르면 그 칸의 힌트를 본다. Tab으로 칸을 옮긴다.
 * Enter는 아직 맞히지 못한 다음 칸으로 간다. 폰에서는 자판의 이동 키가 같은 일을 해서 자판을 내리지 않고 끝까지 적을 수 있다
 */

/** 맞았다는 표시를 보여 주고 채점으로 넘어가기까지 */
const ADVANCE_MS = 500;
/** 한글을 조합하다 멈춘 뒤 판정하기까지. 마지막 글자는 다음 키를 누르기 전까지 조합이 끝나지 않는다 */
const SETTLE_MS = 400;

const SCRIPT: Record<BlankScript, { mark: string; name: string }> = {
  ko: { mark: "한", name: "한글" },
  en: { mark: "EN", name: "영문" },
  num: { mark: "12", name: "숫자" },
};

/** 글자 키 가운데 힌트를 보는 키. 칸에 적히지 않는다 */
const HINT_KEY = ";";

const HINT_LABEL = ["힌트 보기", "힌트 더 보기", "정답 보기", "정답을 보고 적어 보세요"] as const;

/**
 * 화면 아래가 자판에 가려진 높이(px). 자판이 없으면 0이다.
 * 아이폰은 자판이 떠도 화면의 틀(layout viewport)이 줄지 않아서 아래에 붙인 것이 자판 뒤에 남는다.
 * 눈에 보이는 영역(visualViewport)과의 차이만큼 올려 준다. 안드로이드 크롬도 같은 식으로 잰다.
 * 두 손가락으로 확대한 동안에는 재지 않는다: 보이는 영역이 줄어든 것이지 자판이 아니다
 */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => {
      const gap = document.documentElement.clientHeight - view.height - view.offsetTop;
      setInset(Math.abs(view.scale - 1) < 0.01 && gap > 80 ? Math.round(gap) : 0);
    };
    update();
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

/** 채점한 것: 줄마다의 결과와, 그때 칸에 적혀 있던 말과 본 힌트 (줄의 칸 가운데 가장 많이 본 단계) */
export interface BlankGraded {
  results: PointResult[];
  inputs: string[][];
  hints: HintLevel[];
}

export function useBlankForm(
  points: BlankPoint[],
  {
    focus,
    free = 0,
    onGraded,
  }: {
    /** 보고도 통과로 치는 힌트 단계 (lib/blanks.ts의 freeHints) */
    free?: HintLevel;
    /** 열리면 첫 칸에 커서를 둘지. 폰에서도 둔다 (자판이 뜨면 브라우저가 칸이 보이게 올려 준다) */
    focus: boolean;
    /** 모든 칸을 맞혀 채점했을 때 한 번 부른다 */
    onGraded: (graded: BlankGraded) => void;
  },
): {
  /** 칸들. 채점하기 전의 화면에 놓는다 */
  form: ReactNode;
  /** 채점한 뒤의 결과. 그 전에는 null */
  graded: BlankGraded | null;
  /** 화면 아래의 힌트 버튼 영역. 채점하기 전의 화면 맨 아래에 놓는다. below는 버튼 아래에 붙이는 것 (자판이 떠 있으면 숨긴다) */
  bar: (below?: ReactNode) => ReactNode;
} {
  /** 줄마다 빈칸에 적은 말 */
  const [inputs, setInputs] = useState<string[][]>(() => points.map((p) => blanksOf(p).map(() => "")));
  /** 칸마다 본 힌트 단계 */
  const [hints, setHints] = useState<HintLevel[][]>(() => points.map((p) => blanksOf(p).map(() => 0)));
  /** 마지막으로 커서가 있던 칸. 힌트 버튼은 이 칸의 힌트를 본다 */
  const [active, setActive] = useState<[number, number] | null>(null);
  const [graded, setGraded] = useState<BlankGraded | null>(null);
  /** 칸마다 맞혔는지. 맞힌 칸은 잠겨서 적은 말이 더 바뀌지 않는다 */
  const [solved, setSolved] = useState<boolean[][]>(() => points.map((p) => blanksOf(p).map(() => false)));
  /** 잠근 칸("줄-빈칸"). 화면이 다시 그려지기 전에 들어오는 입력도 막으려고 따로 적어 둔다 */
  const locked = useRef(new Set<string>());
  const formRef = useRef<HTMLOListElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const lastHintKey = useRef(-1000);
  const barRef = useRef<HTMLDivElement>(null);
  const inset = useKeyboardInset();

  const allSolved = solved.every((row) => row.every(Boolean));

  const grade = () => {
    if (graded) return;
    const lineHints = hints.map((row) => Math.max(...row) as HintLevel);
    const done = { results: points.map((p, i) => gradePoint(p, inputs[i], lineHints[i], free)), inputs, hints: lineHints };
    setGraded(done);
    onGraded(done);
  };

  // 모든 칸이 맞으면 표시를 잠깐 보여 준 뒤 채점한다
  useEffect(() => {
    if (!allSolved || graded) return;
    const timer = window.setTimeout(grade, ADVANCE_MS);
    return () => window.clearTimeout(timer);
    // 칸이 모두 맞은 순간의 값으로 넘어간다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSolved, graded]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  useEffect(() => {
    if (focus) formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setInput = (p: number, b: number, value: string) =>
    setInputs((all) => all.map((row, i) => (i === p ? row.map((v, j) => (j === b ? value : v)) : row)));

  /** 아직 맞히지 못한 다음 칸으로 커서를 옮긴다 (끝까지 가면 앞에서부터) */
  const focusNext = (from: HTMLInputElement) => {
    const all = [...(formRef.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    const at = all.indexOf(from);
    const order = [...all.slice(at + 1), ...all.slice(0, at)];
    order.find((other) => !locked.current.has(other.dataset.blank ?? ""))?.focus();
  };

  /**
   * 적은 말이 답과 같으면 그 칸을 잠그고 커서를 아직 맞히지 못한 다음 칸으로 옮긴다.
   * 커서는 한 박자 뒤에 옮긴다: 그사이 Tab이나 손가락으로 다른 곳에 갔으면 따라가지 않는다
   */
  const judge = (p: number, b: number, input: HTMLInputElement, move: boolean) => {
    const key = `${p}-${b}`;
    const value = input.value;
    if (locked.current.has(key) || !isRightSoFar(value, blanksOf(points[p])[b], false)) return;
    locked.current.add(key);
    setInput(p, b, value);
    setSolved((all) => all.map((row, i) => (i === p ? row.map((v, j) => (j === b ? true : v)) : row)));
    if (!move) return;
    window.setTimeout(() => {
      if (document.activeElement === input) focusNext(input);
    }, 0);
  };

  /**
   * 세미콜론(;)을 이 칸의 힌트 키로 써도 되는가. 받아 주는 답에 세미콜론이 있는 칸에서는 글자로 둔다.
   * 세미콜론은 손을 옮기지 않고 누르는 자리(오른손 새끼손가락)이고 한글 자판에서도 같은 글자다
   */
  const hintKeyFree = (p: number, b: number) => !blanksOf(points[p])[b].answers.some((a) => a.includes(HINT_KEY));

  const type = (p: number, b: number, e: ChangeEvent<HTMLInputElement>) => {
    // 잠근 칸에 뒤늦게 들어오는 입력(조합하던 글자)은 버린다
    if (locked.current.has(`${p}-${b}`)) return;
    const input = e.target;
    // 힌트 키는 키가 아니라 적힌 글자로 받는다: 한글을 조합하는 중에는 입력기가 키를 가져가서 막을 수 없고, 조합을 끝낸 뒤 글자로 들어온다
    if (input.value.includes(HINT_KEY) && hintKeyFree(p, b)) {
      setInput(p, b, input.value.replaceAll(HINT_KEY, ""));
      return moreHint(p, b);
    }
    setInput(p, b, input.value);
    // 조합하는 동안에는 판정을 미룬다. 조합이 끝나거나(다음 글자, Enter, 칸을 떠남) 잠깐 멈추면 판정한다
    window.clearTimeout(settle.current);
    if ((e.nativeEvent as InputEvent).isComposing) {
      settle.current = window.setTimeout(() => judge(p, b, input, true), SETTLE_MS);
    } else {
      judge(p, b, input, true);
    }
  };

  /** 조합이 끝났거나 칸을 떠났다. 칸을 떠날 때는 커서를 옮기지 않는다: 가려는 곳이 따로 있다 */
  const endComposing = (p: number, b: number, input: HTMLInputElement, move: boolean) => {
    window.clearTimeout(settle.current);
    judge(p, b, input, move);
  };

  const moreHint = (p: number, b: number) =>
    setHints((all) =>
      all.map((row, i) => (i === p ? row.map((h, j) => (j === b ? (Math.min(h + 1, ANSWER_LEVEL) as HintLevel) : h)) : row)),
    );

  /** 힌트 버튼이 가리키는 칸: 커서가 있던 칸, 그 칸을 이미 맞혔거나 커서를 둔 적이 없으면 아직 맞히지 못한 첫 칸 */
  const target = ((): [number, number] | null => {
    if (active && !solved[active[0]][active[1]]) return active;
    for (let p = 0; p < solved.length; p++) {
      const b = solved[p].indexOf(false);
      if (b !== -1) return [p, b];
    }
    return null;
  })();
  const targetBlank = target && blanksOf(points[target[0]])[target[1]];
  const targetLevel: HintLevel = target ? hints[target[0]][target[1]] : 0;

  /** 힌트 버튼. 그 칸에 커서를 돌려놓는다: 자판이 내려가 있었으면 다시 뜨고, 본 힌트를 바로 이어 적을 수 있다 */
  const hintTarget = () => {
    if (!target) return;
    moreHint(target[0], target[1]);
    formRef.current?.querySelector<HTMLInputElement>(`input[data-blank="${target[0]}-${target[1]}"]`)?.focus();
  };

  // 자판 위로 올라온 버튼 영역이 적고 있는 칸을 가리면 그만큼 화면을 올린다
  useEffect(() => {
    if (inset === 0) return;
    const frame = window.requestAnimationFrame(() => {
      const input = document.activeElement;
      const bar = barRef.current;
      if (!bar || !(input instanceof HTMLInputElement) || !formRef.current?.contains(input)) return;
      const over = input.getBoundingClientRect().bottom + 12 - bar.getBoundingClientRect().top;
      if (over > 0) window.scrollBy({ top: over });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [inset, active, targetLevel]);

  /**
   * 칸에서 누르는 키. 위와 아래 화살표는 그 칸의 힌트를 한 단계 더 본다 (세미콜론은 type이 받는다): 한 줄짜리 칸에서는 쓰임이 없고 글자를 적는 데도 쓰지 않는 키다.
   * 한글을 조합하는 중에도 받는다 (code는 입력기와 상관없이 같다). 꾹 눌러 되풀이되는 것과, 입력기가 같은 키를 두 번 알리는 것은 한 번으로 친다.
   * Enter는 아직 맞히지 못한 다음 칸으로 간다. 모두 맞았으면 기다리지 않고 채점한다.
   * 한글을 조합하는 중의 Enter는 글자를 정하는 것이라 넘기지 않는다
   */
  const onKey = (p: number, b: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    // 세미콜론을 꾹 눌러 되풀이되는 것은 버린다. 처음 누른 것은 적힌 글자로 받는다 (type)
    if (e.code === "Semicolon" && e.repeat && hintKeyFree(p, b)) return e.preventDefault();
    if ((e.code === "ArrowDown" || e.code === "ArrowUp") && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      // 입력기가 같은 키를 두 번 알리는 것만 거른다. 시각이 뒤로 간 것(음수)은 다른 누름이다
      const since = e.timeStamp - lastHintKey.current;
      if (e.repeat || (since >= 0 && since < 80)) return;
      lastHintKey.current = e.timeStamp;
      return moreHint(p, b);
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (allSolved) return grade();
    focusNext(e.currentTarget);
  };

  /**
   * 받아 주는 다른 답의 힌트. 칸 안에는 담지 못해서 그 칸이 있는 줄 밑에 글로 보인다.
   * 칸에서 본 단계를 그대로 따른다: 초성 단계면 다른 답도 초성, 정답 단계면 모두 그대로다. 다른 답이 없는 칸은 빈 글이다
   */
  const othersHint = (blank: Blank, level: HintLevel) =>
    level === 0
      ? ""
      : otherAnswers(blank)
          .map((answer) => hintFor({ answers: [answer] }, level))
          .join(", ");

  /** 마지막 줄의 마지막 빈칸에서는 자판의 이동 키가 "완료"다 */
  const lastPoint = points.length - 1;
  const form = (
    <>
      <ol ref={formRef} className="mt-1 flex flex-col">
        {points.map((point, p) => {
          const blanks = blanksOf(point);
          let b = -1;
          return (
            <li key={p} className={`py-3 ${p > 0 ? "border-t border-line" : ""}`}>
              {/* 글은 16px이다. 그보다 작으면 아이폰이 입력 칸에 커서를 둘 때 화면을 확대한다 */}
              <p className="text-[16px] leading-[2.6] font-medium text-ink">
                {point.parts.map((part, i) => {
                  if (typeof part === "string") return <Inline key={i} text={part} />;
                  b += 1;
                  const at = b;
                  const value = inputs[p][at];
                  const ok = solved[p][at];
                  const level = hints[p][at];
                  const aimed = target !== null && target[0] === p && target[1] === at;
                  const script = SCRIPT[scriptOf(part)];
                  const letters = [...shownAnswer(part)].filter((c) => c !== " ").length;
                  const slots = ok ? [] : slotsLeft(part, level, value);
                  return (
                    <span
                      key={i}
                      className={`field mx-1 inline-flex h-9 max-w-full items-center rounded-lg border align-middle transition-colors duration-150 motion-reduce:transition-none ${
                        ok ? "border-ok bg-ok-soft" : "border-line-strong bg-surface focus-within:border-accent focus-within:bg-white"
                      }`}
                      // 초점 외곽선을 상자에 붙인다. 줄 높이에 남는 틈이 3px뿐이라, 띄우면(기본 2px) 줄 밑의 힌트 줄에 닿는다
                      style={{ outlineOffset: 0 }}
                    >
                      {/* 답을 적는 글자. 맞으면 체크로 바뀐다. 낭독기에는 칸의 이름으로 알린다 */}
                      <span
                        aria-hidden="true"
                        className={`flex w-7 shrink-0 items-center justify-center self-stretch border-r text-[11px] leading-none font-semibold ${
                          ok ? "border-ok/30 text-ok-ink" : "border-line text-muted"
                        }`}
                      >
                        {ok ? <CheckIcon size={13} strokeWidth={3} className="pop" /> : script.mark}
                      </span>
                      <span className="relative flex h-full items-center pl-1.5">
                        {/* 아직 적지 않은 글자의 자리: 글자 수만큼의 밑줄, 힌트를 보면 그 위에 흐린 글자 */}
                        {slots.length > 0 && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-1.5 flex items-center text-[16px] font-semibold whitespace-pre"
                          >
                            <span className="invisible">{value}</span>
                            {slots.map((slot, k) => (
                              <span
                                key={k}
                                className="box-border inline-flex h-[1.5em] justify-center leading-[1.5] text-soft/70"
                                // 밑줄 사이를 띄워서 글자 수를 셀 수 있게 한다. 자리의 너비는 그대로라 적은 글자와 어긋나지 않는다
                                style={{ width: `${slot.width}em`, padding: slot.width < 1 ? "0 1.5px" : "0 3px" }}
                              >
                                <span
                                  className={`flex w-full justify-center border-b-2 ${
                                    slot.show === " " ? "border-transparent" : "border-soft/50"
                                  }`}
                                >
                                  {slot.show.trim()}
                                </span>
                              </span>
                            ))}
                          </span>
                        )}
                        <input
                          type="text"
                          value={value}
                          onChange={(e) => type(p, at, e)}
                          onCompositionEnd={(e) => endComposing(p, at, e.currentTarget, true)}
                          onBlur={(e) => endComposing(p, at, e.currentTarget, false)}
                          onFocus={() => setActive([p, at])}
                          // 맞힌 칸은 고칠 수 없고 Tab으로도 들르지 않는다
                          readOnly={ok}
                          tabIndex={ok ? -1 : undefined}
                          data-blank={`${p}-${at}`}
                          onKeyDown={onKey(p, at)}
                          aria-keyshortcuts="ArrowDown ArrowUp ;"
                          data-solved={ok}
                          aria-label={`포인트 ${p + 1}의 빈칸${blanks.length > 1 ? ` ${at + 1}` : ""}, ${script.name} ${letters}글자${ok ? ", 맞았어요" : ""}`}
                          aria-describedby={aimed && level > 0 ? "blank-hint" : undefined}
                          enterKeyHint={p === lastPoint && at === blanks.length - 1 ? "done" : "next"}
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className={`relative h-full bg-transparent pr-1.5 text-[16px] font-semibold ${ok ? "text-ok-ink" : "text-accent-ink"}`}
                          style={{ width: `calc(${blankWidth(part)}em + 10px)` }}
                        />
                      </span>
                    </span>
                  );
                })}
              </p>
              {/*
                힌트를 본 칸마다 한 줄씩. 커서가 다른 칸으로 가거나 칸을 맞힌 뒤에도 남는다: 사라지면 아래 줄들이 다시 당겨져 화면이 흔들린다.
                낭독기에는 아래 버튼 영역의 글(blank-hint)이 읽어 준다
              */}
              {blanks.map((blank, k) => {
                const hint = othersHint(blank, hints[p][k]);
                return (
                  hint && (
                    <p key={k} aria-hidden="true" className="fade-up mt-1 pb-1 pl-1 text-[13px] leading-relaxed text-muted">
                      {hints[p][k] === ANSWER_LEVEL ? "다른 답" : "다른 답의 힌트"}{" "}
                      <span className="font-semibold text-ink-2">{hint}</span>
                    </p>
                  )
                );
              })}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {allSolved ? "빈칸을 모두 맞혔어요. 답으로 넘어가요." : ""}
      </p>
    </>
  );

  const keyboardUp = inset > 0;
  const bar = (below?: ReactNode) => (
    <>
      {/* 버튼 영역이 자판 위로 올라온 만큼, 그 아래에 가려지는 글을 올려 볼 자리 */}
      {keyboardUp && <div aria-hidden="true" className="shrink-0" style={{ height: inset }} />}
      <div
        ref={barRef}
        className={`bottom-bar sticky bottom-0 z-10 mt-auto flex flex-col gap-1 px-6 ${keyboardUp ? "pt-2 pb-2" : "pt-4 pb-6"}`}
        style={keyboardUp ? { transform: `translateY(-${inset}px)` } : undefined}
      >
        {/* 힌트는 칸 안에 흐리게, 받아 주는 다른 답은 줄 밑에 보인다. 낭독기에는 여기서 글로 읽어 준다 */}
        <p id="blank-hint" aria-live="polite" className="sr-only">
          {targetBlank && targetLevel > 0 && (
            <>
              힌트: {hintFor(targetBlank, targetLevel)}.
              {othersHint(targetBlank, targetLevel) && ` 다른 답: ${othersHint(targetBlank, targetLevel)}`}
            </>
          )}
        </p>
        <button
          type="button"
          // 누를 때 칸의 커서를 뺏지 않는다: 커서를 잃으면 폰의 자판이 내려간다
          onMouseDown={(e) => e.preventDefault()}
          onClick={hintTarget}
          // disabled로 막으면 누른 버튼이 초점을 잃는다
          aria-disabled={!target || targetLevel === ANSWER_LEVEL}
          className={`flex w-full items-center justify-center gap-2.5 rounded-full border border-line-strong bg-white font-semibold text-ink-2 active:bg-surface aria-disabled:text-soft aria-disabled:active:bg-white ${
            keyboardUp ? "h-11 text-[15px]" : "h-14 text-[17px]"
          }`}
        >
          {HINT_LABEL[targetLevel]}
          {/* 그 칸에서 본 힌트 단계 */}
          <span aria-hidden="true" className="flex gap-1">
            {[1, 2, 3].map((step) => (
              <span key={step} className={`size-1.5 rounded-full ${step <= targetLevel ? "bg-accent" : "bg-line-strong"}`} />
            ))}
          </span>
        </button>
        {!keyboardUp && below}
      </div>
    </>
  );

  return { form, graded, bar };
}

/**
 * 채점한 줄들. 줄마다 맞혔는지를 표로 알리고, 빈칸 자리에 정답을 채워 보이며, 틀린 칸에는 무엇을 적었는지를 단다.
 * 문장 끝 괄호의 풀이는 여기서 처음 보인다.
 * 받아 주는 다른 답(같은 뜻의 말, 다른 표기)도 줄 밑에 함께 보인다.
 * accepted: 틀렸다고 나왔지만 같은 뜻으로 적었다고 인정한 줄. 맞힌 줄로 보인다. extra: 줄 아래에 붙이는 것 (인정하는 버튼)
 */
export function BlankLines({
  points,
  graded,
  accepted = [],
  extra,
}: {
  points: BlankPoint[];
  graded: BlankGraded;
  accepted?: readonly number[];
  extra?: (line: number) => ReactNode;
}) {
  return (
    <ol className="flex flex-col gap-4">
      {points.map((point, p) => {
        const result = graded.results[p];
        const took = accepted.includes(p);
        const ok = took || result.right.every(Boolean);
        let b = -1;
        const missed = blanksOf(point).flatMap((blank, j) =>
          result.right[j] ? [] : [{ answer: shownAnswer(blank), typed: graded.inputs[p][j].trim() }],
        );
        return (
          <li key={p}>
            <span
              key={String(ok)}
              className={`pop inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold ${
                ok ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
              }`}
            >
              {ok ? <CheckIcon size={12} strokeWidth={3} /> : <CloseIcon size={11} strokeWidth={3} />}
              {ok ? "맞혔어요" : "틀렸어요"}
            </span>
            {/* 봐도 되는 첫 힌트만 본 줄은 통과지만, 봤다는 것은 알린다 */}
            {(result.hinted || graded.hints[p] > 0) && (
              <span className="ml-2 text-[13px] text-muted">{result.hinted ? "힌트를 봤어요" : "첫 힌트만 봤어요"}</span>
            )}
            <p className="mt-2 text-[15px] leading-[1.9] font-semibold text-ink">
              {point.parts.map((part, i) => {
                if (typeof part === "string") return <Inline key={i} text={part} />;
                b += 1;
                return (
                  <span
                    key={i}
                    className={`mx-0.5 rounded-md px-1.5 py-0.5 ${
                      took || result.right[b] ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
                    }`}
                  >
                    {shownAnswer(part)}
                  </span>
                );
              })}
            </p>
            {/* 받아 주는 다른 답. 적는 동안에는 힌트를 봐야 나오지만, 결과에서는 늘 보인다: 다음에는 어느 말로 적어도 된다는 것을 알려 준다 */}
            {blanksOf(point).map((blank, j) => {
              const others = otherAnswers(blank);
              return (
                others.length > 0 && (
                  <p key={j} className="mt-0.5 text-[13px] leading-relaxed text-muted">
                    {blanksOf(point).length > 1 ? `${shownAnswer(blank)}의 다른 답` : "다른 답"}{" "}
                    <span className="font-semibold text-ink-2">{others.join(", ")}</span>
                  </p>
                )
              );
            })}
            {missed.map((m) => (
              <p key={m.answer} className="mt-0.5 text-[13px] leading-relaxed text-muted">
                {m.typed ? `${m.answer} 자리에 "${m.typed}"라고 적었어요` : `${m.answer} 자리를 비워 뒀어요`}
              </p>
            ))}
            {point.aside && (
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                <Inline text={point.aside} />
              </p>
            )}
            {extra?.(p)}
          </li>
        );
      })}
    </ol>
  );
}
