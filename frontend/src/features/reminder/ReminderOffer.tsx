"use client";

import { useState } from "react";
import { declineOffer, offerDeclined, timeLabel, turnOnReminder } from "@/lib/push";
import { useRemote } from "@/lib/useRemote";
import { deviceHelp, fetchReminder, type ReminderState } from "./ReminderCard";

/**
 * 권할 것이 있을 때만 알림 상태를 준다: 사양한 적이 없고, 계정의 알림이 꺼져 있고, 이 기기가 받을 방법이 있을 때.
 * 알림을 이미 켠 사람에게는 다른 기기나 시크릿 창에서 들어와도 다시 묻지 않는다. 이 기기를 더하는 것은 "나" 메뉴에서 한다
 */
async function fetchOffer(): Promise<ReminderState | null> {
  if (offerDeclined()) return null;
  const reminder = await fetchReminder();
  if (!reminder || reminder.setting.enabled) return null;
  return reminder.device === "off" || reminder.device === "needs-install" ? reminder : null;
}

/**
 * 레슨을 마친 화면의 알림 제안이 지금 어디에 있는지.
 * - loading: 권할지 아직 모른다. 화면 아래의 버튼을 바꿀 수도 있으니 그동안 버튼을 잠근다
 * - none: 권하지 않는다 (이미 받거나, 사양했거나, 받을 수 없는 브라우저거나, 서버가 알림을 못 보낸다)
 * - offer, busy: 권하는 중. 화면 아래의 주 버튼이 "알림 받기"가 된다
 * - install: 아이폰의 Safari나 Chrome 탭처럼 홈 화면에 추가해야 받을 수 있다. 켜기 대신 그 방법을 알려 준다
 * - on: 방금 켰다. blocked: 브라우저에서 막았다
 */
export type OfferStage = "loading" | "none" | "offer" | "busy" | "install" | "on" | "blocked";

export interface ReminderOfferState {
  stage: OfferStage;
  /** 받을 시각을 적은 말. 예: "오후 8시" */
  when: string;
  /** 켜지 못했을 때 true. 다시 누를 수 있다 */
  failed: boolean;
  accept: () => void;
  decline: () => void;
}

/**
 * 레슨을 마친 화면의 "내일 알려 드릴까요?". 복습 일정이 생긴 바로 그때에만 알림을 권한다.
 * 브라우저의 권한 창은 "알림 받기"를 눌렀을 때만 뜬다. "괜찮아요"를 누르거나 브라우저에서 막으면 다시 권하지 않는다.
 * eligible: 이 레슨에 복습 일정이 생겼는지. 아니면 권하지 않는다
 */
export function useReminderOffer(eligible: boolean | null): ReminderOfferState {
  const [load] = useRemote(fetchOffer);
  const [phase, setPhase] = useState<"offer" | "busy" | "on" | "blocked" | "closed">("offer");
  const [failed, setFailed] = useState(false);

  const offer = load.status === "ready" ? load.data : null;
  const when = offer ? timeLabel(offer.setting) : "";

  const decline = () => {
    declineOffer();
    setPhase("closed");
  };

  const accept = async () => {
    if (!offer) return;
    setPhase("busy");
    setFailed(false);
    try {
      const result = await turnOnReminder(offer.publicKey, offer.setting);
      if (result === "blocked") declineOffer();
      setPhase(result === "dismissed" ? "offer" : result);
    } catch {
      setFailed(true);
      setPhase("offer");
    }
  };

  let stage: OfferStage;
  if (eligible === null || (eligible && load.status === "loading")) stage = "loading";
  else if (!eligible || offer === null || phase === "closed") stage = "none";
  else if (phase === "on" || phase === "blocked") stage = phase;
  else if (offer.device === "needs-install") stage = "install";
  else stage = phase;

  return { stage, when, failed, accept, decline };
}

/**
 * 완료 화면의 본문에 놓는 알림 제안의 글. 버튼은 화면 아래에 있다 ({@link useReminderOffer}의 accept, decline).
 * tomorrow: 방금 배워 첫 복습이 내일인 레슨이면 true. 이미 일정이 있던 레슨을 다시 풀었으면 "복습할 날"이라고 묻는다
 */
export function ReminderOfferText({ offer, tomorrow }: { offer: ReminderOfferState; tomorrow: boolean }) {
  const { stage, when, failed, decline } = offer;
  if (stage === "loading" || stage === "none") return null;

  if (stage === "on") {
    return (
      <div className="mt-8" role="status">
        <p className="text-[17px] font-semibold tracking-[-0.3px] text-ink">알림을 켰어요</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
          복습할 질문이 있는 날 {when}에 알려 드릴게요. 시각은 &apos;나&apos; 메뉴에서 바꾸거나 끌 수 있어요.
        </p>
      </div>
    );
  }

  if (stage === "blocked") {
    return (
      <p className="mt-8 text-[15px] leading-relaxed text-muted" role="status">
        브라우저에서 알림이 막혀 있어요. 마음이 바뀌면 &apos;나&apos; 메뉴에서 켜는 방법을 볼 수 있어요.
      </p>
    );
  }

  if (stage === "install") {
    return (
      <div className="card mt-8 px-4 py-4" role="group" aria-labelledby="reminder-offer-title">
        <h2 id="reminder-offer-title" className="text-[15px] font-semibold text-ink">
          복습할 날 알림을 받을 수 있어요
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{deviceHelp("needs-install")}</p>
        <button
          type="button"
          onClick={decline}
          className="tile mt-3 h-11 w-full rounded-full text-[15px] font-medium text-sub"
        >
          알겠어요
        </button>
      </div>
    );
  }

  return (
    <div className="mt-8" role="group" aria-labelledby="reminder-offer-title">
      <h2 id="reminder-offer-title" className="text-[22px] leading-snug font-semibold tracking-[-0.5px] text-ink">
        {tomorrow ? "내일 알려 드릴까요?" : "복습할 날 알려 드릴까요?"}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        복습할 질문이 있는 날에만 {when}에 한 번 알려요. 시각은 &apos;나&apos; 메뉴에서 바꿀 수 있어요.
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-[15px] leading-relaxed text-muted">
          알림을 켜지 못했어요. 잠시 뒤에 다시 해 주세요.
        </p>
      )}
    </div>
  );
}
