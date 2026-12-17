"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { FeedbackInline, type FeedbackTarget } from "@/components/ui/Feedback";
import { KeyHint } from "@/components/ui/KeyHint";
import { RecordUp } from "@/components/ui/Record";
import { api, type ExplanationResult, type ReviewItem } from "@/lib/api";
import { rightCount, type BlankPoint, type HintLevel } from "@/lib/blanks";
import { nextReviewLine, serviceDate } from "@/lib/schedule";
import { BlankLines, useBlankForm, type BlankGraded } from "../cards/BlankForm";
import { Inline } from "../cards/parts";
import { LessonPeek } from "./LessonPeek";

/** 결과로 넘어온 직후에 Enter를 받지 않는 동안. 칸에서 누르던 Enter가 결과를 건너뛰지 않게 한다 */
const ENTER_GUARD_MS = 700;

/**
 * 매일 복습에서 핵심 질문을 빈칸 채우기로 확인한다 (docs/roadmap.md "빈칸 채우기 카드", 2026-12-07).
 * 질문 아래의 빈칸 문장에 낱말을 적는다. 칸과 적는 동안의 판정은 BlankForm이다.
 * 다 맞히면 적은 말을 서버에 보내고, 서버가 다시 판정해 복습 일정에 반영한다. 모르면 힌트를 끝까지 봐서 정답을 보고 적는다.
 *
 * - 모든 줄을 맞혀야 통과다. 첫 힌트(초성)까지는 보고 맞혀도 통과이고, 더 본 줄은 맞혔어도 놓친 것이다: 혼자서는 꺼내지 못했다.
 *   마지막 복습(졸업 확인)은 힌트 없이 맞혀야 한다. 봐도 되는 단계는 free로 받는다 (lib/blanks.ts의 freeHints, 2026-12-14)
 * - 틀렸다고 나온 줄은 "같은 뜻으로 적었어요"로 인정할 수 있다. 받아 줄 말을 다 적어 둘 수 없어서다.
 *   힌트를 봤거나 비워 둔 칸이 있는 줄에는 그 버튼이 없다. 인정하면 서버가 일정을 바로잡고, 같은 자리의 버튼으로 되돌린다
 * - 보내지 못했으면 결과를 그대로 두고 다시 보낼 수 있다. 같은 제출 번호라 두 번 반영되지 않는다
 *
 * 다음 질문으로 넘어갈 때는 key를 바꿔 새로 만든다.
 */
export function BlankReview({
  item,
  points,
  free,
  context,
  topBar,
  nextLabel,
  nextHint,
  onAnswered,
  onNext,
}: {
  item: Pick<ReviewItem, "coreQuestionId" | "text" | "lessonKey" | "lessonTitle" | "anchor">;
  points: BlankPoint[];
  /** 보고도 통과로 치는 힌트 단계. 서버가 같은 기준으로 다시 판정한다 */
  free: HintLevel;
  /** 질문 위에 작게 보이는 맥락. 예: "영속성 컨텍스트, 빈칸 채우기" */
  context: string;
  topBar: ReactNode;
  nextLabel: string;
  /** 결과 화면에서 버튼 아래에 붙이는 안내 */
  nextHint?: string;
  /** 답이 기록됐을 때 부른다. 결과 화면에서 줄을 인정해 결과가 바뀌면 바뀐 결과로 다시 부른다 */
  onAnswered: (result: ExplanationResult) => void;
  onNext: () => void;
}) {
  const [result, setResult] = useState<ExplanationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [peeking, setPeeking] = useState(false);
  /** 인정하거나 되돌리는 요청을 보내고 있는 줄 */
  const [overriding, setOverriding] = useState<number | null>(null);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [enterReady, setEnterReady] = useState(false);
  /** 한 번 만들고 다시 쓴다. 응답을 못 받아 다시 보내도 서버가 처음 결과를 돌려준다 */
  const submissionId = useRef<string | undefined>(undefined);

  const send = async (graded: BlankGraded) => {
    submissionId.current ??= crypto.randomUUID();
    setSending(true);
    setError(null);
    try {
      const answered = await api.explain({
        clientSubmissionId: submissionId.current,
        coreQuestionId: item.coreQuestionId,
        blankInputs: graded.inputs,
        blankHints: graded.hints,
      });
      setResult(answered);
      onAnswered(answered);
    } catch (e) {
      setError(e instanceof Error ? e.message : "기록하지 못했어요");
    } finally {
      setSending(false);
    }
  };

  const { form, graded, bar } = useBlankForm(points, {
    focus: true,
    free,
    onGraded: (done) => {
      window.scrollTo(0, 0);
      void send(done);
    },
  });

  useEffect(() => {
    if (!graded) return;
    const timer = window.setTimeout(() => setEnterReady(true), ENTER_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [graded]);

  const overrideLine = async (line: number, accept: boolean) => {
    if (!result || overriding !== null) return;
    setOverriding(line);
    setOverrideError(null);
    try {
      const changed = accept ? await api.acceptPoint(result.id, line) : await api.withdrawPoint(result.id, line);
      setResult(changed);
      onAnswered(changed);
    } catch (e) {
      setOverrideError(e instanceof Error ? e.message : "바꾸지 못했어요");
    } finally {
      setOverriding(null);
    }
  };

  const peek = peeking && (
    <LessonPeek lessonKey={item.lessonKey} lessonTitle={item.lessonTitle} anchor={item.anchor} onClose={() => setPeeking(false)} />
  );

  /** 의견을 남기면 함께 보내는 그때의 상황. 답을 낸 뒤에는 적은 말과 판정이 들어간다 */
  const feedback = (judged?: string): FeedbackTarget => ({
    surface: "BLANKS",
    coreQuestionId: item.coreQuestionId,
    about: item.text,
    context: {
      화면: context,
      ...(graded && judged
        ? {
            "적은 답": graded.inputs.map((line, i) => `${i + 1}번 줄: ${line.join(", ") || "(비움)"}`).join("\n"),
            "본 힌트": graded.hints.map((h, i) => `${i + 1}번 줄 ${h}단계`).join(", "),
            판정: judged,
            ...((result?.accepted ?? []).length > 0
              ? { "같은 뜻으로 인정한 줄": (result?.accepted ?? []).map((line) => `${line + 1}번`).join(", ") }
              : {}),
          }
        : { 판정: "답을 내기 전" }),
    },
  });

  if (graded) {
    const { right, total } = rightCount(graded.results);
    const accepted = result?.accepted ?? [];
    const hinted = graded.results.some((r) => r.hinted);
    const headline = result?.passed
      ? accepted.length > 0
        ? "같은 뜻으로 적은 것까지 모두 맞혔어요"
        : "빈칸을 모두 맞혔어요"
      : right === total
        ? "힌트를 보고 맞혔어요"
        : `빈칸 ${total}개 가운데 ${right}개를 맞혔어요`;
    return (
      <main className="app-frame">
        {topBar}
        <div className="fade-up pb-4">
          <div className="px-6 pt-8 text-[13px] text-muted">{item.text}</div>
          <h1 className="mx-6 mt-2.5 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]" aria-live="polite">
            {headline}
          </h1>
          <p className="mx-6 mt-2 text-[15px] leading-relaxed text-muted">
            {result
              ? `${!result.passed && right === total && hinted ? (free === 0 ? "마지막 복습은 힌트 없이 맞혀야 통과예요. " : "첫 힌트보다 더 본 줄은 놓친 것으로 쳐요. ") : ""}${nextReviewLine(result.review, serviceDate())}`
              : sending
                ? "기록하는 중이에요."
                : "아직 기록하지 못했어요."}
          </p>

          {result?.record && (
            <div className="mx-6 mt-6">
              <RecordUp before={result.record.before} after={result.record.after} />
            </div>
          )}

          <div className="mx-6 mt-6 rounded-2xl border border-line px-4 py-4">
            <BlankLines
              points={points}
              graded={graded}
              accepted={accepted}
              extra={(line) => {
                const took = accepted.includes(line);
                const lineResult = graded.results[line];
                // 힌트를 봤거나 비워 둔 칸이 있으면 같은 뜻으로 적은 것이 아니다
                const can = graded.hints[line] === 0 && !lineResult.right.every(Boolean) && graded.inputs[line].every((v) => v.trim() !== "");
                if (!result || !can) return null;
                return (
                  <>
                    {took && <p className="mt-1 text-[13px] leading-relaxed text-muted">같은 뜻으로 적었다고 표시했어요.</p>}
                    <button
                      type="button"
                      onClick={() => overrideLine(line, !took)}
                      // disabled로 막으면 요청하는 동안 초점을 잃는다. 누른 버튼에 초점이 남아야 바로 되돌릴 수 있다
                      aria-disabled={overriding !== null}
                      className={`relative mt-2.5 inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-[background-color,opacity] duration-150 before:absolute before:inset-x-0 before:-inset-y-1 active:bg-accent-soft aria-disabled:opacity-60 ${
                        took ? "border-line-strong text-muted" : "border-accent-line text-accent-ink"
                      }`}
                    >
                      {took ? "되돌리기" : "같은 뜻으로 적었어요"}
                    </button>
                  </>
                );
              }}
            />
          </div>
          {overrideError && (
            <p className="mx-6 mt-2 text-[13px] leading-relaxed text-wrong-ink" role="alert">
              {overrideError}
            </p>
          )}

          {result && (
            <section className="mx-6 mt-3 rounded-2xl bg-accent-soft px-4 py-3.5" aria-labelledby="blank-review-model-title">
              <h2 id="blank-review-model-title" className="text-[13px] font-medium text-accent-ink">
                모범 답
              </h2>
              <p className="mt-1.5 text-[15px] leading-[1.7] text-ink-2">
                <Inline text={result.modelAnswer} />
              </p>
            </section>
          )}
        </div>
        <FeedbackInline target={feedback(headline)} label="이 문제에 의견 보내기" className="mx-6 mb-4" />
        {/* 레슨을 다시 읽는 동안에는 Enter로 넘어가지 않는다 */}
        <BottomActions enter={enterReady && result !== null && !peeking}>
          {error && (
            <p className="pb-2 text-center text-[13px] text-wrong-ink" role="alert">
              {error}
            </p>
          )}
          {!result ? (
            <PrimaryButton onClick={() => send(graded)} disabled={sending}>
              {sending ? "기록하는 중" : "다시 보내기"}
            </PrimaryButton>
          ) : result.passed ? (
            <PrimaryButton onClick={onNext}>{nextLabel}</PrimaryButton>
          ) : (
            <>
              <PrimaryButton onClick={() => setPeeking(true)}>이 부분 다시 읽기</PrimaryButton>
              <TextButton onClick={onNext} enter>
                {nextLabel}
              </TextButton>
            </>
          )}
          {result && nextHint && <p className="pt-1 text-center text-[13px] text-soft">{nextHint}</p>}
          {result && <KeyHint>Enter로 넘어가요.</KeyHint>}
        </BottomActions>
        {peek}
      </main>
    );
  }

  return (
    <main className="app-frame">
      {topBar}
      <div className="fade-up px-6 pt-8 pb-4">
        <div className="text-[13px] text-muted">{context}</div>
        <h1 className="mt-2.5 text-[19px] leading-[1.45] font-semibold tracking-[-0.4px]">{item.text}</h1>
        <div className="mt-5 border-t border-line pt-1">{form}</div>
      </div>
      <FeedbackInline target={feedback()} label="이 문제에 의견 보내기" className="mx-6 mb-4" />
      {/* 주 버튼이 없다: 맞히면 저절로 넘어간다. 아래에는 힌트 버튼 하나만 있다 */}
      {bar(<KeyHint>Tab이나 Enter로 칸을 옮기고, ↑, ↓나 ; 키로 힌트를 봐요.</KeyHint>)}
    </main>
  );
}
