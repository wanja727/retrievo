"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api, ApiError, type FeedbackCategory, type FeedbackRequest } from "@/lib/api";
import { CATEGORY_LABEL, categoriesFor, MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { useSolveApi } from "@/lib/solveApi";
import { CheckIcon } from "./icons";

/*
 * 레슨 본문과 문제에 의견 남기기 (2026-12-17).
 * 틀린 내용, 어려운 설명, 이상한 채점은 푸는 사람이 가장 먼저 본다. 그 자리를 떠나지 않고 적게 한다.
 * 적는 것은 원하는 사람만이다: 학습 흐름을 막지 않게 작은 글 버튼만 둔다.
 *
 * 적는 칸은 화면을 가리지 않는다. 처음에는 가운데에 뜨는 시트였는데, 적으면서 문제와 본문을 다시 볼 수 없었다.
 * - 문제 화면과 레슨 본문의 구역: 버튼을 누르면 그 자리에서 적는 칸이 펼쳐진다 (FeedbackInline)
 * - 레슨 본문에서 글을 골랐을 때: 화면 아래에 붙는 낮은 패널 (features/lessons/SelectionFeedback.tsx).
 *   문장 사이에 칸을 끼우면 본문이 밀려 읽던 자리를 잃는다
 *
 * 보낼 때 화면이 본 그때의 상황(내 답, 판정)을 함께 보낸다. 고칠 곳의 키는 서버가 찾는다 (feedback/Feedbacks.java).
 * 쌓인 의견은 운영 화면(/admin/feedback)에서 작업 요청으로 꺼낸다.
 */

/** 의견이 가리키는 것. message와 category를 뺀 요청과, 무엇에 대한 의견인지를 보여 줄 글 */
export interface FeedbackTarget extends Omit<FeedbackRequest, "message" | "category"> {
  /** 무엇에 대한 의견인지. 문제나 질문의 글, 고른 글. 아래 패널이 보여 준다 */
  about: string;
}

const AccessContext = createContext(false);

/**
 * 레슨 본문의 의견 버튼을 보일지. 본문은 로그인하지 않아도 읽는데 의견은 로그인한 사람만 남긴다.
 * 레슨 화면이 로그인을 확인한 뒤에 켠다. 복습 중에 다시 읽는 본문(LessonPeek)에서는 켜지 않는다: 문제의 의견과 헷갈린다
 */
export function FeedbackAccess({ on, children }: { on: boolean; children: ReactNode }) {
  return <AccessContext.Provider value={on}>{children}</AccessContext.Provider>;
}

export function useFeedbackAccess(): boolean {
  return useContext(AccessContext);
}

/** 의견을 보내지 못했을 때의 말 */
export function sendErrorText(e: unknown): string {
  return e instanceof ApiError && e.status === 429
    ? "오늘 보낼 수 있는 의견을 모두 보냈어요. 내일 다시 보내 주세요."
    : "보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.";
}

type Sending = { status: "idle" } | { status: "sending" } | { status: "sent" } | { status: "failed"; message: string };

/**
 * 의견을 적는 칸: 갈래, 글, 보내기. 갈래는 골라도 되고 안 골라도 된다. 보내면 같은 자리가 고맙다는 말로 바뀐다.
 * 레슨 본문(.lesson-doc) 안에도 놓인다. 본문의 글 모양(p, h2)이 번지지 않게 div로만 짠다.
 */
export function FeedbackForm({
  target,
  onClose,
  onSent,
}: {
  target: FeedbackTarget;
  onClose: () => void;
  onSent?: () => void;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState<Sending>({ status: "idle" });
  // about은 보내지 않는다: 화면에 보여 주는 글이다
  const { about, ...request } = target;
  void about;
  const busy = sending.status === "sending";
  const text = message.trim();

  // 버튼을 눌러 연 칸이다. 바로 적을 수 있게 초점을 둔다. 화면은 움직이지 않는다 (펼친 쪽이 보이게 맞춘다)
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);

  const send = async () => {
    if (!text || busy) return;
    setSending({ status: "sending" });
    try {
      await api.sendFeedback({ ...request, category: category ?? undefined, message: text });
      setSending({ status: "sent" });
      onSent?.();
    } catch (e) {
      setSending({ status: "failed", message: sendErrorText(e) });
    }
  };

  if (sending.status === "sent") {
    return (
      <div role="status" className="flex items-start gap-2.5 text-left text-[14px] leading-relaxed text-sub">
        <span className="pop mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-white" aria-hidden="true">
          <CheckIcon size={11} strokeWidth={3.4} />
        </span>
        의견을 보냈어요. 고마워요. 결과는 &quot;나&quot; 화면의 &quot;내가 보낸 의견&quot;에서 볼 수 있어요.
      </div>
    );
  }

  return (
    // 이 안에서 누른 키는 뒤의 화면으로 넘기지 않는다: Enter가 문제를 제출하거나, 화살표가 카드를 넘기면 안 된다
    <div
      className="text-left"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        e.stopPropagation();
      }}
    >
      <div role="radiogroup" aria-label="어떤 의견인가요? 고르지 않아도 돼요" className="flex flex-wrap gap-2">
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
        ref={field}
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
        rows={3}
        maxLength={MAX_FEEDBACK_LENGTH}
        disabled={busy}
        placeholder="어디가 어떻게 이상한지, 어떻게 바뀌면 좋을지 적어 주세요"
        className="mt-3 block w-full resize-none rounded-2xl border border-line-strong bg-white px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:text-faint"
      />
      {sending.status === "failed" && (
        <div role="alert" className="mt-2 text-[13px] leading-relaxed font-medium text-ink">
          {sending.message}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <div className="mr-auto text-[13px] leading-snug text-muted">
          {request.context?.["고른 글"]
            ? "고른 글이 함께 전달돼요."
            : request.surface === "LESSON"
              ? "지금 보고 있는 곳이 함께 전달돼요."
              : request.surface === "CARD"
                ? "지금 보고 있는 카드가 함께 전달돼요."
                : "지금 보고 있는 문제와 내 답이 함께 전달돼요."}
        </div>
        <button type="button" onClick={onClose} className="flex h-10 shrink-0 items-center px-3 text-[14px] font-medium text-muted">
          취소
        </button>
        <button
          type="button"
          onClick={send}
          disabled={!text || busy}
          className={`flex h-10 shrink-0 items-center rounded-full px-5 text-[14px] font-semibold ${
            !text || busy ? "bg-line-strong text-soft" : "btn-primary text-white"
          }`}
        >
          {busy ? "보내는 중" : "보내기"}
        </button>
      </div>
    </div>
  );
}

/**
 * 문제나 본문의 구역 아래에 두는 작은 글 버튼. 누르면 그 자리에서 적는 칸이 펼쳐진다.
 * 화면을 가리지 않아서, 문제와 내 답을 보면서 적는다. 아래 버튼 영역(BottomActions)에는 두지 않는다: 풀 때마다 눈에 걸린다.
 * off면 자리만 차지하고 보이지 않는다 (레슨 본문이 로그인을 확인하기 전).
 */
export function FeedbackInline({
  target,
  label,
  off = false,
  large = false,
  className = "",
}: {
  target: FeedbackTarget;
  label: string;
  off?: boolean;
  /** 버튼의 글을 14px로 (레슨 본문은 글이 크다). 기본은 13px */
  large?: boolean;
  className?: string;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { preview } = useSolveApi();
  const [open, setOpen] = useState(false);
  /** 취소로 닫았으면 초점을 버튼으로 돌려준다 */
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (closed && !open) trigger.current?.focus({ preventScroll: true });
  }, [closed, open]);

  // 펼친 칸이 화면 아래나 아래 버튼 뒤에 있으면 보이는 데로 올린다
  useEffect(() => {
    if (!open) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [open]);

  // 관리자의 콘텐츠 미리보기에서는 의견을 받지 않는다
  if (preview) return null;
  return (
    <div className={className}>
      {!open && (
        <div className={`flex justify-end ${off ? "invisible" : ""}`}>
          <button
            ref={trigger}
            type="button"
            onClick={() => {
              setClosed(false);
              setOpen(true);
            }}
            disabled={off}
            aria-expanded={false}
            aria-controls={id}
            className={`min-h-9 px-0.5 py-1 ${large ? "text-[14px]" : "text-[13px]"} text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-accent-ink hover:decoration-accent-line active:text-accent-ink`}
          >
            {label}
          </button>
        </div>
      )}
      {open && (
        <div id={id} ref={box} role="group" aria-label={label} className="fade-up rounded-2xl border border-line bg-white p-4">
          {/* 버튼이 있던 자리의 글을 제목으로 남긴다: 펼친 뒤에도 무엇에 대한 의견인지 보인다 */}
          <div className="mb-3 text-left text-[13px] font-semibold text-accent-ink">{label}</div>
          <FeedbackForm
            target={target}
            onClose={() => {
              setClosed(true);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
