"use client";

import { useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton } from "@/components/ui/buttons";
import { FeedbackInline, type FeedbackTarget } from "@/components/ui/Feedback";
import { KeyHint } from "@/components/ui/KeyHint";
import { api, type QuestionView, type SubmissionMode, type SubmissionResult } from "@/lib/api";
import { choiceOrder, describeAnswer } from "@/lib/grading";
import { useSolveApi } from "@/lib/solveApi";
import { choiceIndex, choiceKeys, digitOf, keyTarget, oxOf, plainKey, toggleLine, useKeydown, useShortcuts } from "@/lib/shortcuts";
import { ChooseStep } from "./ChooseStep";
import { ResultStep } from "./ResultStep";

/** review: 답을 낸 뒤에 문제를 다시 보는 화면. 보기는 누를 수 없고 정답과 내 답이 표시된다 */
type Step = "choose" | "result" | "review";

/**
 * 문제 하나를 푸는 흐름: 보기 → 해설.
 * 보기를 열기 전에 답을 먼저 적게 하던 단계는 뺐다. 잘 만든 객관식만으로도 인출 효과가 거의 같고
 * (Smith & Karpicke 2014, Little 외 2012), 직접 써 보니 불편이 컸다 (ADR-022).
 * 정답과 해설은 제출한 뒤에만 받는다 (답 먼저). 레슨과 복습이 같이 쓴다.
 * 해설 화면에는 문제의 글과 보기가 없다. 해설을 읽다가 문제를 다시 보고 싶을 때는 "문제 다시 보기"로 오간다 (2026-12-17).
 * 다음 문제로 넘어갈 때는 key를 바꿔 새로 만든다 (상태를 문제마다 새로 시작).
 */
export function QuestionFlow({
  question,
  context,
  coreQuestion,
  mode,
  guest = false,
  topBar,
  nextLabel,
  nextHint,
  resultExtra,
  onAnswered,
  onNext,
}: {
  question: QuestionView;
  context: string;
  /** 문제 위에 함께 보일 핵심 질문. 복습의 적용 문제가 준다 */
  coreQuestion?: string;
  mode: SubmissionMode;
  /** 로그인 없이 둘러보는 중. 채점만 하고 기록하지 않는다 */
  guest?: boolean;
  topBar: ReactNode;
  nextLabel: string;
  /** 해설 화면에서 다음 버튼 아래에 붙이는 안내 (예: 틀린 문제는 뒤에서 다시 나온다) */
  nextHint?: string;
  /** 해설 화면에서 다음 버튼 아래에 두는 보조 동작 (예: 틀렸을 때 레슨의 그 부분 다시 읽기) */
  resultExtra?: ReactNode;
  onAnswered: (result: SubmissionResult) => void;
  onNext: () => void;
}) {
  const [step, setStepState] = useState<Step>("choose");
  /**
   * 처음 제출할 때 만들고 이 문제 동안 다시 쓴다.
   * 응답을 못 받아 다시 보내도 서버가 처음 결과를 돌려준다 (재시도·두 번 누르기)
   */
  const [clientSubmissionId, setClientSubmissionId] = useState<string | null>(null);
  /** 보기 순서는 문제를 열 때 한 번 섞고, 고르는 동안에는 그대로 둔다 */
  const [order] = useState(() => choiceOrder(question.choices ?? []));
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const shortcuts = useShortcuts();
  const solve = useSolveApi();

  const setStep = (s: Step) => {
    setStepState(s);
    window.scrollTo(0, 0);
  };

  // 글자 키로 보기를 고른다. 제출과 다음은 BottomActions가 Enter로 맡는다
  const lineCount = question.type === "LINE_PICK" && question.code ? question.code.split("\n").length : 0;
  useKeydown((e) => {
    if (!shortcuts.on || step !== "choose" || submitting || !plainKey(e) || keyTarget(e.target) === "typing") return;
    let picked: string | null | undefined;
    if (question.type === "OX") {
      picked = oxOf(e.code) ?? undefined;
    } else if (lineCount > 0) {
      const line = digitOf(e.code);
      if (line !== null && line <= lineCount) picked = toggleLine(selected, line);
    } else {
      const index = choiceIndex(e.code, order.length);
      if (index !== null) picked = String(order[index] + 1);
    }
    if (picked === undefined) return;
    e.preventDefault();
    setSelected(picked);
  });

  const submit = async () => {
    if (!selected) return;
    const id = clientSubmissionId ?? crypto.randomUUID();
    setClientSubmissionId(id);
    setSubmitting(true);
    setSubmitError(null);
    try {
      const answered = guest
        ? await api.tryAnswer({ questionVersionId: question.questionVersionId, selected })
        : await solve.submit({
            clientSubmissionId: id,
            questionVersionId: question.questionVersionId,
            selected,
            mode,
          });
      setResult(answered);
      onAnswered(answered);
      setStep("result");
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "제출하지 못했어요");
    } finally {
      setSubmitting(false);
    }
  };

  // 로그인 없이 둘러보는 사람은 의견을 남기지 않는다 (로그인한 사람만 받는다)
  const feedback: FeedbackTarget | null = guest
    ? null
    : {
        surface: "PROBLEM",
        questionVersionId: question.questionVersionId,
        about: question.body,
        context: {
          화면: context,
          ...(result
            ? {
                "고른 답": describeAnswer(question.type, result.selected, question.choices),
                정답: describeAnswer(question.type, result.answer, question.choices),
                판정: result.correct ? "맞았어요" : "틀렸어요",
              }
            : { 판정: "답을 내기 전" }),
        },
      };
  /** 문제 내용의 맨 아래에 둔다. 화면이 바뀌어도 같은 자리라서 적던 글이 남는다 */
  const opinion = feedback && <FeedbackInline target={feedback} label="이 문제에 의견 보내기" className="mx-6 mb-4" />;

  if (step === "choose" || !result) {
    return (
      <main className="app-frame">
        {topBar}
        <ChooseStep
          question={question}
          context={context}
          coreQuestion={coreQuestion}
          order={order}
          selected={selected}
          onSelect={setSelected}
        />
        {opinion}
        <BottomActions>
          {submitError && <p className="pb-2 text-center text-[13px] text-wrong">{submitError}</p>}
          <PrimaryButton onClick={submit} disabled={!selected || submitting}>
            {submitting ? "채점하는 중" : "제출"}
          </PrimaryButton>
          {!selected && <p className="kbd-alt pt-2 text-center text-[13px] text-soft">답을 고르면 제출할 수 있어요</p>}
          <KeyHint letters off="Enter로 제출해요.">
            {question.type === "OX"
              ? "O, X 키로 고르고 Enter로 제출해요."
              : lineCount > 0
                ? "숫자 키로 줄을 고르고 Enter로 제출해요."
                : `${choiceKeys(order.length)} 키로 고르고 Enter로 제출해요.`}
          </KeyHint>
        </BottomActions>
      </main>
    );
  }

  if (step === "review") {
    return (
      <main className="app-frame">
        {topBar}
        <ChooseStep
          question={question}
          context={context}
          coreQuestion={coreQuestion}
          order={order}
          selected={result.selected}
          onSelect={() => {}}
          reviewed={{ answer: result.answer, correct: result.correct }}
        />
        {opinion}
        <BottomActions>
          <PrimaryButton onClick={() => setStep("result")}>해설로 돌아가기</PrimaryButton>
          <KeyHint>Enter로 해설로 돌아가요.</KeyHint>
        </BottomActions>
      </main>
    );
  }

  return (
    <main className="app-frame">
      {topBar}
      <ResultStep question={question} result={result} onReview={() => setStep("review")} />
      {opinion}
      <BottomActions>
        <PrimaryButton
          onClick={() => {
            window.scrollTo(0, 0);
            onNext();
          }}
        >
          {nextLabel}
        </PrimaryButton>
        {resultExtra}
        {nextHint && <p className="pt-2 text-center text-[13px] text-soft">{nextHint}</p>}
        <KeyHint>Enter로 넘어가요.</KeyHint>
      </BottomActions>
    </main>
  );
}
