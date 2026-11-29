"use client";

import { useCallback, useState } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { LoadError } from "@/components/ui/LoadError";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { SessionTopBar } from "@/components/ui/SessionTopBar";
import { api, type ReviewItem } from "@/lib/api";
import { LONG_TERM } from "@/lib/stages";
import { useRemote } from "@/lib/useRemote";
import { QuestionFlow } from "../solve/QuestionFlow";
import { DoneView, type RecordGain } from "./DoneView";
import { ExplainFlow } from "./ExplainFlow";
import { GraduateView } from "./GraduateView";
import { LessonPeek } from "./LessonPeek";

const fetchToday = () => api.todayReviews();

/** 질문 하나를 복습한 결과. record는 이 답으로 레슨의 기억 기록이 늘었을 때의 전과 후 */
interface Outcome {
  passed: boolean;
  record: { before: number; after: number } | null;
}

/**
 * 오늘의 복습 (ADR-027). 복습할 때가 된 핵심 질문을 하나씩 묻는다.
 * 질문마다 전에 푼 것과 다른 문제를 풀거나, 질문에 직접 답한다. 어느 쪽인지는 서버가 정한다.
 * 두 번 연속 놓친 질문은 묻기 전에 레슨의 그 구간을 다시 읽게 한다.
 * 놓친 질문은 오늘 복습을 다 마친 뒤 한 번 더 묻는다. 그것은 연습으로만 남고 일정은 바뀌지 않는다.
 * 레슨의 모든 질문이 마지막 복습까지 통과하면 졸업 화면을 보여 준다.
 */
export function ReviewSession() {
  const [load, retry] = useRemote(fetchToday);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [gains, setGains] = useState<RecordGain[]>([]);
  /** 다시 읽기 안내를 지나온 질문의 자리 */
  const [readied, setReadied] = useState<number | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [graduating, setGraduating] = useState(false);
  const [retried, setRetried] = useState(false);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  if (load.status === "error") {
    return <LoadError what="복습할 질문을" message={load.message} onRetry={retry} />;
  }

  const { items, later } = load.data;
  const missed = items.filter((_, i) => outcomes[i]?.passed === false);

  if (index >= items.length) {
    if (missed.length > 0 && !retried) {
      return (
        <RetryRound
          items={missed}
          onDone={() => {
            setRetried(true);
            window.scrollTo(0, 0);
          }}
        />
      );
    }
    return (
      <DoneView
        total={items.length}
        correct={outcomes.filter((o) => o.passed).length}
        relearned={missed.length}
        later={later}
        gains={gains}
      />
    );
  }

  const item = items[index];
  const outcome = outcomes[index];
  const isLastItem = index + 1 >= items.length;
  const next = () => {
    setGraduating(false);
    setIndex(index + 1);
    window.scrollTo(0, 0);
  };
  const nextLabel = !isLastItem ? "다음 질문" : missed.length > 0 ? "놓친 질문 다시 답하기" : "마치기";

  if (graduating) {
    return (
      <GraduateView
        key={item.coreQuestionId}
        lessonKey={item.lessonKey}
        lessonTitle={item.lessonTitle}
        nextLabel={nextLabel}
        onNext={next}
      />
    );
  }

  const topBar = <SessionTopBar title={`${index + 1} / ${items.length}`} current={index + 1} total={items.length} />;
  const peek = peeking && (
    <LessonPeek
      lessonKey={item.lessonKey}
      lessonTitle={item.lessonTitle}
      anchor={item.anchor}
      onClose={() => {
        setPeeking(false);
        setReadied(index);
      }}
    />
  );

  if (item.relearn && readied !== index && !outcome) {
    return (
      <main className="app-frame">
        {topBar}
        <div className="fade-up px-6 pt-8">
          <div className="text-[13px] text-muted">{item.lessonTitle}, 두 번 놓친 질문</div>
          <h1 className="mt-2.5 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">{item.text}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            답하기 전에 레슨의 이 부분을 먼저 다시 읽어 봐요. 같은 질문을 계속 놓칠 때는 다시 묻는 것보다 다시 배우는 편이
            빨라요.
          </p>
        </div>
        <BottomActions>
          <PrimaryButton onClick={() => setPeeking(true)}>이 부분 다시 읽기</PrimaryButton>
          <TextButton onClick={() => setReadied(index)}>바로 답하기</TextButton>
        </BottomActions>
        {peek}
      </main>
    );
  }

  const record = (answered: Outcome) => {
    setOutcomes((all) => {
      const copy = [...all];
      copy[index] = answered;
      return copy;
    });
    if (answered.record) {
      const gain = { conceptName: item.lessonTitle, ...answered.record };
      setGains((all) => [...all, gain]);
    }
  };
  /** 이 답으로 레슨이 장기 기억이 되었으면 졸업 화면을 거친다 */
  const leave = () => {
    if (outcome?.record && outcome.record.after >= LONG_TERM) {
      setGraduating(true);
      window.scrollTo(0, 0);
    } else {
      next();
    }
  };
  const missedNow = outcome?.passed === false;
  const nextHint = missedNow ? "놓친 질문은 오늘 복습을 마친 뒤 한 번 더 물어요." : undefined;
  const context = `${item.lessonTitle}, ${item.last ? "마지막 복습" : item.kind === "PROBLEM" ? "전에 푼 것과 다른 문제" : "직접 답하기"}`;

  if (item.kind === "PROBLEM" && item.problem) {
    return (
      <>
        <QuestionFlow
          key={item.coreQuestionId}
          question={item.problem}
          context={context}
          mode="REVIEW"
          topBar={topBar}
          nextLabel={nextLabel}
          nextHint={nextHint}
          resultExtra={missedNow ? <TextButton onClick={() => setPeeking(true)}>이 부분 다시 읽기</TextButton> : undefined}
          onAnswered={(result) => record({ passed: result.correct, record: result.record })}
          onNext={leave}
        />
        {peek}
      </>
    );
  }

  return (
    <ExplainFlow
      key={item.coreQuestionId}
      item={item}
      context={context}
      topBar={topBar}
      nextLabel={nextLabel}
      nextHint={nextHint}
      onAnswered={(result) => record({ passed: result.passed, record: result.record })}
      onNext={leave}
    />
  );
}

/**
 * 오늘 놓친 질문을 복습을 다 마친 뒤 한 번씩 더 묻는다.
 * 그날 안에 스스로 꺼내는 데 한 번은 성공하고 끝내려는 것이다. 틀린 직후가 아니라 다른 질문을 거친 뒤에 물어야
 * 방금 본 답을 옮겨 적는 것이 되지 않는다. 연습으로만 남고 일정은 바뀌지 않는다.
 */
function RetryRound({ items, onDone }: { items: ReviewItem[]; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const item = items[index];
  const next = () => {
    if (index + 1 >= items.length) {
      onDone();
      return;
    }
    setIndex(index + 1);
    window.scrollTo(0, 0);
  };
  const topBar = (
    <SessionTopBar title={`놓친 질문 ${index + 1} / ${items.length}`} current={index + 1} total={items.length} />
  );
  const nextLabel = index + 1 < items.length ? "다음 질문" : "마치기";
  const context = `${item.lessonTitle}, 놓친 질문 다시`;

  if (item.kind === "PROBLEM" && item.problem) {
    return (
      <RetryProblem
        key={item.coreQuestionId}
        conceptId={item.problem.conceptId}
        context={context}
        topBar={topBar}
        nextLabel={nextLabel}
        onNext={next}
      />
    );
  }
  return (
    <ExplainFlow
      key={item.coreQuestionId}
      item={item}
      context={context}
      topBar={topBar}
      nextLabel={nextLabel}
      onAnswered={() => {}}
      onNext={next}
    />
  );
}

/** 놓친 문제는 같은 개념의 다른 문제로 다시 푼다. 낼 문제가 없으면 건너뛴다 */
function RetryProblem({
  conceptId,
  context,
  topBar,
  nextLabel,
  onNext,
}: {
  conceptId: number;
  context: string;
  topBar: React.ReactNode;
  nextLabel: string;
  onNext: () => void;
}) {
  const fetchQuestion = useCallback(() => api.practiceQuestion(conceptId), [conceptId]);
  const [load] = useRemote(fetchQuestion);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  if (load.status === "error") {
    return (
      <main className="app-frame">
        {topBar}
        <p className="px-6 pt-8 text-[15px] leading-relaxed text-muted">
          이 질문은 지금 다시 낼 문제가 없어요. 내일 복습에서 다시 물어볼게요.
        </p>
        <BottomActions>
          <PrimaryButton onClick={onNext}>{nextLabel}</PrimaryButton>
        </BottomActions>
      </main>
    );
  }
  return (
    <QuestionFlow
      question={load.data}
      context={context}
      mode="PRACTICE"
      topBar={topBar}
      nextLabel={nextLabel}
      nextHint="다시 푼 것은 연습으로만 남아요. 다음 복습 날은 그대로예요."
      onAnswered={() => {}}
      onNext={onNext}
    />
  );
}
