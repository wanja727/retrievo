"use client";

import { useEffect, type ReactNode } from "react";
import { TodayScreen } from "@/features/today/TodayScreen";
import { memberHint } from "@/lib/memberHint";
import { currentSession } from "@/lib/session";
import { useClientValue, useRemote } from "@/lib/useRemote";

/**
 * 첫 화면(/)의 갈림길. 로그인하지 않은 사람에게는 소개 화면(children)을, 로그인한 사람에게는 오늘 화면을 보인다.
 *
 * 서버가 만드는 HTML에는 늘 소개 화면이 들어 있다. 검색엔진과 처음 온 사람이 읽는 것이 그것이고, 페이지를 정적으로 둘 수 있다.
 * 로그인했는지는 브라우저에서 서버에 물어야 알 수 있어서(lib/session.ts), 답이 오기 전에는 이 브라우저에 남긴 표시로 정한다
 * (lib/memberHint.ts):
 * - 표시가 없으면 소개 화면을 그대로 둔다. 처음 온 사람은 기다리지 않는다
 * - 표시가 있으면 빈 틀을 보인다. 로그인한 사람에게 소개 화면이 잠깐 비치지 않게 한다. 하이드레이션 전에는
 *   layout.tsx의 인라인 스크립트와 globals.css(data-member)가 같은 일을 한다
 * 답이 오면 그 답을 따른다. 묻다가 실패하면 표시를 믿는다: 오늘 화면이 "다시 불러오기"를 보여 준다.
 */
export function HomeSwitch({ children }: { children: ReactNode }) {
  const [state] = useRemote(currentSession);
  const hinted = useClientValue(memberHint.read, false);
  const member = state.status === "ready" ? state.data !== null : state.status === "error" ? hinted : null;

  useEffect(() => {
    // 표시가 남아 있었지만 로그인하지 않은 사람이면 가려 둔 소개 화면을 다시 보인다
    if (member === false) delete document.documentElement.dataset.member;
  }, [member]);

  if (member === true) return <TodayScreen />;
  if (member === null && hinted) return <main className="app-frame app-wide" aria-busy="true" />;
  return children;
}
