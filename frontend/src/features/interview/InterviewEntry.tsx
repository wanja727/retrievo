import Link from "next/link";
import { ArrowRightIcon, MicIcon } from "@/components/ui/icons";

/**
 * 면접 대비 연습으로 들어가는 줄. 카드 복습의 줄(CardsEntry) 아래에 같은 모양으로 둔다. 배운 레슨이 있을 때만 보인다.
 * 오늘 할 일이 아니라 틈날 때 하는 연습이라 주 버튼이 아니라 작은 줄이다
 */
export function InterviewEntry({ className = "" }: { className?: string }) {
  return (
    <Link href="/interview" className={`card fade-up mx-4 flex min-h-[62px] items-center gap-3 px-4 py-3 ${className}`}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true">
        <MicIcon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold tracking-[-0.2px]">면접처럼 말로 답해 보기</span>
        <span className="mt-0.5 block text-[13px] text-muted">배운 질문에 답하면 AI가 채점해요</span>
      </span>
      <ArrowRightIcon size={16} className="shrink-0 text-faint" />
    </Link>
  );
}
