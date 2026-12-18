"use client";

import { useCallback, useState } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { LoadError } from "@/components/ui/LoadError";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { SessionTopBar } from "@/components/ui/SessionTopBar";
import { api, type ReviewItem } from "@/lib/api";
import { blankPoints, freeHints } from "@/lib/blanks";
import { LONG_TERM } from "@/lib/stages";
import { useRemote } from "@/lib/useRemote";
import { QuestionFlow } from "../solve/QuestionFlow";
import { ApplyRound } from "./ApplyRound";
import { DoneView, MORE_BATCH, type RecordGain } from "./DoneView";
import { BlankReview } from "./BlankReview";
import { ExplainFlow } from "./ExplainFlow";
import { GraduateView } from "./GraduateView";
import { LessonPeek } from "./LessonPeek";

/** 질문 하나를 복습한 결과. record는 이 답으로 레슨의 기억 기록이 늘었을 때의 전과 후 */
interface Outcome {
  passed: boolean;
  record: { before: number; after: number } | null;
}

/**
 * 오늘의 복습 (ADR-027). 복습할 때가 된 핵심 질문을 하나씩 묻는다.
 * 질문마다 빈칸 문장의 빈칸에 낱말을 적어 직접 답한다. 일정은 이 답으로만 움직인다.
 * 문제는 핵심 질문을 모두 답한 뒤에 적용 문제로 따로 낸다 (ApplyRound, 2026-12-18).
 * 포인트를 아직 적지 않은 질문만 문제로 확인한다. 어느 쪽인지는 서버가 정한다.
 * 빈칸 문장이 없는 질문만 말이나 글로 답한다 (말로 답하기는 면접 대비 연습으로 옮겼다, 2026-12-07).
 * 두 번 연속 놓친 질문은 묻기 전에 레슨의 그 구간을 다시 읽게 한다.
 * 놓친 질문은 오늘 복습을 다 마친 뒤 맞힐 때까지 다시 묻는다. 그것은 연습으로만 남고 일정은 바뀌지 않는다.
 * 레슨의 모든 질문이 마지막 복습까지 통과하면 졸업 화면을 보여 준다.
 *
 * 하루 한도를 넘어 내일로 넘긴 질문은 마친 화면의 "더 하기"로 한 묶음씩 더 묻는다 (2026-12-13).
 * 누를 때마다 다음 묶음을 새로 받아 처음부터 같은 흐름으로 돈다. 더 한 복습도 일정에 반영된다:
 * 복습할 때가 된 질문을 제때 하는 것이라 간격을 당기지 않는다
 */
export function ReviewSession() {
  /** "더 하기"를 누른 횟수. 0이면 오늘 몫이다 */
  const [batch, setBatch] = useState(0);
  return (
    <ReviewBatch
      key={batch}
      extra={batch > 0}
      onMore={() => {
        setBatch(batch + 1);
        window.scrollTo(0, 0);
      }}
    />
  );
}

function ReviewBatch({ extra, onMore }: { extra: boolean; onMore: () => void }) {
  const fetchToday = useCallback(() => api.todayReviews(extra ? MORE_BATCH : 0), [extra]);
  const [load, retry] = useRemote(fetchToday);
  const [index, setIndex] = useState(0);
  /** 질문마다의 결과. 결과 화면에서 판정을 바로잡으면 그 질문의 결과가 바뀐다 */
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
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
  const gains: RecordGain[] = items.flatMap((it, i) => {
    const gained = outcomes[i]?.record;
    return gained ? [{ conceptName: it.lessonTitle, ...gained }] : [];
  });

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
    // 새로 고쳐 들어와 남은 질문이 없을 때도, 덜 푼 적용 문제가 있으면 이어서 낸다
    return (
      <ApplyRound>
        {(applied) => (
          <DoneView
            total={items.length}
            correct={outcomes.filter((o) => o.passed).length}
            relearned={missed.length}
            applied={applied}
            later={later}
            gains={gains}
            extra={extra}
            onMore={onMore}
          />
        )}
      </ApplyRound>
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
  const nextLabel = !isLastItem ? "다음 질문" : missed.length > 0 ? "놓친 질문 다시 답하기" : "다음";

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

  const record = (answered: Outcome) =>
    setOutcomes((all) => {
      const copy = [...all];
      copy[index] = answered;
      return copy;
    });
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
  const nextHint = missedNow ? "놓친 질문은 오늘 복습을 마친 뒤 맞힐 때까지 다시 물어요." : undefined;
  const blanks = item.kind === "BLANKS" ? blankPoints({ blanks: item.blanks ?? null }) : null;
  const context = `${item.lessonTitle}, ${item.last ? "마지막 복습" : item.kind === "PROBLEM" ? "전에 푼 것과 다른 문제" : blanks ? "빈칸 채우기" : "직접 답하기"}`;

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

  if (blanks) {
    return (
      <BlankReview
        key={item.coreQuestionId}
        item={item}
        points={blanks}
        free={freeHints(item.last)}
        context={context}
        topBar={topBar}
        nextLabel={nextLabel}
        nextHint={nextHint}
        onAnswered={(result) => record({ passed: result.passed, record: result.record })}
        onNext={leave}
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
      nextHint={nextHint}
      onAnswered={(result) => record({ passed: result.passed, record: result.record })}
      onNext={leave}
    />
  );
}

/**
 * 오늘 놓친 질문을 복습을 다 마친 뒤 맞힐 때까지 다시 묻는다.
 * 그날 안에 스스로 꺼내는 데 한 번은 성공하고 끝내려는 것이다. 틀린 직후가 아니라 다른 질문을 거친 뒤에 물어야
 * 방금 본 답을 옮겨 적는 것이 되지 않는다. 그래서 한 바퀴를 다 돈 뒤에, 그 바퀴에서도 놓친 질문만 모아 다시 돈다.
 * 연습으로만 남고 일정은 바뀌지 않는다.
 */
function RetryRound({ items, onDone }: { items: ReviewItem[]; onDone: () => void }) {
  const [round, setRound] = useState({ number: 1, items });
  const [index, setIndex] = useState(0);
  /** 이번 바퀴에서 답한 결과. 낼 문제가 없어 건너뛴 질문은 통과로 친다 */
  const [passed, setPassed] = useState<boolean[]>([]);
  const item = round.items[index];
  const answered = passed[index];
  const isLastInRound = index + 1 >= round.items.length;
  const stillMissed = round.items.filter((_, i) => passed[i] === false);

  const answer = (ok: boolean) =>
    setPassed((all) => {
      const copy = [...all];
      copy[index] = ok;
      return copy;
    });
  const next = () => {
    if (!isLastInRound) {
      setIndex(index + 1);
    } else if (stillMissed.length === 0) {
      onDone();
      return;
    } else {
      setRound({ number: round.number + 1, items: stillMissed });
      setIndex(0);
      setPassed([]);
    }
    window.scrollTo(0, 0);
  };

  const topBar = (
    <SessionTopBar
      title={`놓친 질문 ${index + 1} / ${round.items.length}`}
      current={index + 1}
      total={round.items.length}
    />
  );
  const nextLabel = !isLastInRound ? "다음 질문" : stillMissed.length > 0 ? "놓친 질문 다시 답하기" : "다음";
  const nextHint = answered === false ? "맞힐 때까지 다시 물어요. 다음 복습 날은 그대로예요." : undefined;
  const context = `${item.lessonTitle}, 놓친 질문 다시`;
  const key = `${round.number}-${item.coreQuestionId}`;

  if (item.kind === "PROBLEM" && item.problem) {
    return (
      <RetryProblem
        key={key}
        conceptId={item.problem.conceptId}
        context={context}
        topBar={topBar}
        nextLabel={nextLabel}
        nextHint={nextHint}
        onAnswered={answer}
        onNext={next}
      />
    );
  }
  const blanks = item.kind === "BLANKS" ? blankPoints({ blanks: item.blanks ?? null }) : null;
  if (blanks) {
    return (
      <BlankReview
        key={key}
        item={item}
        points={blanks}
        // 놓친 질문은 단계가 이미 내려가 있다. 졸업 확인에서 놓친 질문도 여기서는 첫 힌트를 봐도 된다 (서버도 그렇게 본다)
        free={freeHints(false)}
        context={context}
        topBar={topBar}
        nextLabel={nextLabel}
        nextHint={nextHint}
        onAnswered={(result) => answer(result.passed)}
        onNext={next}
      />
    );
  }
  return (
    <ExplainFlow
      key={key}
      item={item}
      context={context}
      topBar={topBar}
      nextLabel={nextLabel}
      nextHint={nextHint}
      onAnswered={(result) => answer(result.passed)}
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
  nextHint,
  onAnswered,
  onNext,
}: {
  conceptId: number;
  context: string;
  topBar: React.ReactNode;
  nextLabel: string;
  nextHint?: string;
  onAnswered: (passed: boolean) => void;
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
      nextHint={nextHint ?? "다시 푼 것은 연습으로만 남아요. 다음 복습 날은 그대로예요."}
      onAnswered={(result) => onAnswered(result.correct)}
      onNext={onNext}
    />
  );
}
