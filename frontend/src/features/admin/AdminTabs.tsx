"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "지표", href: "/admin" },
  { label: "의견", href: "/admin/feedback" },
  { label: "콘텐츠", href: "/admin/content" },
  { label: "테스트", href: "/admin/test" },
] as const;

/** 관리자 화면들 사이를 오가는 윗줄. 넓은 화면에서는 왼쪽의 주요 메뉴로 앱에 돌아가므로 "앱으로 돌아가기"를 숨긴다. 지표, 의견, 콘텐츠, 테스트 화면이 같이 쓴다 (app/admin/layout.tsx) */
export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="관리자 메뉴" className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-1 px-8">
        <span className="mr-4 text-[15px] font-semibold tracking-[-0.2px]">관리자</span>
        {TABS.map((tab) => {
          const current = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={current ? "page" : undefined}
              className={`flex h-9 items-center rounded-full px-4 text-[15px] transition-colors ${
                current ? "bg-accent-soft font-semibold text-accent-ink" : "font-medium text-soft hover:bg-surface"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
        <Link
          href="/"
          className="ml-auto flex h-9 items-center rounded-full px-4 text-[15px] font-medium text-soft transition-colors hover:bg-surface lg:hidden"
        >
          앱으로 돌아가기
        </Link>
      </div>
    </nav>
  );
}
