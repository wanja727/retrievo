"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { track } from "@/lib/analytics";

/**
 * 소개 화면에서 로그인으로 가는 버튼. 어느 자리의 버튼을 눌렀는지 센다 (nudge_clicked의 place: landing_top, landing_hero, landing_bottom).
 * 모양은 className으로 준다: 머리줄의 작은 버튼과 본문의 큰 버튼이 같은 것을 쓴다
 */
export function StartLink({ place, className, children }: { place: string; className: string; children: ReactNode }) {
  return (
    <Link href="/login" onClick={() => track("nudge_clicked", { place })} className={className}>
      {children}
    </Link>
  );
}
