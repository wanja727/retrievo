"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { api, type AnswerKey, type ExplanationRequest, type ExplanationResult, type SubmissionResult, type SubmitRequest } from "@/lib/api";

/*
 * 문제를 푸는 화면(QuestionFlow, BlankReview, ExplainFlow)이 답을 보내는 곳.
 * 평소에는 학습자의 API다. 관리자의 콘텐츠 미리보기(/admin/content)는 같은 화면을 그대로 쓰되,
 * 답을 채점만 하고 기록하지 않는 관리자 API로 보낸다 (PreviewSolve). 그래서 운영자가 풀어 봐도 학습 기록과 복습 일정이 바뀌지 않는다.
 * 화면을 따로 만들지 않는 이유: 운영자가 보는 것이 학습자가 보는 것과 같아야 의견을 눈으로 확인할 수 있다.
 */
export interface SolveApi {
  submit(request: SubmitRequest): Promise<SubmissionResult>;
  explain(request: ExplanationRequest): Promise<ExplanationResult>;
  answerKey(coreQuestionId: number): Promise<AnswerKey>;
  /** 미리보기다. 의견 보내기를 숨긴다 (운영자가 자기 의견함에 의견을 남기지 않는다) */
  preview: boolean;
}

const learner: SolveApi = {
  submit: (request) => api.submit(request),
  explain: (request) => api.explain(request),
  answerKey: (coreQuestionId) => api.answerKey(coreQuestionId),
  preview: false,
};

const SolveContext = createContext<SolveApi>(learner);

export function useSolveApi(): SolveApi {
  return useContext(SolveContext);
}

/** 안에 둔 문제 화면을 기록하지 않는 미리보기로 만든다. answerKey: 둘러보기 목록에서 이미 받은 포인트와 모범 답 */
export function PreviewSolve({
  answerKey,
  children,
}: {
  answerKey: (coreQuestionId: number) => AnswerKey | null;
  children: ReactNode;
}) {
  const value = useMemo<SolveApi>(
    () => ({
      submit: ({ questionVersionId, selected }) => api.adminAnswer({ questionVersionId, selected }),
      explain: (request) => api.adminExplain(request),
      answerKey: async (coreQuestionId) => {
        const key = answerKey(coreQuestionId);
        if (!key) throw new Error("포인트를 적지 않은 질문이에요");
        return key;
      },
      preview: true,
    }),
    [answerKey],
  );
  return <SolveContext.Provider value={value}>{children}</SolveContext.Provider>;
}
