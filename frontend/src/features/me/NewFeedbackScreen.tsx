"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { sendErrorText } from "@/components/ui/Feedback";
import { ArrowRightIcon, CheckIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { LoginLink } from "@/components/ui/LoginGate";
import { api, type AppFeedbackCategory } from "@/lib/api";
import { APP_CATEGORIES, APP_CATEGORY_GUIDE, CATEGORY_LABEL, MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { currentSession } from "@/lib/session";
import { useClientValue, useRemote } from "@/lib/useRemote";

/** 오늘 화면에서 왔으면 뒤로 가기도 오늘 화면으로 간다 */
const readBack = () => (new URLSearchParams(window.location.search).get("from") === "today" ? "/" : "/me");

/**
 * 의견 보내기 (/me/feedback/new, 2026-12-19). 레슨이나 문제와 상관없는 의견을 갈래를 골라 보낸다.
 * 보낸 글은 운영자만 보고, 답은 "내가 보낸 의견"에서 본다. 다른 사용자에게 보이는 게시판이 아니다.
 * 갈래는 미리 골라 두지 않는다: 고르지 않고 보낸 것과 정말 그 갈래인 것을 가릴 수 없게 된다.
 * 레슨과 문제의 잘못은 그 자리의 "의견 보내기"로 받는다. 어느 문제였는지가 저절로 함께 온다 (components/ui/Feedback.tsx)
 */
export function NewFeedbackScreen() {
  const back = useClientValue(readBack, "/me");
  const [state, retry] = useRemote(currentSession);

  if (state.status === "error") {
    return <LoadError what="화면을" message={state.message} onRetry={retry} />;
  }

  return (
    <main className="app-frame app-wide narrow">
      <BottomNav active="의견 보내기" wideOnly />
      <header className="flex h-14 shrink-0 items-center px-3">
        <Link href={back} aria-label="뒤로" className="flex size-11 items-center justify-center rounded-full text-sub">
          <ArrowRightIcon size={18} className="rotate-180" />
        </Link>
        <h1 className="ml-1 text-[17px] font-semibold tracking-[-0.3px]">의견 보내기</h1>
      </header>

      {state.status === "loading" ? (
        <div aria-busy="true" aria-label="불러오는 중" className="card mx-4 mt-1 h-56" />
      ) : state.data ? (
        <Form />
      ) : (
        <section className="card mx-4 mt-1 px-5 py-6">
          <p className="text-[15px] leading-relaxed text-sub">로그인하면 의견을 보내고 답을 받을 수 있어요.</p>
          <LoginLink place="guest_feedback_new" className="mt-4" />
        </section>
      )}
    </main>
  );
}

function Form() {
  const id = useId();
  const [category, setCategory] = useState<AppFeedbackCategory | null>(null);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const sentBox = useRef<HTMLDivElement>(null);
  const text = message.trim();
  const busy = status === "sending";
  const ready = category !== null && text !== "" && !busy;

  // 보내면 적는 칸이 사라진다. 초점을 결과로 옮겨 화면 낭독기가 이어서 읽게 한다
  useEffect(() => {
    if (status === "sent") sentBox.current?.focus();
  }, [status]);

  const send = async () => {
    if (!ready) return;
    setStatus("sending");
    setError(null);
    try {
      await api.sendFeedback({ surface: "APP", category, message: text });
      setStatus("sent");
    } catch (e) {
      setError(sendErrorText(e));
      setStatus("idle");
    }
  };

  if (status === "sent") {
    return (
      <div ref={sentBox} tabIndex={-1} className="card fade-up mx-4 mt-1 px-5 py-8 text-center outline-none">
        <span className="pop mx-auto flex size-10 items-center justify-center rounded-full bg-accent text-white" aria-hidden="true">
          <CheckIcon size={18} strokeWidth={3} />
        </span>
        <p className="mt-4 text-[17px] font-semibold tracking-[-0.3px]">보냈어요. 고마워요.</p>
        <p className="mt-1 text-[15px] leading-relaxed text-muted">읽어 보고 &quot;내가 보낸 의견&quot;에 결과를 남길게요.</p>
        <Link
          href="/me/feedback"
          className="btn-primary mt-6 flex h-14 w-full items-center justify-center rounded-full text-[17px] font-semibold text-white"
        >
          내가 보낸 의견 보기
        </Link>
        <button
          type="button"
          onClick={() => {
            setCategory(null);
            setMessage("");
            setStatus("idle");
          }}
          className="mt-1 flex h-12 w-full items-center justify-center text-[15px] font-medium text-muted"
        >
          하나 더 보내기
        </button>
      </div>
    );
  }

  return (
    <form
      className="mx-4 mt-1 mb-10"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <fieldset disabled={busy}>
        <legend className="px-2 pb-2 text-[15px] font-semibold">어떤 이야기인가요?</legend>
        <div className="grid gap-2">
          {APP_CATEGORIES.map((c) => {
            const on = category === c;
            return (
              <label
                key={c}
                className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                  on ? "border-accent bg-accent-soft" : "tile"
                }`}
              >
                <input type="radio" name={`${id}-category`} checked={on} onChange={() => setCategory(c)} className="sr-only" />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] ${on ? "font-semibold text-accent-ink" : "font-medium"}`}>{CATEGORY_LABEL[c]}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{APP_CATEGORY_GUIDE[c].note}</span>
                </span>
                {on && <CheckIcon size={16} strokeWidth={3} className="shrink-0 text-accent-ink" />}
              </label>
            );
          })}
        </div>
      </fieldset>

      {category && (
        <div className="fade-up mt-6">
          <label htmlFor={`${id}-message`} className="block px-2 pb-2 text-[15px] font-semibold">
            {APP_CATEGORY_GUIDE[category].question}
          </label>
          <textarea
            id={`${id}-message`}
            aria-describedby={`${id}-notice`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void send();
              }
            }}
            rows={6}
            maxLength={MAX_FEEDBACK_LENGTH}
            readOnly={busy}
            placeholder={APP_CATEGORY_GUIDE[category].placeholder}
            className="block w-full resize-y rounded-2xl border border-line-strong bg-white px-4 py-3 text-[16px] leading-relaxed text-ink placeholder:text-faint"
          />
          <p id={`${id}-notice`} className="mt-2 px-2 text-[13px] leading-relaxed text-muted">
            {APP_CATEGORY_GUIDE[category].notice}
          </p>
          {error && (
            <p role="alert" className="mt-3 px-2 text-[14px] leading-relaxed font-medium text-ink">
              {error}
            </p>
          )}
          <button
            type="submit"
            aria-disabled={!ready}
            className={`mt-5 flex h-14 w-full items-center justify-center rounded-full text-[17px] font-semibold ${
              ready ? "btn-primary text-white" : "bg-line-strong text-soft"
            }`}
          >
            {busy ? "보내는 중" : "보내기"}
          </button>
        </div>
      )}
    </form>
  );
}
