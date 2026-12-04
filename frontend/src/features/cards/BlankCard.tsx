"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import type { QuestionCard } from "@/lib/api";
import {
  blanksOf,
  blankWidth,
  gradePoint,
  hintFor,
  isRightSoFar,
  markOf,
  rightCount,
  scriptOf,
  shownAnswer,
  slotsLeft,
  type BlankScript,
  type BlankPoint,
  type HintLevel,
  type PointResult,
} from "@/lib/blanks";
import type { Mark } from "@/lib/cards";
import { LessonPeek } from "../check/LessonPeek";
import { Inline, TopBar } from "./parts";

/**
 * 빈칸 채우기 카드 (시범으로 JPA 과정, docs/roadmap.md "빈칸 채우기 카드").
 * 질문 아래에 포인트 문장의 뼈대를 보이고 핵심 낱말만 빈칸으로 둔다. 칸의 너비가 글자 수를 알려 준다.
 * 낱말을 적으면 정해 둔 답과 같은지만 본다 (lib/blanks.ts). 모델을 부르지 않는다.
 *
 * - 맞게 적은 칸은 그 자리에서 민트색과 체크로 바뀐다. 한글을 조합하는 중에는 판정하지 않고, 적는 도중에는 틀렸다고 하지 않는다.
 *   맞은 칸은 잠그고(더 고칠 수 없다) 커서를 아직 맞히지 못한 다음 칸으로 옮긴다
 * - 모든 칸이 맞으면 맞았다는 표시를 잠깐 보인 뒤 저절로 답(뒷면)으로 넘어간다. 모르면 "모르겠어요, 답 보기"로 넘어간다
 * - 힌트는 포인트마다 있다. 한 번 누르면 초성, 한 번 더 누르면 첫 글자까지 칸 안에 흐리게 깔린다.
 *   적는 동안에도 아직 적지 않은 부분은 계속 보인다. 힌트를 본 포인트는 가물가물한 것으로 친다
 * - 칸의 앞머리에 답을 적는 글자("한", "EN", "12")가 있다. 맞으면 그 자리가 체크로 바뀐다
 * - 표시는 결과로 매긴다: 모든 빈칸을 힌트 없이 맞히면 "기억났어요", 아니면 "가물가물해요".
 *   받아 줄 답을 다 적어 두지 못했을 수 있어서, 틀렸다고 나온 답이 맞다고 보면 "기억났어요"로 바꿀 수 있다
 *
 * 키보드: 카드가 열리면 첫 칸에 커서가 있다. 칸에서 아래 화살표를 누르면 그 포인트의 힌트를 본다. Tab으로 칸을 옮긴다. Enter는 아직 맞히지 못한 다음 칸으로 간다. 폰에서는 자판의 이동 키가 같은 일을 해서
 * 자판을 내리지 않고 끝까지 적을 수 있다. 답을 본 뒤의 Enter는 다음 카드다
 */

/** 맞았다는 표시를 보여 주고 답으로 넘어가기까지 */
const ADVANCE_MS = 500;
/** 한글을 조합하다 멈춘 뒤 판정하기까지. 마지막 글자는 다음 키를 누르기 전까지 조합이 끝나지 않는다 */
const SETTLE_MS = 400;
/** 답으로 넘어온 직후에 Enter를 받지 않는 동안. 칸에서 누르던 Enter가 답을 건너뛰지 않게 한다 */
const ENTER_GUARD_MS = 700;

const SCRIPT: Record<BlankScript, { mark: string; name: string }> = {
  ko: { mark: "한", name: "한글" },
  en: { mark: "EN", name: "영문" },
  num: { mark: "12", name: "숫자" },
};
export function BlankCard({
  card,
  points,
  index,
  total,
  flipped,
  again,
  revisit,
  onGraded,
  onMark,
  onBack,
}: {
  card: QuestionCard;
  points: BlankPoint[];
  index: number;
  total: number;
  /** 이 카드의 답을 확인했는지 */
  flipped: boolean;
  again: boolean;
  /** 앞 카드로 돌아와 적은 답이 없을 때 대신 보일 화면 (뒤집는 카드의 뒷면) */
  revisit: ReactNode;
  onGraded: () => void;
  onMark: (value: Mark) => void;
  onBack: () => void;
}) {
  /** 포인트마다 빈칸에 적은 말 */
  const [inputs, setInputs] = useState<string[][]>(() => points.map((p) => blanksOf(p).map(() => "")));
  const [hints, setHints] = useState<HintLevel[]>(() => points.map(() => 0));
  const [results, setResults] = useState<PointResult[] | null>(null);
  /** 틀렸다고 나온 답을 맞다고 보고 "기억났어요"로 바꿨는지 */
  const [overridden, setOverridden] = useState(false);
  const [peeking, setPeeking] = useState(false);
  /** 칸마다 맞혔는지. 맞힌 칸은 잠겨서 적은 말이 더 바뀌지 않는다 */
  const [solved, setSolved] = useState<boolean[][]>(() => points.map((p) => blanksOf(p).map(() => false)));
  /** 잠근 칸("포인트-빈칸"). 화면이 다시 그려지기 전에 들어오는 입력도 막으려고 따로 적어 둔다 */
  const locked = useRef(new Set<string>());
  const [enterReady, setEnterReady] = useState(false);
  const formRef = useRef<HTMLOListElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const lastHintKey = useRef(-1000);

  const allSolved = solved.every((row) => row.every(Boolean));
  const graded = results !== null;

  // 모든 칸이 맞으면 표시를 잠깐 보여 준 뒤 답으로 넘어간다
  useEffect(() => {
    if (!allSolved || graded) return;
    const timer = window.setTimeout(() => {
      setResults(points.map((p, i) => gradePoint(p, inputs[i], hints[i])));
      onGraded();
    }, ADVANCE_MS);
    return () => window.clearTimeout(timer);
    // 칸이 모두 맞은 순간의 값으로 넘어간다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSolved, graded]);

  useEffect(() => {
    if (!graded) return;
    const timer = window.setTimeout(() => setEnterReady(true), ENTER_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [graded]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  // 카드가 열리면 바로 적을 수 있게 첫 칸에 커서를 둔다. 폰에서도 둔다 (자판이 뜨면 브라우저가 칸이 보이게 올려 준다)
  useEffect(() => {
    if (!flipped) formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (flipped && !results) return revisit;

  const grade = () => {
    setResults(points.map((p, i) => gradePoint(p, inputs[i], hints[i])));
    onGraded();
  };

  const setInput = (p: number, b: number, value: string) =>
    setInputs((all) => all.map((row, i) => (i === p ? row.map((v, j) => (j === b ? value : v)) : row)));

  /**
   * 적은 말이 답과 같으면 그 칸을 잠그고 커서를 아직 맞히지 못한 다음 칸으로 옮긴다 (끝까지 가면 앞에서부터).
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
      if (document.activeElement !== input) return;
      const all = [...(formRef.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
      const from = all.indexOf(input);
      const order = [...all.slice(from + 1), ...all.slice(0, from)];
      order.find((other) => !locked.current.has(other.dataset.blank ?? ""))?.focus();
    }, 0);
  };

  const type = (p: number, b: number, e: ChangeEvent<HTMLInputElement>) => {
    // 잠근 칸에 뒤늦게 들어오는 입력(조합하던 글자)은 버린다
    if (locked.current.has(`${p}-${b}`)) return;
    const input = e.target;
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

  /**
   * Enter: 아직 맞히지 못한 다음 칸으로 간다 (끝까지 가면 앞에서부터). 모두 맞았으면 기다리지 않고 답으로 넘어간다.
   * 한글을 조합하는 중의 Enter는 글자를 정하는 것이라 넘기지 않는다. 모르는 채로 답을 보는 것은 아래의 버튼이 한다
   */
  const moreHint = (p: number) => setHints((all) => all.map((h, i) => (i === p ? (Math.min(h + 1, 2) as HintLevel) : h)));

  /**
   * 칸에서 누르는 키. 아래 화살표는 그 포인트의 힌트를 한 단계 더 본다: 한 줄짜리 칸에서는 쓰임이 없고 글자를 적는 데도 쓰지 않는 키다.
   * 한글을 조합하는 중에도 받는다 (code는 입력기와 상관없이 같다). 꾹 눌러 되풀이되는 것과, 입력기가 같은 키를 두 번 알리는 것은 한 번으로 친다
   */
  const onKey = (p: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.code === "ArrowDown" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      if (e.repeat || e.timeStamp - lastHintKey.current < 80) return;
      lastHintKey.current = e.timeStamp;
      return moreHint(p);
    }
    onEnter(e);
  };

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (allSolved) return grade();
    const all = [...(formRef.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    const from = all.indexOf(e.currentTarget);
    const order = [...all.slice(from + 1), ...all.slice(0, from)];
    order.find((input) => !locked.current.has(input.dataset.blank ?? ""))?.focus();
  };

  const topBar = (
    <TopBar title={`${again ? "다시 보기 " : ""}${index + 1} / ${total}`} current={index + (results ? 1 : 0)} total={total} />
  );
  const header = (
    <>
      <div className="text-[13px] text-muted">
        {card.unit}, {card.lessonTitle}
      </div>
      <h1 className="mt-2 text-[19px] leading-[1.45] font-semibold tracking-[-0.4px]">{card.text}</h1>
    </>
  );

  if (results) {
    const auto = markOf(results);
    const final: Mark = overridden ? "known" : auto;
    const { right, total: blanks } = rightCount(results);
    const hinted = results.some((r) => r.hinted);
    /** 비워 둔 칸이 있으면 "같은 뜻으로 적었어요"가 성립하지 않는다 */
    const allTyped = inputs.every((row) => row.every((v) => v.trim() !== ""));
    return (
      <main className="app-frame">
        {topBar}
        <div className="flex flex-1 flex-col px-4 pt-6 pb-4">
          <article className="card fade-up flex flex-1 flex-col px-5 py-6">
            {header}
            <div className="mt-5 border-t border-line pt-5" aria-live="polite">
              <p className="text-[17px] font-semibold tracking-[-0.3px]">
                {right === blanks ? "빈칸을 모두 맞혔어요" : `빈칸 ${blanks}개 가운데 ${right}개를 맞혔어요`}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                {final === "known"
                  ? overridden
                    ? "기억났어요로 바꿨어요."
                    : "기억났어요로 표시해요."
                  : right === blanks && hinted
                    ? "힌트를 봐서 가물가물해요로 표시해요."
                    : "가물가물해요로 표시해요."}
              </p>

              <ol className="mt-4 flex flex-col gap-4">
                {points.map((point, p) => {
                  const result = results[p];
                  const ok = result.right.every(Boolean);
                  let b = -1;
                  const missed = blanksOf(point).flatMap((blank, j) =>
                    result.right[j] ? [] : [{ answer: shownAnswer(blank), typed: inputs[p][j].trim() }],
                  );
                  return (
                    <li key={p}>
                      <span
                        className={`pop inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold ${
                          ok ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
                        }`}
                      >
                        {ok ? <CheckIcon size={12} strokeWidth={3} /> : <CloseIcon size={11} strokeWidth={3} />}
                        {ok ? "맞혔어요" : "틀렸어요"}
                      </span>
                      {result.hinted && <span className="ml-2 text-[13px] text-muted">힌트를 봤어요</span>}
                      <p className="mt-2 text-[15px] leading-[1.9] font-semibold text-ink">
                        {point.parts.map((part, i) => {
                          if (typeof part === "string") return <Inline key={i} text={part} />;
                          b += 1;
                          return (
                            <span
                              key={i}
                              className={`mx-0.5 rounded-md px-1.5 py-0.5 ${
                                result.right[b] ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
                              }`}
                            >
                              {shownAnswer(part)}
                            </span>
                          );
                        })}
                      </p>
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
                    </li>
                  );
                })}
              </ol>

              <section className="mt-5 rounded-2xl bg-accent-soft px-4 py-3.5" aria-labelledby="blank-model-title">
                <h2 id="blank-model-title" className="text-[13px] font-medium text-accent-ink">
                  모범 답
                </h2>
                <p className="mt-1.5 text-[15px] leading-[1.7] text-ink-2">
                  <Inline text={card.modelAnswer} />
                </p>
              </section>
              <button
                type="button"
                onClick={() => setPeeking(true)}
                className="mt-3 inline-flex h-11 items-center text-[13px] font-medium text-muted underline underline-offset-2"
              >
                레슨에서 이 부분 다시 읽기
              </button>
            </div>
          </article>
        </div>
        <BottomActions enter={enterReady}>
          <PrimaryButton onClick={() => onMark(final)}>{index + 1 < total ? "다음 카드" : "마치기"}</PrimaryButton>
          {/* 힌트를 봤으면 바꿀 수 없다: 혼자서는 꺼내지 못한 것이다 */}
          {right < blanks && !hinted && allTyped && (
            <TextButton onClick={() => setOverridden((v) => !v)}>
              {overridden ? "가물가물해요로 되돌리기" : "같은 뜻으로 적었어요, 기억났어요로 바꾸기"}
            </TextButton>
          )}
          <KeyHint>Enter로 넘어가요.</KeyHint>
        </BottomActions>
        {peeking && (
          <LessonPeek lessonKey={card.lessonKey} lessonTitle={card.lessonTitle} anchor={card.anchor} onClose={() => setPeeking(false)} />
        )}
      </main>
    );
  }

  /** 마지막 포인트의 마지막 빈칸에서는 자판의 이동 키가 "완료"다 */
  const lastPoint = points.length - 1;
  return (
    <main className="app-frame">
      {topBar}
      <div className="flex flex-1 flex-col px-4 pt-6 pb-4">
        <article className="card fade-up flex flex-1 flex-col px-5 py-6">
          {header}
          <p className="mt-4 border-t border-line pt-4 text-[13px] font-medium text-soft">
            포인트 {points.length}개, 빈칸에 들어갈 말을 적어 보세요
          </p>
          <ol ref={formRef} className="mt-1 flex flex-col">
            {points.map((point, p) => {
              const level = hints[p];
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
                      const script = SCRIPT[scriptOf(part)];
                      const letters = [...shownAnswer(part)].filter((c) => c !== " ").length;
                      const slots = ok ? [] : slotsLeft(part, level, value);
                      return (
                        <span
                          key={i}
                          className={`field mx-1 inline-flex h-9 max-w-full items-center rounded-lg border align-middle transition-colors duration-150 motion-reduce:transition-none ${
                            ok ? "border-ok bg-ok-soft" : "border-line-strong bg-surface focus-within:border-accent focus-within:bg-white"
                          }`}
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
                              // 맞힌 칸은 고칠 수 없고 Tab으로도 들르지 않는다
                              readOnly={ok}
                              tabIndex={ok ? -1 : undefined}
                              data-blank={`${p}-${at}`}
                              onKeyDown={onKey(p)}
                              aria-keyshortcuts="ArrowDown"
                              data-solved={ok}
                              aria-label={`포인트 ${p + 1}의 빈칸${blanks.length > 1 ? ` ${at + 1}` : ""}, ${script.name} ${letters}글자${ok ? ", 맞았어요" : ""}`}
                              aria-describedby={level > 0 ? `hint-${p}` : undefined}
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
                  <div className="mt-0.5 flex min-h-9 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => moreHint(p)}
                      // disabled로 막으면 누른 버튼이 초점을 잃는다
                      aria-disabled={level === 2}
                      className="relative inline-flex h-8 shrink-0 items-center rounded-full border border-line-strong px-3 text-[13px] font-medium text-muted before:absolute before:inset-x-0 before:-inset-y-1.5 active:bg-surface aria-disabled:opacity-50"
                    >
                      {level === 0 ? "힌트" : level === 1 ? "첫 글자 보기" : "힌트를 다 봤어요"}
                    </button>
                    {/* 힌트는 칸 안에 흐리게 보인다. 낭독기에는 글로 읽어 준다 */}
                    {level > 0 && (
                      <span id={`hint-${p}`} className="sr-only" aria-live="polite">
                        힌트: {blanks.map((blank) => hintFor(blank, level)).join(", ")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="sr-only" aria-live="polite">
            {allSolved ? "빈칸을 모두 맞혔어요. 답으로 넘어가요." : ""}
          </p>
          <p className="mt-auto pt-6 text-center text-[13px] leading-relaxed text-soft">
            다 맞히면 저절로 답으로 넘어가요. 힌트를 보면 가물가물해요로 표시해요
          </p>
        </article>
      </div>
      {/* 주 버튼이 없다: 맞히면 저절로 넘어간다. 답을 보는 버튼은 포기하는 것이라 테마 색을 주지 않고 Enter도 걸지 않는다 */}
      <BottomActions enter={false}>
        <button
          type="button"
          onClick={grade}
          className="flex h-14 w-full items-center justify-center rounded-full border border-line-strong bg-white text-[17px] font-semibold text-ink-2 active:bg-surface"
        >
          모르겠어요, 답 보기
        </button>
        {index > 0 && <TextButton onClick={onBack}>앞 카드로 돌아가기</TextButton>}
        <KeyHint>맞히면 다음 칸으로 넘어가요. Tab이나 Enter로도 칸을 옮기고, ↓로 힌트를 봐요.</KeyHint>
      </BottomActions>
    </main>
  );
}
