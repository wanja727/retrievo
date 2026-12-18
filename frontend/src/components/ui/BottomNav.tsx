import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNavLink } from "./AdminNavLink";
import { termsHref, type TermsFrom } from "@/lib/termsLink";
import { FeedbackIcon, SearchIcon } from "./icons";
import { LogoMark } from "./LogoMark";

const items = [
  {
    label: "오늘",
    href: "/",
    icon: (
      <>
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        <path d="M18.5 16v4M16.5 18h4" />
      </>
    ),
  },
  {
    label: "레슨",
    href: "/lessons",
    icon: (
      <>
        <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
        <path d="M5 17a3 3 0 0 1 3-3h11" />
      </>
    ),
  },
  {
    label: "기록",
    href: "/report",
    icon: (
      <>
        <path d="M5 20V11" />
        <path d="M12 20V5" />
        <path d="M19 20v-6" />
      </>
    ),
  },
  {
    label: "나",
    href: "/me",
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
  },
] as const satisfies readonly { label: string; href: string; icon: ReactNode }[];

type Label = (typeof items)[number]["label"];
type Active = Label | "찾아보기" | "의견 보내기" | "관리자";

/** 검색 칸에서 찾아보기로 갔다가 뒤로 갈 곳 */
const FROM: Record<Exclude<Active, "찾아보기">, TermsFrom> = {
  오늘: "today",
  레슨: "lessons",
  기록: "report",
  나: "me",
  "의견 보내기": "me",
  관리자: "admin",
};

const searchBox =
  "tile mb-3 hidden h-11 shrink-0 items-center gap-2.5 rounded-full px-3.5 text-[14px] text-muted hover:bg-surface lg:flex";

/**
 * 화면 아래에 붙는 메뉴. 내용이 목록이라 메뉴를 띄울 이유가 없다: 붙여야 내용이 메뉴 둘레로 비치지 않고 세로 공간도 덜 쓴다.
 * 지금 화면은 옅은 라벤더 알약과 테마 색으로 표시한다 (ADR-023)
 *
 * 넓은 화면(1024px부터)에서는 같은 메뉴가 왼쪽에 세로로 붙는다. 화면을 감싸는 main에 app-wide를 함께 준다 (globals.css).
 * 화면의 맨 앞에 두고 좁은 화면에서는 order로 맨 아래에 보낸다. 넓은 화면에서 Tab이 메뉴부터 가게 하려는 것이다.
 * wideOnly: 좁은 화면에서는 메뉴 없이 뒤로 가기만 있는 화면(찾아보기, 요금제)이 넓은 화면에서만 메뉴를 보인다
 * active가 "관리자"면 네 메뉴는 모두 꺼지고 맨 아래의 관리자 링크가 켜진다 (app/admin/layout.tsx)
 *
 * 넓은 화면에서는 로고 아래에 검색 칸을 둔다 (2026-12-19). 궁금한 말은 레슨을 고를 때만 생기지 않는다.
 * 이미 찾아보기 화면이면 그 화면의 입력 칸(#terms-search)으로 커서를 옮긴다
 *
 * 넓은 화면에서는 맨 아래에 "의견 보내기"를 둔다 (2026-12-19): 어느 화면에서든 한 번에 간다.
 * 좁은 화면의 메뉴는 네 칸 그대로다. 거기서는 오늘 화면의 오른쪽 위에 둔다 (TodayScreen)
 */
export function BottomNav({ active, wideOnly = false }: { active: Active; wideOnly?: boolean }) {
  return (
    <nav
      aria-label="주요 메뉴"
      className={`bottom-bar sticky bottom-0 z-10 order-last shrink-0 grid-cols-4 px-2 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))] lg:fixed lg:inset-y-0 lg:left-0 lg:order-none lg:flex lg:w-[232px] lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r lg:border-line lg:px-3 lg:py-5 ${
        wideOnly ? "hidden" : "grid"
      }`}
    >
      <Link href="/" className="mb-3 hidden h-11 shrink-0 items-center gap-2.5 px-3 text-[17px] font-semibold tracking-[-0.3px] lg:flex">
        <LogoMark className="h-7 rounded-lg" />
        Retrievo
      </Link>
      {active === "찾아보기" ? (
        <a href="#terms-search" className={searchBox}>
          <SearchIcon size={17} className="shrink-0" />
          레슨이나 용어 찾기
        </a>
      ) : (
        <Link href={termsHref(FROM[active])} className={searchBox}>
          <SearchIcon size={17} className="shrink-0" />
          레슨이나 용어 찾기
        </Link>
      )}
      {items.map((item) => {
        const current = item.label === active;
        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`flex h-[52px] flex-col items-center justify-center gap-0.5 text-[11px] lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-[15px] lg:transition-colors ${
              current ? "font-semibold text-accent-ink lg:bg-accent-soft" : "font-medium text-soft lg:hover:bg-surface"
            }`}
          >
            <span
              className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors lg:size-auto lg:bg-transparent ${
                current ? "bg-accent-soft" : ""
              }`}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={current ? 2 : 1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {item.icon}
              </svg>
            </span>
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/me/feedback/new"
        aria-current={active === "의견 보내기" ? "page" : undefined}
        className={`mt-auto hidden h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors lg:flex ${
          active === "의견 보내기" ? "bg-accent-soft font-semibold text-accent-ink" : "font-medium text-soft hover:bg-surface"
        }`}
      >
        <FeedbackIcon size={21} strokeWidth={active === "의견 보내기" ? 2 : 1.7} />
        의견 보내기
      </Link>
      <AdminNavLink current={active === "관리자"} />
    </nav>
  );
}
