import Link from "next/link";
import { termsHref, type TermsFrom } from "@/lib/termsLink";
import { SearchIcon } from "./icons";

/**
 * 좁은 화면의 검색 칸. 누르면 찾아보기(/terms)가 열리고 그 입력 칸에 커서가 간다. 넓은 화면에서는 왼쪽 메뉴의 "찾아보기"로 간다 (BottomNav).
 * 가는 회색 선에 옅은 글자로는 카드 사이에서 눈에 띄지 않아서, 라벤더 선과 아이콘의 둥근 면으로 또렷하게 한다 (2026-12-19, 후보 그림에서 고름)
 */
export function SearchEntry({ from, className = "" }: { from: TermsFrom; className?: string }) {
  return (
    <Link
      href={termsHref(from)}
      className={`mx-4 flex h-14 shrink-0 items-center gap-3 rounded-full border-[1.5px] border-memory-2 bg-white pr-1.5 pl-5 text-[15px] text-sub active:bg-surface lg:hidden ${className}`}
    >
      <span className="min-w-0 flex-1 truncate">궁금한 용어나 레슨 찾기</span>
      <span className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
        <SearchIcon size={19} strokeWidth={2} />
      </span>
    </Link>
  );
}
