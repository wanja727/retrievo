import Link from "next/link";
import { ArrowRightIcon, CardsIcon } from "@/components/ui/icons";

/**
 * 카드 복습으로 들어가는 줄. 오늘 화면과 레슨 목록에 둔다. 배운 레슨이 있을 때만 보인다.
 * 오늘 할 일(복습과 새 레슨)이 먼저라서 주 버튼이 아니라 작은 줄로 둔다
 */
export function CardsEntry({ className = "" }: { className?: string }) {
  return (
    <Link href="/cards" className={`card fade-up mx-4 flex min-h-[62px] items-center gap-3 px-4 py-3 ${className}`}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true">
        <CardsIcon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold tracking-[-0.2px]">카드로 빠르게 복습하기</span>
        <span className="mt-0.5 block text-[13px] text-muted">배운 질문을 한 장씩 넘겨 봐요</span>
      </span>
      <ArrowRightIcon size={16} className="shrink-0 text-faint" />
    </Link>
  );
}
