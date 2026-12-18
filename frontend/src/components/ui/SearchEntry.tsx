import Link from "next/link";
import { termsHref, type TermsFrom } from "@/lib/termsLink";
import { SearchIcon } from "./icons";

/**
 * 좁은 화면의 검색 칸. 누르면 찾아보기(/terms)가 열리고 그 입력 칸에 커서가 간다. 넓은 화면에서는 왼쪽 메뉴에 있다 (BottomNav).
 * 아이콘만 두면 그 화면의 목록 안에서 찾는 것으로 읽혀서, 찾아보기의 입력 칸과 같은 모양으로 보여 준다
 */
export function SearchEntry({ from, className = "" }: { from: TermsFrom; className?: string }) {
  return (
    <Link
      href={termsHref(from)}
      className={`tile mx-4 flex h-12 shrink-0 items-center gap-2.5 rounded-full px-4 text-[15px] text-faint active:bg-surface lg:hidden ${className}`}
    >
      <SearchIcon size={18} className="shrink-0 text-muted" />
      <span className="truncate">레슨이나 용어 찾기 · 예: persist가 뭐였지?</span>
    </Link>
  );
}
