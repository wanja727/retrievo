import Link from "next/link";
import { TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { WeakQuestion } from "@/lib/api";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";

/** 오늘 화면에 보여 주는 질문 수. 서버는 5개까지 주지만 오늘 화면은 짧아야 한다 */
const SHOWN = 3;

/**
 * 자주 놓치는 질문: 최근 30일의 복습에서 놓친 질문을 많이 놓친 것부터. 누르면 레슨의 그 구간으로 간다.
 * 처음에는 기록 화면에 있었다. 다시 볼 곳은 날마다 여는 화면에 있어야 손이 가서 오늘 화면의 최근 기억률 아래로 옮겼다 (2026-12-12 사용자 의견).
 * 기억률이 왜 그 값인지를 바로 아래에서 질문으로 보여 주는 자리다. 놓친 질문이 없으면 카드를 그리지 않는다.
 * 놓친 횟수만 말한다. 틀렸다는 판정이 아니라 다시 볼 곳의 목록이라 산호색을 쓰지 않는다
 */
export function WeakQuestions({ questions }: { questions: WeakQuestion[] }) {
  if (questions.length === 0) return null;
  return (
    <section className="card fade-up mx-4 mt-2 px-5 pt-4 pb-1" style={{ animationDelay: "175ms" }} aria-labelledby="weak-title">
      <h2 id="weak-title" className="text-[15px] font-semibold tracking-[-0.2px]">
        자주 놓치는 질문
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">최근 30일의 복습에서 놓친 질문이에요. 누르면 레슨의 그 부분을 다시 읽어요.</p>
      <ul className="mt-1.5 divide-y divide-line">
        {questions.slice(0, SHOWN).map((q) => (
          <li key={q.coreQuestionId}>
            <Link href={appLessonHref(q.lessonKey, asLessonSection(q.anchor))} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 active:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-snug font-medium tracking-[-0.2px]">{q.text}</span>
                <span className="mt-1 block text-[13px] text-muted">
                  {q.lessonTitle}에서 {q.total}번 가운데 <b className="font-semibold text-ink">{q.misses}번</b> 놓쳤어요
                </span>
              </span>
              <ArrowRightIcon size={16} className="shrink-0 text-faint" />
            </Link>
          </li>
        ))}
      </ul>
      <TextButton href="/cards?deck=missed" className="text-accent-ink">
        놓친 질문만 카드로 넘겨 보기
      </TextButton>
    </section>
  );
}
