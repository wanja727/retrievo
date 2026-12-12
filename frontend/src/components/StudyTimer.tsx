"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { isStudyPath, newClock, take, tick, touch } from "@/lib/studyClock";

/** 쌓인 시간을 서버에 보내는 간격 */
const SEND_EVERY_MS = 30_000;

/**
 * 학습한 시간을 재서 서버에 쌓는다 (lib/studyClock.ts). 아무것도 그리지 않는다.
 * 레슨 본문, 복습, 카드 복습, 면접 대비가 보이고 조작이 이어지는 동안만 센다.
 * 30초마다, 그리고 화면을 가리거나 떠날 때 보낸다. 로그인하지 않은 사람(401)의 것은 보내지 않고 그만둔다.
 * 보내지 못한 시간은 다음에 함께 보낸다. 끝내 못 보내면 그만큼 빠질 뿐이다
 */
export function StudyTimer() {
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let clock = newClock(Date.now());
    let stopped = false;
    let sending = false;
    const counting = () => !stopped && document.visibilityState === "visible" && isStudyPath(path.current);

    const send = () => {
      if (stopped || sending) return;
      const taken = take(clock);
      if (taken.seconds === 0) return;
      clock = taken.clock;
      sending = true;
      api
        .addStudyTime(taken.seconds)
        .catch((e: unknown) => {
          if (e instanceof ApiError && e.status === 401) stopped = true;
          // 그 밖의 실패(연결 끊김, 서버가 깨어나는 중)는 되돌려 두고 다음에 함께 보낸다
          else clock = { ...clock, pending: clock.pending + taken.seconds * 1000 };
        })
        .finally(() => {
          sending = false;
        });
    };

    const onTick = () => {
      clock = tick(clock, Date.now(), counting());
    };
    const onActive = () => {
      clock = touch(clock, Date.now());
    };
    const onHide = () => {
      onTick();
      if (document.visibilityState === "hidden") send();
    };

    const ticker = window.setInterval(onTick, 1000);
    const sender = window.setInterval(send, SEND_EVERY_MS);
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const name of events) window.addEventListener(name, onActive, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", send);
    return () => {
      window.clearInterval(ticker);
      window.clearInterval(sender);
      for (const name of events) window.removeEventListener(name, onActive, { capture: true });
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", send);
      send();
    };
  }, []);

  return null;
}
