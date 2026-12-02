"use client";

import { useEffect } from "react";
import { analyticsEnabled, browserExcluded, isPrivatePath, startAnalytics, track } from "@/lib/analytics";
import { apiMode } from "@/lib/api";
import { serviceDate } from "@/lib/schedule";

const MEMBER_SEEN = "retrievo.analytics.member";

/**
 * 방문 통계를 켠다 (lib/analytics.ts). 아무것도 그리지 않는다.
 * 로그인한 사람이면 탭마다 한 번 member_session_started를 보낸다: 가입 깔때기의 마지막 단계다.
 * 회원번호와 닉네임은 보내지 않고, 오늘 가입했는지만 보낸다
 */
export function Analytics() {
  useEffect(() => {
    if (apiMode !== "http" || !analyticsEnabled() || isPrivatePath(window.location.pathname) || browserExcluded()) return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    idle(() => {
      startAnalytics();
      if (sessionStorage.getItem(MEMBER_SEEN)) return;
      fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
        .then((res) => (res.ok ? (res.json() as Promise<{ joinedOn?: string }>) : null))
        .then((me) => {
          if (!me) return;
          sessionStorage.setItem(MEMBER_SEEN, "1");
          track("member_session_started", { joined_today: me.joinedOn === serviceDate() });
        })
        .catch(() => {});
    });
  }, []);
  return null;
}
