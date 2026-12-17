"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { api, ApiError, type FeedbackCategory, type FeedbackRequest } from "@/lib/api";
import { CATEGORY_LABEL, categoriesFor, MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { PrimaryButton, TextButton } from "./buttons";
import { CheckIcon, FeedbackIcon } from "./icons";
import { Sheet } from "./Sheet";

/*
 * 레슨 본문과 문제에 의견 남기기 (2026-12-17).
 * 틀린 내용, 어려운 설명, 이상한 채점은 푸는 사람이 가장 먼저 본다. 그 자리를 떠나지 않고 적게 한다.
 * 적는 것은 원하는 사람만이다: 학습 흐름을 막지 않게 작은 입구만 두고, 누르면 아래에서 시트가 올라온다.
 *
 * - 문제 화면: 위쪽 줄의 오른쪽 칸에 말풍선 아이콘 (FeedbackTopButton). 화면이 FeedbackScope로 지금 보는 것을 알린다
 * - 레슨 본문: 구역과 문제 아래의 작은 글 버튼 (features/lesson-body/interactive.tsx의 LessonFeedback).
 *   글을 끌어서 고르면 그 글을 인용해 보내는 버튼도 뜬다 (features/lessons/SelectionFeedback.tsx)
 *
 * 보낼 때 화면이 본 그때의 상황(내 답, 판정)을 함께 보낸다. 고칠 곳의 키는 서버가 찾는다 (feedback/Feedbacks.java).
 * 쌓인 의견은 운영 화면(/admin/feedback)에서 작업 요청으로 꺼낸다.
 */

/** 의견이 가리키는 것. message와 category를 뺀 요청과, 시트에 보여 줄 글 */
export interface FeedbackTarget extends Omit<FeedbackRequest, "message" | "category"> {
  /** 시트 위에 보여 주는, 무엇에 대한 의견인지. 문제나 질문의 글 */
  about: string;
}

const TargetContext = createContext<FeedbackTarget | null>(null);
const AccessContext = createContext(false);

/** 이 안의 위쪽 줄(SessionTopBar, 카드의 TopBar)에 의견 버튼이 생긴다. target이 null이면 생기지 않는다 */
export function FeedbackScope({ target, children }: { target: FeedbackTarget | null; children: ReactNode }) {
  return <TargetContext.Provider value={target}>{children}</TargetContext.Provider>;
}

/**
 * 레슨 본문의 의견 버튼을 보일지. 본문은 로그인하지 않아도 읽는데 의견은 로그인한 사람만 남긴다.
 * 레슨 화면이 로그인을 확인한 뒤에 켠다. 복습 중에 다시 읽는 본문(LessonPeek)에서는 켜지 않는다: 창 위에 창이 겹친다
 */
export function FeedbackAccess({ on, children }: { on: boolean; children: ReactNode }) {
  return <AccessContext.Provider value={on}>{children}</AccessContext.Provider>;
}

export function useFeedbackAccess(): boolean {
  return useContext(AccessContext);
}

/** 위쪽 줄의 오른쪽 칸(44px)에 놓는 의견 버튼. FeedbackScope 밖이면 그리지 않는다 */
export function FeedbackTopButton() {
  const target = useContext(TargetContext);
  const [open, setOpen] = useState(false);
  if (!target) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="의견 보내기"
        title="의견 보내기"
        className="flex size-11 items-center justify-center text-soft transition-colors duration-150 hover:text-accent-ink active:text-accent-ink"
      >
        <FeedbackIcon />
      </button>
      {open && <FeedbackSheet target={target} onClose={() => setOpen(false)} />}
    </>
  );
}

type Sending = { status: "idle" } | { status: "sending" } | { status: "sent" } | { status: "failed"; message: string };

/** 의견을 적는 시트. 갈래는 골라도 되고 안 골라도 된다. 보내면 같은 시트가 고맙다는 말로 바뀐다 */
export function FeedbackSheet({ target, onClose }: { target: FeedbackTarget; onClose: () => void }) {
  const id = useId();
  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState<Sending>({ status: "idle" });
  const { about, ...request } = target;
  const busy = sending.status === "sending";
  const text = message.trim();

  const send = async () => {
    if (!text || busy) return;
    setSending({ status: "sending" });
    try {
      await api.sendFeedback({ ...request, category: category ?? undefined, message: text });
      setSending({ status: "sent" });
    } catch (e) {
      setSending({
        status: "failed",
        message:
          e instanceof ApiError && e.status === 429
            ? "오늘 보낼 수 있는 의견을 모두 보냈어요. 내일 다시 보내 주세요."
            : "보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.",
      });
    }
  };

  if (sending.status === "sent") {
    return (
      <Sheet labelledBy={`${id}-title`} onClose={onClose}>
        <div className="flex flex-col items-center pt-2 text-center">
          <span className="pop flex size-11 items-center justify-center rounded-full bg-accent text-white" aria-hidden="true">
            <CheckIcon size={20} strokeWidth={3} />
          </span>
          <h2 id={`${id}-title`} className="mt-4 text-[19px] font-semibold tracking-[-0.4px]" role="status">
            의견을 보냈어요
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">읽어 보고 레슨과 문제를 고치는 데 쓸게요. 고마워요.</p>
        </div>
        <PrimaryButton onClick={onClose} className="mt-6">
          돌아가기
        </PrimaryButton>
      </Sheet>
    );
  }

  return (
    <Sheet labelledBy={`${id}-title`} onClose={onClose}>
      <h2 id={`${id}-title`} className="text-[19px] font-semibold tracking-[-0.4px]">
        의견 보내기
      </h2>
      <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted">{about}</p>

      <div role="radiogroup" aria-label="어떤 의견인가요? 고르지 않아도 돼요" className="mt-4 flex flex-wrap gap-2">
        {categoriesFor(request.surface).map((c) => {
          const on = category === c;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              // 다시 누르면 고른 것을 푼다: 고르지 않아도 보낼 수 있다
              onClick={() => setCategory(on ? null : c)}
              className={`flex h-9 items-center gap-1 rounded-full border px-3.5 text-[13px] transition-colors duration-150 ${
                on ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "tile font-medium text-sub"
              }`}
            >
              {on && <CheckIcon size={12} strokeWidth={3} />}
              {CATEGORY_LABEL[c]}
            </button>
          );
        })}
      </div>

      <label htmlFor={`${id}-message`} className="sr-only">
        의견
      </label>
      <textarea
        id={`${id}-message`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          // 문제 화면과 같다: 글을 적는 칸에서는 Ctrl+Enter(맥은 ⌘+Enter)로 보낸다
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void send();
          }
        }}
        rows={4}
        maxLength={MAX_FEEDBACK_LENGTH}
        disabled={busy}
        placeholder="어디가 어떻게 이상한지, 어떻게 바뀌면 좋을지 적어 주세요"
        className="mt-3 block w-full resize-none rounded-2xl border border-line-strong bg-white px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:text-faint"
      />
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        {request.context?.["고른 글"]
          ? "고른 글이 함께 전달돼요."
          : `지금 보고 있는 ${request.surface === "LESSON" ? "곳" : "문제와 내 답"}이 함께 전달돼요.`}
      </p>
      {sending.status === "failed" && (
        <p role="alert" className="mt-2 text-[13px] leading-relaxed font-medium text-ink">
          {sending.message}
        </p>
      )}

      <PrimaryButton onClick={send} disabled={!text || busy} className="mt-4">
        {busy ? "보내는 중" : "보내기"}
      </PrimaryButton>
      <TextButton onClick={onClose} className="-mb-3 mt-1">
        취소
      </TextButton>
    </Sheet>
  );
}
