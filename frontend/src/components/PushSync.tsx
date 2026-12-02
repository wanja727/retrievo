"use client";

import { useEffect } from "react";
import { syncDevice } from "@/lib/push";

/**
 * 알림을 켜 둔 브라우저의 구독을 지금 로그인한 사용자의 것으로 맞춘다 (lib/push.ts의 syncDevice). 아무것도 그리지 않는다.
 * 알림 권한을 준 적이 없는 브라우저에서는 아무 요청도 보내지 않는다
 */
export function PushSync() {
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    idle(() => {
      syncDevice().catch(() => {});
    });
  }, []);
  return null;
}
