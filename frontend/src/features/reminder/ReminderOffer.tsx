"use client";

import { useState } from "react";
import { declineOffer, hourLabel, offerDeclined, turnOnReminder } from "@/lib/push";
import { useRemote } from "@/lib/useRemote";
import { deviceHelp, fetchReminder, type ReminderState } from "./ReminderCard";

/** 권할 것이 있을 때만 알림 상태를 준다: 사양한 적이 없고, 이 기기가 아직 받지 않고, 받을 방법이 있을 때 */
async function fetchOffer(): Promise<ReminderState | null> {
  if (offerDeclined()) return null;
  const reminder = await fetchReminder();
  if (!reminder) return null;
  return reminder.device === "off" || reminder.device === "needs-install" ? reminder : null;
}

/**
 * 레슨을 마친 화면의 "내일 알려 드릴까요?". 복습 일정이 생긴 바로 그때에만 알림을 권한다.
 * 브라우저의 권한 창은 "알림 받기"를 눌렀을 때만 뜬다. "괜찮아요"를 누르거나 브라우저에서 막으면 다시 권하지 않는다.
 * tomorrow: 방금 배워 첫 복습이 내일인 레슨이면 true. 이미 일정이 있던 레슨을 다시 풀었으면 "복습할 날"이라고 묻는다.
 * 아이폰의 Safari처럼 홈 화면에 추가해야 받을 수 있는 곳에서는 켜기 대신 그 방법을 알려 준다
 */
export function ReminderOffer({ tomorrow }: { tomorrow: boolean }) {
  const [load] = useRemote(fetchOffer);
  const [phase, setPhase] = useState<"offer" | "busy" | "on" | "blocked" | "closed">("offer");
  const [error, setError] = useState(false);

  if (load.status !== "ready" || load.data === null || phase === "closed") return null;
  const { publicKey, setting, device } = load.data;
  const when = hourLabel(setting.hour);

  const close = () => {
    declineOffer();
    setPhase("closed");
  };

  const accept = async () => {
    setPhase("busy");
    setError(false);
    try {
      const result = await turnOnReminder(publicKey, setting.hour);
      if (result === "blocked") declineOffer();
      setPhase(result === "dismissed" ? "offer" : result);
    } catch {
      setError(true);
      setPhase("offer");
    }
  };

  if (phase === "on") {
    return (
      <div className="card mt-6 px-4 py-4" role="status">
        <p className="text-[15px] font-semibold text-ink">복습할 질문이 있는 날 {when}에 알려 드릴게요.</p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">시각은 나 화면에서 바꾸거나 끌 수 있어요.</p>
      </div>
    );
  }

  if (phase === "blocked") {
    return (
      <div className="card mt-6 px-4 py-4" role="status">
        <p className="text-[13px] leading-relaxed text-muted">
          브라우저에서 알림이 막혀 있어요. 마음이 바뀌면 나 화면에서 켜는 방법을 볼 수 있어요.
        </p>
      </div>
    );
  }

  const install = device === "needs-install";
  return (
    <div className="card mt-6 px-4 py-4" role="group" aria-labelledby="reminder-offer-title">
      <h2 id="reminder-offer-title" className="text-[15px] font-semibold text-ink">
        {install ? "복습할 날 알림을 받을 수 있어요" : tomorrow ? "내일 알려 드릴까요?" : "복습할 날 알려 드릴까요?"}
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">
        {install
          ? deviceHelp(device)
          : `복습할 질문이 있는 날에만 ${when}에 한 번 알려요. 시각은 나 화면에서 바꿀 수 있어요.`}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-muted">
          알림을 켜지 못했어요. 잠시 뒤에 다시 해 주세요.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {install ? (
          <button type="button" onClick={close} className="tile h-11 flex-1 rounded-full text-[15px] font-medium text-sub">
            알겠어요
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={close}
              disabled={phase === "busy"}
              className="tile h-11 flex-1 rounded-full text-[15px] font-medium text-sub"
            >
              괜찮아요
            </button>
            <button
              type="button"
              onClick={accept}
              disabled={phase === "busy"}
              className="h-11 flex-1 rounded-full border border-accent-line bg-accent-soft text-[15px] font-semibold text-accent-ink"
            >
              {phase === "busy" ? "켜는 중" : "알림 받기"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
