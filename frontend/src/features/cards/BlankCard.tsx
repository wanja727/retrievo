"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import type { QuestionCard } from "@/lib/api";
import {
  blanksOf,
  blankWidth,
  gradePoint,
  hintFor,
  markOf,
  rightCount,
  shownAnswer,
  type BlankPoint,
  type HintLevel,
  type PointResult,
} from "@/lib/blanks";
import type { Mark } from "@/lib/cards";
import { KEYBOARD_MEDIA } from "@/lib/shortcuts";
import { LessonPeek } from "../check/LessonPeek";
import { Inline, TopBar } from "./parts";

/**
 * 빈칸 채우기 카드 (시범으로 JPA 과정, docs/roadmap.md "빈칸 채우기 카드").
 * 질문 아래에 포인트 문장의 뼈대를 보이고 핵심 낱말만 빈칸으로 둔다. 칸의 너비가 글자 수를 알려 준다.
 * 낱말을 적고 확인하면 정해 둔 답과 같은지만 본다 (lib/blanks.ts). 모델을 부르지 않는다.
 *
 * - 힌트는 포인트마다 있다. 한 번 누르면 초성, 한 번 더 누르면 첫 글자까지 보인다. 힌트를 본 포인트는 가물가물한 것으로 친다
 * - 확인한 뒤에는 뒤집는 카드의 뒷면처럼 포인트 전체와 모범 답을 보인다
 * - 표시는 결과로 매긴다: 모든 빈칸을 힌트 없이 맞히면 "기억났어요", 아니면 "가물가물해요".
 *   받아 줄 답을 다 적어 두지 못했을 수 있어서, 틀렸다고 나온 답이 맞다고 보면 "기억났어요"로 바꿀 수 있다
 *
 * 키보드: Tab으로 칸을 옮긴다. Enter는 다음 칸으로 가고 마지막 칸에서는 확인한다. 폰에서는 자판의 이동 키가 같은 일을 해서
 * 자판을 내리지 않고 끝까지 적을 수 있다. 확인한 뒤의 Enter는 다음 카드다
 */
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
  const formRef = useRef<HTMLOListElement>(null);

  // 키보드를 쓰는 넓은 화면에서는 바로 적을 수 있게 첫 칸에 커서를 둔다. 폰에서는 자판이 질문을 가리므로 두지 않는다
  useEffect(() => {
    if (!flipped && window.matchMedia(KEYBOARD_MEDIA).matches) {
      formRef.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    }
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (flipped && !results) return revisit;

  const grade = () => {
    setResults(points.map((p, i) => gradePoint(p, inputs[i], hints[i])));
    onGraded();
  };

  const type = (p: number, b: number, value: string) =>
    setInputs((all) => all.map((row, i) => (i === p ? row.map((v, j) => (j === b ? value : v)) : row)));

  /** Enter: 다음 칸으로, 마지막 칸이면 확인한다. 한글을 조합하는 중의 Enter는 글자를 정하는 것이라 넘기지 않는다 */
  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const all = [...(formRef.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    const next = all[all.indexOf(e.currentTarget) + 1];
    if (next) next.focus();
    else grade();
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
        <BottomActions>
          <PrimaryButton onClick={() => onMark(final)}>{index + 1 < total ? "다음 카드" : "마치기"}</PrimaryButton>
          {/* 힌트를 봤으면 바꿀 수 없다: 혼자서는 꺼내지 못한 것이다 */}
          {right < blanks && !hinted && (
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
                      const letters = [...shownAnswer(part)].filter((c) => c !== " ").length;
                      return (
                        <input
                          key={i}
                          type="text"
                          value={inputs[p][at]}
                          onChange={(e) => type(p, at, e.target.value)}
                          onKeyDown={onEnter}
                          aria-label={`포인트 ${p + 1}의 빈칸${blanks.length > 1 ? ` ${at + 1}` : ""}, ${letters}글자`}
                          enterKeyHint={p === lastPoint && at === blanks.length - 1 ? "done" : "next"}
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="mx-1 inline-block h-9 max-w-full rounded-lg border border-line-strong bg-surface px-1.5 text-center align-middle text-[16px] font-semibold text-accent-ink focus:border-accent focus:bg-white"
                          style={{ width: `calc(${blankWidth(part)}em + 18px)` }}
                        />
                      );
                    })}
                  </p>
                  <div className="mt-0.5 flex min-h-9 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setHints((all) => all.map((h, i) => (i === p ? (Math.min(h + 1, 2) as HintLevel) : h)))}
                      // disabled로 막으면 누른 버튼이 초점을 잃는다
                      aria-disabled={level === 2}
                      className="relative inline-flex h-8 shrink-0 items-center rounded-full border border-line-strong px-3 text-[13px] font-medium text-muted before:absolute before:inset-x-0 before:-inset-y-1.5 active:bg-surface aria-disabled:opacity-50"
                    >
                      {level === 0 ? "힌트" : level === 1 ? "첫 글자 보기" : "힌트를 다 봤어요"}
                    </button>
                    {level > 0 && (
                      <span className="text-[15px] font-medium tracking-[1px] text-sub" aria-live="polite">
                        <span className="sr-only">힌트: </span>
                        {blanks.map((blank) => hintFor(blank, level)).join(",  ")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-auto pt-6 text-center text-[13px] leading-relaxed text-soft">
            모르는 칸은 비워 둬도 돼요. 힌트를 보면 가물가물해요로 표시해요
          </p>
        </article>
      </div>
      <BottomActions>
        <PrimaryButton onClick={grade}>답 확인하기</PrimaryButton>
        {index > 0 && <TextButton onClick={onBack}>앞 카드로 돌아가기</TextButton>}
        <KeyHint>Tab으로 칸을 옮기고, 마지막 칸에서 Enter로 확인해요.</KeyHint>
      </BottomActions>
    </main>
  );
}
