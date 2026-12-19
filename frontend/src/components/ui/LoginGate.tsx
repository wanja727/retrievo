"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { track } from "@/lib/analytics";
import { TextButton } from "./buttons";

/** 로그인으로 가는 주 버튼. 어느 화면에서 눌렀는지 센다 (nudge_clicked) */
export function LoginLink({ place, className = "" }: { place: string; className?: string }) {
  return (
    <Link
      href="/login"
      onClick={() => track("nudge_clicked", { place })}
      className={`btn-primary flex h-14 w-full items-center justify-center rounded-full text-[17px] font-semibold text-white transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${className}`}
    >
      로그인하기
    </Link>
  );
}

/**
 * 로그인하지 않은 사람에게 보이는 가림 (2026-12-10). 로그인해야 채워지는 화면(오늘, 기록)을 예시 데이터로 그대로 그리고,
 * 회색으로 흐리게 한 뒤 그 위에 로그인 안내를 얹는다. 메뉴는 가리지 않아서 다른 화면으로 옮겨 다닐 수 있다.
 * - 번짐(blur)은 쓰지 않는다 (docs/design.md "면과 선"). 색을 빼고 옅게만 한다
 * - 가린 화면은 누를 수 없고(inert) 화면 낭독기도 읽지 않는다. 예시 숫자를 내 기록으로 읽지 않게 한다
 * - 안내는 화면을 내려도 따라온다 (sticky)
 */
export function LoginGate({
  place,
  note,
  browse = false,
  children,
}: {
  /** 방문 통계에 남길 자리 이름 */
  place: string;
  /** 로그인하면 이 화면에서 무엇을 얻는지 한두 문장 */
  note: string;
  /** 로그인 없이 볼 수 있는 레슨 목록으로 가는 길을 함께 보인다 */
  browse?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-cols-1 *:col-start-1 *:row-start-1">
      <div inert aria-hidden="true" className="flex min-w-0 flex-col opacity-40 grayscale select-none">
        {children}
      </div>
      <section
        aria-labelledby="login-gate-title"
        className={`card fade-up sticky top-[18dvh] z-[1] mx-auto mt-12 mb-10 w-[calc(100%-48px)] max-w-[360px] self-start px-6 pt-6 text-center ${
          browse ? "pb-2" : "pb-6"
        }`}
      >
        <h2 id="login-gate-title" className="text-[20px] font-semibold tracking-[-0.4px]">
          로그인하면 쓸 수 있어요
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-balance text-sub">{note}</p>
        <p className="mt-1 text-[13px] text-soft">뒤에 보이는 화면은 예시예요.</p>
        <LoginLink place={place} className="mt-5" />
        {browse && <TextButton href="/lessons">로그인 없이 레슨 둘러보기</TextButton>}
      </section>
    </div>
  );
}
