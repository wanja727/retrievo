"use client";

import { useEffect, useId, useRef, useState } from "react";
import { sendErrorText } from "@/components/ui/Feedback";
import { CheckIcon } from "@/components/ui/icons";
import { api, type AskMoment } from "@/lib/api";
import { ASK_GUIDE, MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { useRemote } from "@/lib/useRemote";

/** 물어보는 것은 덤이다. 받지 못하면 묻지 않는다 */
const fetchAsk = () => api.feedbackAsk().catch(() => null);

/**
 * 복습을 마친 화면에서 써 보니 어땠는지 한 번 묻는 칸 (2026-12-19).
 * 첫 3일 복습을 마친 뒤와 레슨 하나를 졸업한 뒤, 때마다 한 번뿐이다. 언제 물을지는 서버가 정한다 (feedback/FeedbackAsks.java).
 * - 화면에 보이면 물은 것으로 남긴다. 답하지 않고 나가도 다시 묻지 않는다
 * - 초점을 가져가지 않고, 아래의 주 버튼은 그대로 "오늘로 돌아가기"다: 답하지 않아도 되는 일이다
 * - 적은 글은 서비스 의견으로 간다. 답은 "나 > 내가 보낸 의견"에서 본다
 */
export function FeedbackAsk() {
  const [load] = useRemote(fetchAsk);
  const moment = load.status === "ready" ? load.data : null;

  useEffect(() => {
    // 남기지 못하면 다음에 한 번 더 물을 뿐이다
    if (moment) api.feedbackAsked(moment).catch(() => {});
  }, [moment]);

  return moment && <AskCard moment={moment} />;
}

function AskCard({ moment }: { moment: AskMoment }) {
  const id = useId();
  const guide = ASK_GUIDE[moment];
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "closed">("idle");
  const [error, setError] = useState<string | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const text = message.trim();
  const busy = status === "sending";

  // 보내면 적는 칸이 사라진다. 초점을 결과로 옮긴다
  useEffect(() => {
    if (status === "sent") result.current?.focus();
  }, [status]);

  const send = async () => {
    if (!text || busy) return;
    setStatus("sending");
    setError(null);
    try {
      await api.sendFeedback({ surface: "APP", category: "SERVICE", message: text, context: { "물은 때": guide.when, 질문: guide.title } });
      setStatus("sent");
    } catch (e) {
      setError(sendErrorText(e));
      setStatus("idle");
    }
  };

  if (status === "closed") return null;
  if (status === "sent") {
    return (
      <div ref={result} tabIndex={-1} className="card mt-8 flex items-start gap-2.5 px-4 py-4 text-[15px] leading-relaxed text-sub outline-none">
        <span className="pop mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-white" aria-hidden="true">
          <CheckIcon size={11} strokeWidth={3.4} />
        </span>
        <span>고마워요. 읽어 보고 &quot;나&quot; 화면의 &quot;내가 보낸 의견&quot;에 결과를 남길게요.</span>
      </div>
    );
  }
  return (
    <section className="card mt-8 px-4 py-4" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-[17px] font-semibold tracking-[-0.3px]">
        {guide.title}
      </h2>
      <p id={`${id}-note`} className="mt-1 text-[13px] leading-relaxed text-muted">
        {guide.note}
      </p>
      <textarea
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-note`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={3}
        maxLength={MAX_FEEDBACK_LENGTH}
        readOnly={busy}
        placeholder={guide.placeholder}
        className="mt-3 block w-full resize-none rounded-2xl border border-line-strong bg-white px-4 py-3 text-[16px] leading-relaxed text-ink placeholder:text-faint"
      />
      {error && (
        <p role="alert" className="mt-2 text-[13px] leading-relaxed font-medium text-ink">
          {error}
        </p>
      )}
      <div className="mt-2.5 flex items-center justify-end gap-1">
        <button type="button" onClick={() => setStatus("closed")} className="flex h-11 items-center px-3 text-[14px] font-medium text-muted">
          괜찮아요
        </button>
        <button
          type="button"
          onClick={send}
          aria-disabled={!text || busy}
          className={`flex h-11 items-center rounded-full px-5 text-[14px] font-semibold ${
            !text || busy ? "bg-line-strong text-soft" : "btn-primary text-white"
          }`}
        >
          {busy ? "보내는 중" : "보내기"}
        </button>
      </div>
    </section>
  );
}
