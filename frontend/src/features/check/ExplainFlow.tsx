"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { FeedbackInline, type FeedbackTarget } from "@/components/ui/Feedback";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import { RecordUp } from "@/components/ui/Record";
import { MicButton, SpokenInput, useSpokenDraft } from "@/components/ui/SpokenInput";
import { api, ApiError, type AnswerKey, type ExplanationResult, type ReviewItem } from "@/lib/api";
import { nextReviewLine, serviceDate } from "@/lib/schedule";
import { digitOf, KEYBOARD_MEDIA, keyTarget, plainKey, useKeydown, useShortcuts } from "@/lib/shortcuts";
import { pointVerdicts, verdictHeadline } from "@/lib/verdict";
import { LessonPeek } from "./LessonPeek";

/** 모델이 채점하는 답의 길이. 백엔드 AnswerGrader.MAX_ANSWER_LENGTH와 같다 */
const MAX_ANSWER_LENGTH = 1000;

type Step = "answer" | "self" | "result";

/**
 * 핵심 질문에 말이나 글로 답하는 흐름 (ADR-027): 답하기 → 포인트별 결과.
 * 면접 대비 연습(features/interview)이 쓴다. 매일 복습은 빈칸 채우기(BlankReview)로 확인하고, 빈칸 문장이 없는 질문만 이 흐름으로 묻는다 (2026-12-07).
 * 글이나 말로 답하면 모델이 포인트마다 들어 있는지를 판정한다. 머릿속으로 답했으면 포인트를 스스로 체크한다.
 * 모델이 채점할 수 없을 때도 스스로 체크하기로 넘어간다. 포인트와 모범 답은 답을 낸 뒤에만 보인다 (답 먼저).
 * 모델이 빠졌다고 판정한 포인트는 결과 화면에서 "맞게 말했어요"라고 인정할 수 있고, 되돌릴 수 있다.
 * 포인트 문장이 여러 사실을 묶어 요구하면 맞게 말한 답도 떨어지기 때문이다. 인정한 포인트는 통과로 세고 서버가 일정을 바로잡는다.
 * 다음 질문으로 넘어갈 때는 key를 바꿔 새로 만든다.
 */
export function ExplainFlow({
  item,
  context,
  topBar,
  nextLabel,
  nextHint,
  practice = false,
  onAnswered,
  onNext,
}: {
  item: Pick<ReviewItem, "coreQuestionId" | "text" | "lessonKey" | "lessonTitle" | "anchor">;
  /** 면접 대비 연습인지. 연습으로 낸 답은 복습이 오늘 예정된 질문이어도 일정에 반영되지 않는다 */
  practice?: boolean;
  /** 질문 위에 작게 보이는 맥락. 예: "전략 패턴, 마지막 복습" */
  context: string;
  topBar: ReactNode;
  nextLabel: string;
  /** 결과 화면에서 버튼 아래에 붙이는 안내 */
  nextHint?: string;
  /** 답을 냈을 때 부른다. 결과 화면에서 판정을 바로잡아 결과가 바뀌면 바뀐 결과로 다시 부른다 */
  onAnswered: (result: ExplanationResult) => void;
  onNext: () => void;
}) {
  const [step, setStepState] = useState<Step>("answer");
  const [answerKey, setAnswerKey] = useState<AnswerKey | null>(null);
  const [checks, setChecks] = useState<boolean[]>([]);
  const [result, setResult] = useState<ExplanationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 모델이 채점하지 못해 스스로 체크하기로 넘어온 이유 */
  const [fallback, setFallback] = useState<string | null>(null);
  const [peeking, setPeeking] = useState(false);
  /** 판정을 바로잡는 요청을 보내고 있는 포인트의 자리 */
  const [overriding, setOverriding] = useState<number | null>(null);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const spoken = useSpokenDraft();
  const draft = spoken.draft.text;
  /**
   * 제출마다 한 번 만들고 다시 쓴다. 응답을 못 받아 다시 보내도 서버가 처음 결과를 돌려준다.
   * 글로 낸 답과 스스로 체크한 답은 서로 다른 제출이다
   */
  const ids = useRef<{ answer?: string; self?: string }>({});
  const shortcuts = useShortcuts();

  // 키보드를 쓰는 넓은 화면에서는 바로 적을 수 있게 답 칸에 커서를 둔다. 폰에서는 자판이 질문을 가리므로 두지 않는다
  useEffect(() => {
    if (window.matchMedia(KEYBOARD_MEDIA).matches) document.getElementById("explain-answer")?.focus();
  }, []);

  // 스스로 체크할 때 숫자 키로 포인트를 체크한다. 답 확인과 다음은 BottomActions가 Enter로 맡는다
  useKeydown((e) => {
    if (!shortcuts.on || step !== "self" || busy || !plainKey(e) || keyTarget(e.target) === "typing") return;
    const n = digitOf(e.code);
    if (n === null || n > checks.length) return;
    e.preventDefault();
    setChecks((cs) => cs.map((c, j) => (j === n - 1 ? !c : c)));
  });

  const setStep = (s: Step) => {
    setStepState(s);
    window.scrollTo(0, 0);
  };

  const finish = (answered: ExplanationResult) => {
    setResult(answered);
    onAnswered(answered);
    setStep("result");
  };

  const openSelfCheck = async (reason: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const key = await api.answerKey(item.coreQuestionId);
      setAnswerKey(key);
      setChecks(key.points.map(() => false));
      setFallback(reason);
      setStep("self");
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async () => {
    const answer = draft.trim();
    if (!answer) return;
    ids.current.answer ??= crypto.randomUUID();
    setBusy(true);
    setError(null);
    try {
      finish(await api.explain({ clientSubmissionId: ids.current.answer, coreQuestionId: item.coreQuestionId, answer, practice }));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 503 || e.status === 429)) {
        await openSelfCheck(
          e.status === 429
            ? "오늘 채점할 수 있는 횟수를 다 썼어요. 포인트를 직접 체크해 주세요."
            : "지금은 답을 채점할 수 없어요. 포인트를 직접 체크해 주세요.",
        );
        return;
      }
      setError(e instanceof Error ? e.message : "제출하지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const submitSelfCheck = async () => {
    ids.current.self ??= crypto.randomUUID();
    setBusy(true);
    setError(null);
    try {
      finish(
        await api.explain({ clientSubmissionId: ids.current.self, coreQuestionId: item.coreQuestionId, selfChecks: checks, practice }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "제출하지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  /** 빠졌다고 판정된 포인트를 맞게 말했다고 인정하거나, 그 인정을 되돌린다 */
  const overridePoint = async (pointIndex: number, accept: boolean) => {
    if (!result || overriding !== null) return;
    setOverriding(pointIndex);
    setOverrideError(null);
    try {
      const changed = accept
        ? await api.acceptPoint(result.id, pointIndex)
        : await api.withdrawPoint(result.id, pointIndex);
      setResult(changed);
      onAnswered(changed);
    } catch (e) {
      setOverrideError(e instanceof Error ? e.message : "바꾸지 못했어요");
    } finally {
      setOverriding(null);
    }
  };

  const peek = peeking && (
    <LessonPeek
      lessonKey={item.lessonKey}
      lessonTitle={item.lessonTitle}
      anchor={item.anchor}
      onClose={() => setPeeking(false)}
    />
  );

  /** 의견을 남기면 함께 보내는 그때의 상황. 결과가 나온 뒤에는 내 답과 포인트별 판정이 들어간다 */
  const verdicts = result ? pointVerdicts(result) : [];
  const feedback: FeedbackTarget = {
    surface: "EXPLAIN",
    coreQuestionId: item.coreQuestionId,
    about: item.text,
    context: {
      화면: practice ? `${context}, 면접 대비 연습` : context,
      ...(step === "result" && result
        ? {
            ...(result.method === "AI" ? { "내 답": draft.trim() } : {}),
            "채점 방식": result.method === "AI" ? "모델이 채점" : "스스로 체크",
            판정: verdictHeadline(result),
            "포인트별 판정": result.points
              .map((p, i) => {
                const said = verdicts[i] === "said" ? "말했어요" : verdicts[i] === "accepted" ? "빠졌어요 → 내가 맞게 말했다고 표시" : "빠졌어요";
                return `${i + 1}. [${said}] ${p.point}${p.comment ? ` (채점 코멘트: ${p.comment})` : ""}`;
              })
              .join("\n"),
            "모범 답": result.modelAnswer,
          }
        : { 판정: step === "self" ? "스스로 체크하는 중" : "답을 내기 전" }),
    },
  };
  /** 문제 내용의 맨 아래에 둔다. 누르면 그 자리에서 적는 칸이 펼쳐진다 */
  const opinion = <FeedbackInline target={feedback} label="이 문제에 의견 보내기" className="mx-6 mb-4" />;

  if (step === "result" && result) {
    return (
      <main className="app-frame">
        {topBar}
        <ExplainResultView
          question={item.text}
          result={result}
          answer={result.method === "AI" ? draft.trim() : ""}
          overriding={overriding}
          overrideError={overrideError}
          onOverride={overridePoint}
        />
        {opinion}
        {/* 레슨을 다시 읽는 동안에는 Enter로 넘어가지 않는다 */}
        <BottomActions enter={!peeking}>
          {result.passed ? (
            <PrimaryButton onClick={onNext}>{nextLabel}</PrimaryButton>
          ) : (
            <>
              <PrimaryButton onClick={() => setPeeking(true)}>이 부분 다시 읽기</PrimaryButton>
              <TextButton onClick={onNext} enter>
                {nextLabel}
              </TextButton>
            </>
          )}
          {nextHint && <p className="pt-1 text-center text-[13px] text-soft">{nextHint}</p>}
          <KeyHint>Enter로 넘어가요.</KeyHint>
        </BottomActions>
        {peek}
      </main>
    );
  }

  if (step === "self" && answerKey) {
    return (
      <main className="app-frame">
        {topBar}
        <div className="fade-up pb-4">
          <div className="px-6 pt-8 text-[13px] text-muted">{context}</div>
          <h1 className="mx-6 mt-2.5 text-[17px] leading-normal font-semibold tracking-[-0.4px]">{item.text}</h1>
          {fallback && (
            <p className="mx-6 mt-4 rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-sub" role="status">
              {fallback}
            </p>
          )}
          {fallback && draft.trim() && (
            <section className="mx-6 mt-5" aria-labelledby="my-answer-title">
              <h2 id="my-answer-title" className="text-[13px] font-medium text-soft">
                내 답
              </h2>
              <p className="mt-2 text-[15px] leading-[1.7] whitespace-pre-wrap text-ink-2">{draft.trim()}</p>
            </section>
          )}
          <section className="mx-6 mt-6" aria-labelledby="self-check-title">
            <h2 id="self-check-title" className="border-b border-line pb-2.5 text-[13px] font-medium text-soft">
              답에 들어 있던 것만 체크해요
            </h2>
            {answerKey.points.map((point, i) => (
              <button
                key={point}
                type="button"
                role="checkbox"
                aria-checked={checks[i]}
                onClick={() => setChecks((cs) => cs.map((c, j) => (j === i ? !c : c)))}
                className="flex w-full items-start gap-3 border-b border-line py-3.5 text-left text-[15px] leading-relaxed"
              >
                <span
                  className={`mt-1 flex size-[18px] shrink-0 items-center justify-center rounded-full border text-white ${
                    checks[i] ? "border-accent bg-accent" : "border-line-strong"
                  }`}
                  aria-hidden="true"
                >
                  {checks[i] && <CheckIcon size={11} strokeWidth={3.4} className="pop" />}
                </span>
                <span className="flex-1">{point}</span>
              </button>
            ))}
          </section>
          <section className="mx-6 mt-6" aria-labelledby="self-model-title">
            <h2 id="self-model-title" className="text-[13px] font-medium text-soft">
              모범 답
            </h2>
            <p className="mt-2 text-[15px] leading-[1.7] text-ink-2">{answerKey.modelAnswer}</p>
          </section>
        </div>
        {opinion}
        <BottomActions>
          {error && <p className="pb-2 text-center text-[13px] text-wrong-ink">{error}</p>}
          <PrimaryButton onClick={submitSelfCheck} disabled={busy}>
            {busy ? "기록하는 중" : "체크 마치기"}
          </PrimaryButton>
          <KeyHint letters off="Enter로 마쳐요.">
            숫자 키로 체크하고 Enter로 마쳐요.
          </KeyHint>
        </BottomActions>
      </main>
    );
  }

  const tooLong = draft.length > MAX_ANSWER_LENGTH;
  return (
    <main className="app-frame">
      {topBar}
      <div className="pb-4">
        <div className="px-6 pt-8 text-[13px] text-muted">{context}</div>
        <h1 className="mx-6 mt-2.5 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">{item.text}</h1>
        <div className="mx-6 mt-6">
          <SpokenInput
            id="explain-answer"
            spoken={spoken}
            placeholder="말하거나 적어 보세요"
            rows={7}
            disabled={busy}
          />
        </div>
        <p className="mx-6 mt-2.5 text-[13px] leading-relaxed text-soft">
          {tooLong
            ? `답이 길어요. 앞의 ${MAX_ANSWER_LENGTH.toLocaleString("ko-KR")}자까지만 확인해요.`
            : "레슨을 보지 않고 아는 만큼 답해 보세요. 문장이 매끄럽지 않아도 돼요."}
        </p>
      </div>
      {opinion}
      <BottomActions>
        {error && <p className="pb-2 text-center text-[13px] text-wrong-ink">{error}</p>}
        <MicButton spoken={spoken} disabled={busy} />
        <PrimaryButton onClick={submitAnswer} disabled={!draft.trim() || busy} className={spoken.speech.supported ? "mt-2" : ""}>
          {busy ? "답을 확인하는 중" : "답 확인하기"}
        </PrimaryButton>
        <TextButton onClick={() => openSelfCheck(null)} disabled={busy}>
          머릿속으로 답했어요
        </TextButton>
        <KeyHint>Ctrl+Enter로 답을 확인해요. 맥에서는 ⌘+Enter예요.</KeyHint>
      </BottomActions>
    </main>
  );
}

/**
 * 포인트별 결과. 내 답을 위에 두고 바로 아래에 포인트마다의 판정을 한 상자로 묶어, 무엇을 말했고 무엇이 빠졌는지를
 * 내 답과 나란히 보게 한다. 모범 답은 라벤더 바탕으로 따로 둔다.
 * 포인트를 모두 보여 주고, 들어 있는 것과 빠진 것을 가른다.
 * 맞힌 포인트에도 어떤 말이 인정됐는지 한 줄을 달아서 채점을 믿을 수 있게 한다.
 * 모델이 빠졌다고 판정한 포인트에는 "맞게 말했어요" 버튼을 둔다. 누르면 말한 포인트로 바뀌고, 같은 자리의 버튼으로 되돌린다.
 * 스스로 체크한 답에는 바로잡을 판정이 없어서 버튼이 없다.
 * 다음 일정은 언제 다시 묻는지만 말하고 단계 숫자는 보여 주지 않는다.
 */
function ExplainResultView({
  question,
  result,
  answer,
  overriding,
  overrideError,
  onOverride,
}: {
  question: string;
  result: ExplanationResult;
  /** 글이나 말로 낸 답. 스스로 체크했으면 빈 글 */
  answer: string;
  overriding: number | null;
  overrideError: string | null;
  onOverride: (pointIndex: number, accept: boolean) => void;
}) {
  const verdicts = pointVerdicts(result);
  return (
    <div className="fade-up pb-4">
      <div className="px-6 pt-8 text-[13px] text-muted">{question}</div>
      <h1 className="mx-6 mt-2.5 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]" aria-live="polite">
        {verdictHeadline(result)}
      </h1>
      <p className="mx-6 mt-2 text-[15px] leading-relaxed text-muted">{nextReviewLine(result.review, serviceDate())}</p>

      {result.record && (
        <div className="mx-6 mt-6">
          <RecordUp before={result.record.before} after={result.record.after} />
        </div>
      )}

      {answer && (
        <section className="mx-6 mt-6 rounded-2xl bg-surface px-4 py-3.5" aria-labelledby="result-answer-title">
          <h2 id="result-answer-title" className="text-[13px] font-medium text-soft">
            내 답
          </h2>
          <p className="mt-1.5 text-[15px] leading-[1.7] whitespace-pre-wrap text-ink-2">{answer}</p>
        </section>
      )}

      <ul className={`mx-6 rounded-2xl border border-line ${answer ? "mt-3" : "mt-6"}`} aria-label="포인트별 결과">
        {result.points.map((p, i) => {
          const verdict = verdicts[i];
          const said = verdict !== "missing";
          return (
            <li key={p.point} className={`px-4 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}>
              <span
                key={verdict}
                className={`pop inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold ${
                  said ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
                }`}
              >
                {said ? (
                  <CheckIcon size={12} strokeWidth={3} aria-hidden="true" />
                ) : (
                  <CloseIcon size={11} strokeWidth={3} aria-hidden="true" />
                )}
                {said ? "말했어요" : "빠졌어요"}
              </span>
              <p className="mt-2 text-[15px] leading-relaxed font-semibold text-ink">{p.point}</p>
              {verdict === "accepted" ? (
                <p className="mt-1 text-[13px] leading-relaxed text-muted">채점과 달리 내가 맞게 말했다고 표시했어요.</p>
              ) : (
                p.comment && <p className="mt-1 text-[13px] leading-relaxed text-muted">{p.comment}</p>
              )}
              {result.method === "AI" && verdict !== "said" && (
                <button
                  type="button"
                  onClick={() => onOverride(i, verdict === "missing")}
                  // disabled로 막으면 요청하는 동안 초점을 잃는다. 누른 버튼에 초점이 남아야 바로 되돌릴 수 있다
                  aria-disabled={overriding !== null}
                  className={`relative mt-2.5 inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-[background-color,opacity] duration-150 before:absolute before:inset-x-0 before:-inset-y-1 active:bg-accent-soft aria-disabled:opacity-60 ${
                    verdict === "missing" ? "border-accent-line text-accent-ink" : "border-line-strong text-muted"
                  }`}
                >
                  {verdict === "missing" ? "맞게 말했어요" : "되돌리기"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {overrideError && (
        <p className="mx-6 mt-2 text-[13px] leading-relaxed text-wrong-ink" role="alert">
          {overrideError}
        </p>
      )}

      <section className="mx-6 mt-3 rounded-2xl bg-accent-soft px-4 py-3.5" aria-labelledby="result-model-title">
        <h2 id="result-model-title" className="text-[13px] font-medium text-accent-ink">
          모범 답
        </h2>
        <p className="mt-1.5 text-[15px] leading-[1.7] text-ink-2">{result.modelAnswer}</p>
      </section>
    </div>
  );
}
