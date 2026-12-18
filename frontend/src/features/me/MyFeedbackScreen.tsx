"use client";

import Link from "next/link";
import { useEffect } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { LoginLink } from "@/components/ui/LoginGate";
import { kstDateTime } from "@/lib/admin";
import { api, type MyFeedback } from "@/lib/api";
import { CATEGORY_LABEL, SURFACE_LABEL } from "@/lib/feedback";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";
import { answerLabel, feedbackSeen, isFresh, latestResolved, resultLabel } from "@/lib/myFeedback";
import { currentSession } from "@/lib/session";
import { useRemote } from "@/lib/useRemote";

/** 로그인하지 않았으면 null. 새 답 표시는 화면을 연 순간을 기준으로 정해서, 보는 동안 사라지지 않게 한다 */
const fetchMine = async () => {
  if (!(await currentSession())) return null;
  return { rows: await api.myFeedback(), seen: feedbackSeen.read() };
};

/**
 * 내가 보낸 의견 (/me/feedback, 2026-12-18). 의견마다 반영했는지와 운영자의 한 줄 답을 본다.
 * 주고받는 대화가 아니다: 답에 다시 답하는 칸은 없고, 더 할 말은 새 의견으로 보낸다.
 * 상태는 라벤더와 회색으로만 나타낸다. 민트와 산호는 맞고 틀림에만 쓴다
 */
export function MyFeedbackScreen() {
  const [state, retry] = useRemote(fetchMine);
  const data = state.status === "ready" ? state.data : null;

  useEffect(() => {
    if (data) feedbackSeen.set(latestResolved(data.rows));
  }, [data]);

  if (state.status === "error") {
    return <LoadError what="보낸 의견을" message={state.message} onRetry={retry} />;
  }

  return (
    <main className="app-frame app-wide narrow">
      <BottomNav active="나" wideOnly />
      <header className="flex h-14 shrink-0 items-center px-3">
        <Link href="/me" aria-label="뒤로" className="flex size-11 items-center justify-center rounded-full text-sub">
          <ArrowRightIcon size={18} className="rotate-180" />
        </Link>
        <h1 className="ml-1 text-[17px] font-semibold tracking-[-0.3px]">내가 보낸 의견</h1>
        {data && (
          <Link href="/me/feedback/new" className="ml-auto flex h-11 items-center px-3 text-[15px] font-medium text-accent-ink">
            의견 보내기
          </Link>
        )}
      </header>

      {state.status === "loading" ? (
        <div aria-busy="true" aria-label="불러오는 중" className="mx-4 mt-1 grid gap-2">
          <div className="card h-28" />
          <div className="card h-28" />
        </div>
      ) : !data ? (
        <section className="card mx-4 mt-1 px-5 py-6">
          <p className="text-[15px] leading-relaxed text-sub">로그인하면 보낸 의견과 그 결과를 볼 수 있어요.</p>
          <LoginLink place="guest_feedback" className="mt-4" />
        </section>
      ) : data.rows.length === 0 ? (
        <p className="card mx-4 mt-1 px-5 py-8 text-center text-[15px] leading-relaxed text-muted">
          아직 보낸 의견이 없어요.
          <br />
          위의 &quot;의견 보내기&quot;나 레슨과 문제 아래의 버튼으로 알려 주세요.
        </p>
      ) : (
        <ul className="fade-up mx-4 mt-1 mb-10 grid grid-cols-1 gap-2">
          {data.rows.map((row) => (
            <Item key={row.id} row={row} fresh={isFresh(row, data.seen)} />
          ))}
        </ul>
      )}
    </main>
  );
}

/** 어느 레슨의 어느 질문에 대한 의견인지 */
function About({ row, lessonKey }: { row: MyFeedback; lessonKey: string }) {
  const onLesson = row.surface === "LESSON" || row.surface === "LESSON_QUIZ";
  const slug = lessonKey.slice(lessonKey.indexOf("/") + 1);
  return (
    <>
      {row.lessonTitle ? (
        <Link href={appLessonHref(slug, asLessonSection(row.section))} className="underline underline-offset-2">
          {row.lessonTitle}
        </Link>
      ) : (
        slug
      )}
      {!onLesson && row.targetText && <span className="mt-0.5 line-clamp-2 block text-soft">{row.targetText.replaceAll("`", "")}</span>}
    </>
  );
}

/**
 * 의견 하나. 접힌 채로 어디에 대한 의견인지와 고른 갈래, 답변이 왔는지, 레슨 이름, 글의 첫 줄만 보이고 누르면 펼쳐진다.
 * 새로 처리한 의견은 펼친 채로 시작한다: 답을 보러 온 사람이 한 번 더 누르지 않게 한다.
 * 펼치면 무엇에 대한 의견인지, 고른 갈래, 내가 적은 글, 운영자가 정한 것(처리 결과와 답변)을 차례로 둔다.
 * 갈래를 고르지 않은 의견(OTHER)에는 갈래를 적지 않는다: 고르지 않았다는 것은 보낸 사람에게 쓸모가 없다
 */
function Item({ row, fresh }: { row: MyFeedback; fresh: boolean }) {
  const onApp = row.surface === "APP";
  const answered = row.status !== "OPEN";
  const chosen = !onApp && row.category !== "OTHER" ? CATEGORY_LABEL[row.category] : null;
  return (
    <li>
      <details open={fresh} className="card group overflow-hidden">
        <summary className="cursor-pointer list-none px-5 py-4 [&::-webkit-details-marker]:hidden">
          <div className="flex items-start gap-1.5 text-[13px]">
            {/* 좁은 폰에서 한 줄에 다 들어가지 않으면 갈래가 이름 아래 줄로 내려간다 */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-sub">
                {onApp ? CATEGORY_LABEL[row.category] : SURFACE_LABEL[row.surface]}
              </span>
              {chosen && <span className="font-medium text-sub group-open:hidden">{chosen}</span>}
              {fresh && <span className="font-semibold text-accent-ink">새 소식</span>}
            </div>
            <span className={`shrink-0 py-0.5 font-semibold ${answered ? "text-accent-ink" : "text-muted"}`}>{answerLabel(row)}</span>
            <ChevronDownIcon size={16} className="mt-1 shrink-0 text-soft transition-transform duration-150 group-open:rotate-180" />
          </div>
          <div className="mt-2.5 group-open:hidden">
            {row.lessonTitle && <p className="truncate text-[13px] text-muted">{row.lessonTitle}</p>}
            <p className="mt-0.5 truncate text-[15px] leading-relaxed">{row.message}</p>
          </div>
        </summary>
        <div className="px-5 pb-4">
          {row.lessonKey && (
            <p className="mb-3 text-[13px] leading-relaxed text-muted">
              <About row={row} lessonKey={row.lessonKey} />
            </p>
          )}
          {chosen && <p className="mb-0.5 text-[13px] font-semibold text-sub">{chosen}</p>}
          <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">{row.message}</p>
          <p className="mt-1.5 text-[13px] text-soft tabular-nums">{kstDateTime(row.createdAt)}</p>
          {answered && (
            <div className={`mt-3 rounded-2xl px-4 py-3 ${row.status === "DONE" ? "bg-accent-soft" : "bg-surface"}`}>
              <p className="text-[13px] font-medium text-muted">운영자 답변</p>
              <p className={`mt-1 text-[15px] font-semibold ${row.status === "DONE" ? "text-accent-ink" : "text-sub"}`}>{resultLabel(row)}</p>
              {row.reply && (
                <p className="mt-1 text-[15px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2">{row.reply}</p>
              )}
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
