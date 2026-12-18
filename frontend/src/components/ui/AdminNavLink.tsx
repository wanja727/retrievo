"use client";

import Link from "next/link";
import { browserExcluded } from "@/lib/analytics";
import { apiMode } from "@/lib/api";
import { useClientValue } from "@/lib/useRemote";

/**
 * 왼쪽 메뉴 맨 아래의 "관리자". 넓은 화면에서만, 운영자의 브라우저에서만 보인다.
 * 운영자의 브라우저인지는 관리자 화면을 한 번이라도 연 적이 있는지로 안다 (lib/analytics.ts의 excludeThisBrowser).
 * 그래서 보통 사용자의 화면은 관리자인지 묻는 요청을 보내지 않고, 이런 메뉴가 있다는 것도 드러나지 않는다.
 * 새 브라우저에서는 주소창에 /admin을 한 번 쳐서 열면 그 뒤로 보인다.
 * 이것은 길 안내일 뿐이다. 화면과 데이터는 proxy.ts와 백엔드가 따로 막는다. 목 API로 개발할 때는 늘 보인다
 */
export function AdminNavLink({ current = false }: { current?: boolean }) {
  const show = useClientValue(() => apiMode === "mock" || browserExcluded(), false);
  if (!show) return null;
  return (
    <Link
      href="/admin"
      aria-current={current ? "page" : undefined}
      className={`hidden h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors lg:flex ${
        current ? "bg-accent-soft font-semibold text-accent-ink" : "font-medium text-soft hover:bg-surface"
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
        <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
        <circle cx="16" cy="6" r="2" />
        <circle cx="10" cy="12" r="2" />
        <circle cx="18" cy="18" r="2" />
      </svg>
      관리자
    </Link>
  );
}
