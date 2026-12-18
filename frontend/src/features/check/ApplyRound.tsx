"use client";

import { useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { SessionTopBar } from "@/components/ui/SessionTopBar";
import { api } from "@/lib/api";
import { useRemote } from "@/lib/useRemote";
import { QuestionFlow } from "../solve/QuestionFlow";
import { LessonPeek } from "./LessonPeek";

const fetchApplications = () => api.reviewApplications();

/** 푼 적용 문제 수와 그 가운데 맞힌 수 */
export interface Applied {
  total: number;
  correct: number;
}

/**
 * 핵심 질문을 모두 답한 뒤의 마무리: 오늘 통과한 질문을 다른 상황에 써 보는 적용 문제 (docs/roadmap.md "적용 문제", 2026-12-18).
 * 전에는 빈칸 채우기 사이에 문제가 끼어 있어서 흐름이 끊기고, 어느 핵심 질문을 확인하는지도 보이지 않았다.
 *
 * - 하루 3개까지이고 무엇을 낼지는 서버가 고른다. 시작하기 전에 알리고, 건너뛸 수 있다
 * - 문제 위에 그 문제가 나온 핵심 질문을 보인다
 * - 연습(PRACTICE)으로 낸다. 맞혀도 틀려도 복습 일정은 바뀌지 않는다. 틀리면 레슨의 그 부분을 다시 읽을 수 있다
 * - 낼 문제가 없거나 불러오지 못하면 바로 마친 화면으로 간다. 오늘 할 일은 이미 끝났으니 막지 않는다
 *
 * children은 이 단계가 끝난 뒤의 화면이다.
 */
export function ApplyRound({ children }: { children: (applied: Applied) => ReactNode }) {
  const [load] = useRemote(fetchApplications);
  const [step, setStep] = useState<"intro" | "solve" | "done">("intro");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [peeking, setPeeking] = useState(false);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  const items = load.status === "ready" ? load.data : [];
  if (items.length === 0 || step === "done") {
    return children({ total: answers.length, correct: answers.filter(Boolean).length });
  }

  const go = (next: "solve" | "done") => {
    setStep(next);
    window.scrollTo(0, 0);
  };

  if (step === "intro") {
    return (
      <main className="app-frame">
        <div className="fade-up px-6 pt-24">
          <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.6px]">핵심 질문은 다 답했어요</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            방금 떠올린 내용을 다른 상황에 써 봐요. 맞혀도 틀려도 다음 복습 날은 그대로예요.
          </p>
        </div>
        <BottomActions>
          <PrimaryButton onClick={() => go("solve")}>적용 문제 {items.length}개 풀기</PrimaryButton>
          <TextButton onClick={() => go("done")}>여기서 마치기</TextButton>
        </BottomActions>
      </main>
    );
  }

  const item = items[index];
  const isLast = index + 1 >= items.length;
  const wrong = answers[index] === false;
  return (
    <>
      <QuestionFlow
        key={item.coreQuestionId}
        question={item.problem}
        context={`${item.lessonTitle}, 적용 문제`}
        coreQuestion={item.text}
        mode="PRACTICE"
        topBar={
          <SessionTopBar title={`적용 문제 ${index + 1} / ${items.length}`} current={index + 1} total={items.length} />
        }
        nextLabel={isLast ? "마치기" : "다음 문제"}
        nextHint={wrong ? "연습이라 다음 복습 날은 그대로예요." : undefined}
        resultExtra={wrong ? <TextButton onClick={() => setPeeking(true)}>이 부분 다시 읽기</TextButton> : undefined}
        onAnswered={(result) =>
          setAnswers((all) => {
            const copy = [...all];
            copy[index] = result.correct;
            return copy;
          })
        }
        onNext={() => {
          if (isLast) {
            go("done");
          } else {
            setIndex(index + 1);
            window.scrollTo(0, 0);
          }
        }}
      />
      {peeking && (
        <LessonPeek
          lessonKey={item.lessonKey}
          lessonTitle={item.lessonTitle}
          anchor={item.anchor}
          onClose={() => setPeeking(false)}
        />
      )}
    </>
  );
}
