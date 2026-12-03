"use client";

import { useState } from "react";
import { api, type ReminderSetting } from "@/lib/api";
import {
  deviceState,
  REMINDER_TIMES,
  timeLabel,
  timeOf,
  timeValue,
  turnOffReminder,
  turnOnReminder,
  type DeviceState,
} from "@/lib/push";
import { useRemote } from "@/lib/useRemote";

export interface ReminderState {
  publicKey: string;
  setting: ReminderSetting;
  device: DeviceState;
}

/** 알림 설정과 이 기기의 상태. 서버가 알림을 보낼 수 없으면(키가 없으면) null이고, 화면은 알림을 꺼내지 않는다 */
export async function fetchReminder(): Promise<ReminderState | null> {
  const config = await api.pushConfig();
  if (!config.enabled) return null;
  const [setting, device] = await Promise.all([api.reminder(), deviceState()]);
  return { publicKey: config.publicKey, setting, device };
}

/** 이 기기에서 알림을 켤 수 없을 때의 안내 */
export function deviceHelp(device: DeviceState): string | null {
  if (device === "needs-install") {
    return "홈 화면에 추가하면 알림을 받을 수 있어요. Safari나 Chrome의 공유 버튼에서 '홈 화면에 추가'를 누른 뒤, 홈 화면의 Retrievo에서 다시 켜 주세요. iOS 16.4부터 돼요.";
  }
  if (device === "blocked") {
    return "브라우저에서 이 사이트의 알림이 막혀 있어요. 주소창의 자물쇠 아이콘이나 휴대폰 설정의 앱 알림에서 허용으로 바꾼 뒤 다시 켜 주세요.";
  }
  if (device === "unsupported") {
    return "이 브라우저에서는 알림을 받을 수 없어요. Chrome이나 삼성 인터넷에서 열어 주세요.";
  }
  return null;
}

/**
 * "나" 화면의 복습 알림 설정: 켜고 끄기, 받을 시각, 이 기기에서 받을 수 없을 때의 안내.
 * 켜져 있다는 것은 계정의 알림 설정이 켜져 있고 이 기기가 구독했다는 뜻이다
 */
export function ReminderCard() {
  const [load] = useRemote(fetchReminder);
  if (load.status !== "ready" || load.data === null) return null;
  return <Loaded initial={load.data} />;
}

function Loaded({ initial }: { initial: ReminderState }) {
  const [setting, setSetting] = useState(initial.setting);
  const [device, setDevice] = useState(initial.device);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  const on = setting.enabled && device === "on";
  const usable = device === "on" || device === "off";
  const help = deviceHelp(device);

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      if (on) {
        await turnOffReminder(setting);
        setSetting({ ...setting, enabled: false });
        setDevice("off");
      } else {
        const result = await turnOnReminder(initial.publicKey, setting);
        if (result === "on") {
          setSetting({ ...setting, enabled: true });
          setDevice("on");
        } else if (result === "blocked") {
          setDevice("blocked");
        }
      }
    } catch {
      setError(on ? "알림을 끄지 못했어요. 잠시 뒤에 다시 해 주세요." : "알림을 켜지 못했어요. 잠시 뒤에 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const changeTime = async (value: number) => {
    const before = setting;
    const time = timeOf(value);
    setSetting({ ...setting, ...time });
    setError(null);
    try {
      await api.saveReminder({ enabled: true, ...time });
    } catch {
      setSetting(before);
      setError("시각을 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.");
    }
  };

  const sendTest = async () => {
    setTest("sending");
    try {
      const { sent } = await api.testReminder();
      setTest(sent > 0 ? "sent" : "failed");
    } catch {
      setTest("failed");
    }
  };

  return (
    <section className="mx-4 mt-6" aria-labelledby="reminder-title">
      <h2 id="reminder-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
        알림
      </h2>
      <div className="card overflow-hidden">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={toggle}
          disabled={busy || !usable}
          className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium tracking-[-0.2px]">복습 알림</div>
            <div className="mt-0.5 text-[13px] text-soft">복습할 질문이 있는 날에만 하루 한 번 알려요</div>
          </div>
          <span
            aria-hidden="true"
            className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 motion-reduce:transition-none ${
              on ? "bg-accent" : "bg-line-strong"
            } ${usable ? "" : "opacity-50"}`}
          >
            <span
              className={`size-6 rounded-full bg-white transition-transform duration-150 motion-reduce:transition-none ${
                on ? "translate-x-5" : ""
              }`}
            />
          </span>
        </button>
        {on && (
          <label className="flex h-14 items-center justify-between gap-3 border-t border-line px-4 text-[15px] font-medium">
            <span>받는 시각</span>
            <select
              value={timeValue(setting)}
              onChange={(e) => changeTime(Number(e.target.value))}
              className="tile h-10 rounded-full px-3 text-[15px] font-normal text-ink"
            >
              {REMINDER_TIMES.map((time) => (
                <option key={timeValue(time)} value={timeValue(time)}>
                  {timeLabel(time)}
                </option>
              ))}
            </select>
          </label>
        )}
        {on && (
          <button
            type="button"
            onClick={sendTest}
            disabled={test === "sending"}
            className="flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2 text-left"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium tracking-[-0.2px]">시험 알림 보내기</div>
              <div className="mt-0.5 text-[13px] text-soft" role="status">
                {test === "sent"
                  ? "보냈어요. 몇 초 안에 와요"
                  : test === "failed"
                    ? "보내지 못했어요. 껐다가 다시 켜 보세요"
                    : test === "sending"
                      ? "보내는 중"
                      : "알림이 잘 오는지 지금 확인해요"}
              </div>
            </div>
          </button>
        )}
        {help && <p className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">{help}</p>}
        {!help && setting.enabled && device === "off" && (
          <p className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">
            이 기기에서는 받지 않고 있어요. 켜면 이 기기에서도 알려요.
          </p>
        )}
        {error && (
          <p role="alert" className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
