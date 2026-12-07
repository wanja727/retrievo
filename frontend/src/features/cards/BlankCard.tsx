"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { KeyHint } from "@/components/ui/KeyHint";
import type { QuestionCard } from "@/lib/api";
import { markOf, rightCount, type BlankPoint } from "@/lib/blanks";
import type { Mark } from "@/lib/cards";
import { LessonPeek } from "../check/LessonPeek";
import { BlankLines, useBlankForm } from "./BlankForm";
import { Inline, TopBar } from "./parts";

/**
 * 빈칸 채우기 카드 (docs/roadmap.md "빈칸 채우기 카드").
 * 질문 아래에 빈칸 문장의 뼈대를 보이고 핵심 낱말만 빈칸으로 둔다. 칸과 판정은 BlankForm이 맡고, 매일 복습도 같은 칸을 쓴다.
 *
 * - 모든 칸이 맞으면 맞았다는 표시를 잠깐 보인 뒤 저절로 답(뒷면)으로 넘어간다. 모르면 "모르겠어요, 답 보기"로 넘어간다
 * - 표시는 결과로 매긴다: 모든 빈칸을 힌트 없이 맞히면 "기억났어요", 아니면 "가물가물해요".
 *   받아 줄 답을 다 적어 두지 못했을 수 있어서, 틀렸다고 나온 답이 맞다고 보면 "기억났어요"로 바꿀 수 있다
 * - 표시는 저장하지 않는다. 일정에 반영되는 것은 매일 복습의 빈칸 채우기다
 *
 * 키보드: 칸 안의 키는 BlankForm에 있다. 답을 본 뒤의 Enter는 다음 카드다
 */

/** 답으로 넘어온 직후에 Enter를 받지 않는 동안. 칸에서 누르던 Enter가 답을 건너뛰지 않게 한다 */
const ENTER_GUARD_MS = 700;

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
  /** 틀렸다고 나온 답을 맞다고 보고 "기억났어요"로 바꿨는지 */
  const [overridden, setOverridden] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [enterReady, setEnterReady] = useState(false);
  // 앞 카드로 돌아왔을 때(flipped)는 칸이 보이지 않아서 커서를 두지 않는다
  const { form, graded, grade } = useBlankForm(points, { focus: !flipped, onGraded });

  useEffect(() => {
    if (!graded) return;
    const timer = window.setTimeout(() => setEnterReady(true), ENTER_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [graded]);

  if (flipped && !graded) return revisit;

  const topBar = (
    <TopBar title={`${again ? "다시 보기 " : ""}${index + 1} / ${total}`} current={index + (graded ? 1 : 0)} total={total} />
  );
  const header = (
    <>
      <div className="text-[13px] text-muted">
        {card.unit}, {card.lessonTitle}
      </div>
      <h1 className="mt-2 text-[19px] leading-[1.45] font-semibold tracking-[-0.4px]">{card.text}</h1>
    </>
  );

  if (graded) {
    const { results, inputs } = graded;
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

              <div className="mt-4">
                <BlankLines points={points} graded={graded} />
              </div>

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

  return (
    <main className="app-frame">
      {topBar}
      <div className="flex flex-1 flex-col px-4 pt-6 pb-4">
        <article className="card fade-up flex flex-1 flex-col px-5 py-6">
          {header}
          <p className="mt-4 border-t border-line pt-4 text-[13px] font-medium text-soft">
            포인트 {points.length}개, 빈칸에 들어갈 말을 적어 보세요
          </p>
          {form}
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
