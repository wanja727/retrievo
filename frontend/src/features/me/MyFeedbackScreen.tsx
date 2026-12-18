"use client";

import Link from "next/link";
import { useEffect } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { ArrowRightIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { LoginLink } from "@/components/ui/LoginGate";
import { kstDateTime } from "@/lib/admin";
import { api, type MyFeedback } from "@/lib/api";
import { CATEGORY_LABEL, SURFACE_LABEL } from "@/lib/feedback";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";
import { feedbackSeen, isFresh, latestResolved, myStatusLabel } from "@/lib/myFeedback";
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
          <div className="card h-36" />
          <div className="card h-36" />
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
        <ul className="fade-up mx-4 mt-1 mb-10 grid gap-2">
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
 * 위에는 내가 보낸 것(어디에 대한 의견인지, 고른 갈래, 보낸 때, 글, 레슨), 아래 칸에는 운영자가 정한 것(처리 결과와 답변)을 둔다.
 * 어디에 대한 의견인지를 맨 앞에 둔다. 레슨과 상관없는 의견은 갈래가 곧 그것이라 하나만 보인다.
 * 아직 처리하지 않은 의견에는 칸을 만들지 않고 글로만 알린다
 */
function Item({ row, fresh }: { row: MyFeedback; fresh: boolean }) {
  const onApp = row.surface === "APP";
  return (
    <li className="card px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="rounded-full bg-surface px-2.5 py-0.5 text-[13px] font-semibold text-sub">
          {onApp ? CATEGORY_LABEL[row.category] : SURFACE_LABEL[row.surface]}
        </span>
        {!onApp && <span className="text-[13px] text-muted">{CATEGORY_LABEL[row.category]}</span>}
        <span className="ml-auto text-[13px] text-soft tabular-nums">{kstDateTime(row.createdAt)}</span>
      </div>
      <p className="mt-3 text-[15px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">{row.message}</p>
      {row.lessonKey && (
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          <About row={row} lessonKey={row.lessonKey} />
        </p>
      )}
      {row.status === "OPEN" ? (
        <p className="mt-3 text-[13px] font-medium text-muted">{myStatusLabel(row)}</p>
      ) : (
        <div className={`mt-3 rounded-2xl px-4 py-3 ${row.status === "DONE" ? "bg-accent-soft" : "bg-surface"}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
            <span className="font-medium text-muted">운영자 답변</span>
            {fresh && <span className="font-semibold text-accent-ink">새 소식</span>}
          </div>
          <p className={`mt-1 text-[15px] font-semibold ${row.status === "DONE" ? "text-accent-ink" : "text-sub"}`}>{myStatusLabel(row)}</p>
          {row.reply && (
            <p className="mt-1 text-[15px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2">{row.reply}</p>
          )}
        </div>
      )}
    </li>
  );
}
