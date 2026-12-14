import Link from "next/link";
import { ArrowRightIcon, MicIcon } from "@/components/ui/icons";

/**
 * 면접 대비 연습을 열어 두었는지. 완성도를 올릴 때까지 들어가는 길을 숨긴다 (2026-12-14, docs/roadmap.md "면접 대비").
 * 숨기는 것은 오늘 화면과 레슨 목록의 줄뿐이다. 화면(/interview)과 서버의 채점은 그대로 두어서 주소로는 열리고,
 * 관리자의 화면 점검 목록(lib/testScreens.ts)에서 계속 확인할 수 있다. 다시 열 때는 true로 바꾸고
 * 소개 화면(features/landing)의 "추가 예정" 표시와 뺀 원칙, 자주 묻는 질문을 되돌린다
 */
export const INTERVIEW_OPEN = false;

/**
 * 면접 대비 연습으로 들어가는 줄. 카드 복습의 줄(CardsEntry) 아래에 같은 모양으로 둔다. 배운 레슨이 있을 때만 보인다.
 * 오늘 할 일이 아니라 틈날 때 하는 연습이라 주 버튼이 아니라 작은 줄이다
 */
export function InterviewEntry({ className = "" }: { className?: string }) {
  if (!INTERVIEW_OPEN) return null;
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
