"use client";

import { RecordChip } from "@/components/ui/Record";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { FeedbackAccess } from "@/components/ui/Feedback";
import { CloseIcon } from "@/components/ui/icons";
import { LogoMark } from "@/components/ui/LogoMark";
import { SessionTopBar } from "@/components/ui/SessionTopBar";
import { newReadDepths, track } from "@/lib/analytics";
import { api, type LessonSummary, type QuestionView } from "@/lib/api";
import type { SectionMark } from "@/lib/lessonData";
import { dismissGuestNudge, guestLessonCount, recordGuestLesson, shouldNudge } from "@/lib/guestLessons";
import { guestResume, parseDoneParam } from "@/lib/guestResume";
import { loginProviderNames } from "@/lib/loginProviders";
import { asLessonSection, isDueToday, lessonProgress, nextCheckLabel, type LessonProgress } from "@/lib/lessonProgress";
import { reviewsLesson } from "@/lib/plan";
import { serviceDate } from "@/lib/schedule";
import { useClientValue, useRemote } from "@/lib/useRemote";
import { ReminderOfferText, useReminderOffer } from "../reminder/ReminderOffer";
import { RetrySolve, type RetrySummary } from "../solve/RetrySolve";
import { SelectionFeedback } from "./SelectionFeedback";

type Phase = "intro" | "solve" | "done";

/** 레슨 화면이 알아낸 것: 로그인했는지, 이 레슨의 문제 */
interface LessonState {
  member: boolean;
  lesson: LessonSummary | null;
  questions: QuestionView[];
  /** 이미 배운 레슨이면 다시 풀어도 연습이다 */
  learned: boolean;
}

const LessonContext = createContext<{ load: ReturnType<typeof useLessonLoad>[0]; start: () => void } | null>(null);

function useLessonLoad(slug: string) {
  const fetchState = useCallback(async (): Promise<LessonState> => {
    // 레슨 목록과 문제는 로그인하지 않아도 받는다. 로그인했는지는 화면 아래 버튼을 고르는 데만 쓴다
    const [me, lessons] = await Promise.all([api.session(), api.lessons()]);
    const lesson = lessons.find((l) => l.key === slug) ?? null;
    const [questions, concepts] = await Promise.all([
      lesson && lesson.questionCount > 0 ? api.lessonQuestions(lesson.id) : Promise.resolve([]),
      me && lesson ? api.concepts() : Promise.resolve([]),
    ]);
    const learned = !!lesson && concepts.some((c) => c.lessonId === lesson.id && c.stage >= 1);
    return { member: me !== null, lesson, questions, learned };
  }, [slug]);
  return useRemote(fetchState);
}

/**
 * 레슨 하나 (/lessons/[slug]). 본문은 서버가 그린 HTML(children)이고, 이 화면은 그 위에서 문제 풀기를 맡는다.
 *
 * - 로그인한 사람: 지금까지처럼 기록되는 레슨 흐름이다. 배운 날에 푸는 문제(핵심 질문마다 하나)를 모두 맞힐 때까지 묻고,
 *   맞힌 핵심 질문은 다음 날부터 복습에서 다시 묻는다 (ADR-027). 이미 배운 레슨은 다시 풀어도 연습으로만 남는다.
 *   화면 아래 바에 닫기와 문제 풀기가 있고, 아래로 읽는 동안 숨는다.
 * - 로그인하지 않은 사람(검색에서 온 사람): 본문 끝의 "문제로 확인하기"로 배운 날 문제를 풀어 본다.
 *   채점만 하고 저장하지 않는다 (POST /api/try/answers). 다 풀면 로그인을 권한다.
 *
 * at(q3 같은 구역)이 주소에 있으면 그 자리로 스크롤한다. 찾아보기에서 레슨으로 올 때 쓴다.
 */
export function LessonScreen({
  slug,
  marks,
  children,
}: {
  slug: string;
  marks: SectionMark[];
  children: ReactNode;
}) {
  const [load] = useLessonLoad(slug);
  const [phaseState, setPhase] = useState<Phase>("intro");
  const [round, setRound] = useState(0);
  const [summary, setSummary] = useState<RetrySummary | null>(null);
  const [where, setWhere] = useState("");
  const [barHidden, setBarHidden] = useState(false);
  const progressRef = useRef<HTMLSpanElement>(null);
  // 방문 통계에 이미 보낸 읽기 깊이. 레슨을 한 번 여는 동안 깊이마다 한 번만 보낸다
  const readSent = useRef(new Set<number>());
  const ready = load.status === "ready" ? load.data : null;
  const member = ready?.member ?? false;
  const phase = phaseState;
  // 로그인하지 않은 사람에게 가입을 권하는 띠를 보인다. 본문은 가리지 않는다.
  // 첫 레슨에서는 절반을 읽은 뒤에, 두 번째 레슨부터는 열자마자 보인다 (lib/guestLessons.ts)
  const [nudgeClosed, setNudgeClosed] = useState(false);
  const [readHalf, setReadHalf] = useState(false);
  const guest = ready !== null && !ready.member;
  const seenCount = useClientValue(() => guestLessonCount(slug), 0);
  const nudge = guest && !nudgeClosed && shouldNudge(seenCount, readHalf);
  const nudgePlace = seenCount >= 2 ? "second_lesson" : "first_lesson";
  useEffect(() => {
    if (!guest) return;
    recordGuestLesson(slug);
    // 여기서 로그인하러 가면 이 레슨으로 돌아오게 적어 둔다 (components/GuestResume.tsx)
    guestResume.reading(slug);
  }, [guest, slug]);
  // 로그인하지 않고 푼 결과를 방금 이어받고 돌아왔으면(?done=3-2) 완료 화면에서 시작한다
  const carriedRaw = useClientValue(() => new URLSearchParams(window.location.search).get("done") ?? "", "");
  const [carriedUsed, setCarriedUsed] = useState(false);
  const carried = !carriedUsed && phaseState === "intro" ? parseDoneParam(carriedRaw) : null;
  useEffect(() => {
    if (nudge) track("nudge_shown", { place: nudgePlace, lessons: seenCount });
  }, [nudge, nudgePlace, seenCount]);

  // ?at=q3: 본문의 그 구역에서 시작한다. 주소는 서버가 그린 정적 페이지라 브라우저에서 읽는다
  useEffect(() => {
    const at = asLessonSection(new URLSearchParams(window.location.search).get("at"));
    if (at) document.getElementById(at)?.scrollIntoView();
  }, []);

  // 진행 표시와 하단 바: 아래로 읽는 동안에는 하단 바를 숨기고, 위로 올리거나 처음과 끝에 닿으면 다시 보인다
  useEffect(() => {
    if (phase !== "intro") return;
    let lastY = window.scrollY;
    const update = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressRef.current) progressRef.current.style.width = `${max > 0 ? Math.min(100, (y / max) * 100) : 0}%`;
      if (max > 0 && y / max >= 0.5) setReadHalf(true);
      for (const depth of newReadDepths(y, max, readSent.current)) {
        readSent.current.add(depth);
        track("lesson_read", { lesson: slug, depth });
      }
      let label = "";
      for (const m of marks) {
        const el = document.getElementById(m.id);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) label = m.label;
      }
      setWhere(label);
      const dir = y > lastY + 6 ? "down" : y < lastY - 6 ? "up" : "";
      if (dir) lastY = y;
      if (y < 40 || max - y < 160) setBarHidden(false);
      else if (dir) setBarHidden(dir === "down");
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [marks, phase, slug]);

  const start = useCallback(() => {
    track(member ? "lesson_quiz_started" : "try_started", { lesson: slug });
    if (!member) guestResume.restarted(slug);
    setCarriedUsed(true);
    setRound((r) => r + 1);
    setSummary(null);
    setPhase("solve");
    window.scrollTo(0, 0);
  }, [member, slug]);

  const backToLesson = () => {
    setPhase("intro");
    // 본문의 끝(문제로 확인하기)에서 떠났으니 그 자리로 돌아간다
    requestAnimationFrame(() => document.getElementById("check")?.scrollIntoView());
  };

  if (carried && ready?.member && ready.lesson) {
    return <LessonDone lessonId={ready.lesson.id} summary={carried} onAgain={start} carried />;
  }

  if (phase === "done" && summary && ready?.lesson) {
    return ready.member ? (
      <LessonDone lessonId={ready.lesson.id} summary={summary} onAgain={start} />
    ) : (
      <TryDone summary={summary} onBack={backToLesson} />
    );
  }

  if (phase === "solve" && ready?.lesson) {
    return (
      <RetrySolve
        key={round}
        questions={ready.questions}
        context={`${ready.lesson.unit} ${ready.lesson.title}`}
        mode="LESSON"
        guest={!ready.member}
        topBar={(solved, total) =>
          ready.member ? (
            <SessionTopBar title={`${solved} / ${total} 맞힘`} current={solved} total={total} closeHref="/lessons" />
          ) : (
            <SessionTopBar title={`${solved} / ${total} 맞힘`} current={solved} total={total} onClose={backToLesson} />
          )
        }
        finishLabel="마치기"
        onAttempt={ready.member ? undefined : (id, selected) => guestResume.attempt(slug, id, selected)}
        onFinish={(done) => {
          if (!ready.member) guestResume.done(slug, done);
          track(ready.member ? "lesson_completed" : "try_completed", {
            lesson: slug,
            questions: done.total,
            first_correct: done.firstCorrect,
          });
          setSummary(done);
          setPhase("done");
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const count = ready?.questions.length ?? 0;
  return (
    <LessonContext.Provider value={{ load, start }}>
      <main className={`relative min-h-dvh w-full bg-white ${member ? "pb-20" : nudge ? "pb-24" : ""}`}>
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[3px]" aria-hidden="true">
          <span ref={progressRef} className="block h-full w-0 rounded-r-[3px] bg-accent" />
        </div>
        {where && (
          <div className="pointer-events-none fixed top-3 right-3 z-20 rounded-full border border-line bg-white px-[11px] py-[3px] text-[12.5px] font-semibold text-muted">
            {where}
          </div>
        )}
        <LessonHeader member={member} />
        {/* 본문의 "의견 보내기"는 로그인한 사람에게만 보인다 */}
        <FeedbackAccess on={member}>{children}</FeedbackAccess>
        {/* 본문의 글을 끌어서 고르면 그 글을 인용해 의견을 보낸다 */}
        {member && <SelectionFeedback slug={slug} />}
        {member && (
          <div
            className={`bottom-bar fixed inset-x-0 bottom-0 z-10 px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] transition-transform duration-200 ease-out motion-reduce:transition-none ${
              barHidden ? "translate-y-full" : ""
            }`}
            // 숨겨진 동안에는 키보드와 화면 낭독기도 지나치게 한다
            inert={barHidden}
          >
            {/* 넓은 화면에서도 버튼은 가운데에 손에 닿는 폭으로 둔다 */}
            <div className="mx-auto flex w-full max-w-[560px] items-center gap-2">
              <Link
                href="/lessons"
                aria-label="닫기"
                className="tile flex size-12 shrink-0 items-center justify-center rounded-full text-sub"
              >
                <CloseIcon />
              </Link>
              <PrimaryButton onClick={start} disabled={count === 0} className="h-12! min-w-0 flex-1 text-[15px]!">
                {count === 0 ? "아직 풀 문제가 없어요" : ready?.learned ? "다시 풀어 보기" : `다 읽었으면 문제 ${count}개 풀기`}
              </PrimaryButton>
            </div>
          </div>
        )}
        {nudge && !member && (
          <GuestNudge
            place={nudgePlace}
            onClose={() => {
              dismissGuestNudge();
              setNudgeClosed(true);
            }}
          />
        )}
      </main>
    </LessonContext.Provider>
  );
}

/**
 * 본문 위의 한 줄. 서비스 이름과 서비스 소개 한 줄, 로그인하지 않았으면 로그인 링크.
 * 검색이나 공유 링크로 레슨에 바로 들어온 사람은 여기가 무엇을 하는 곳인지 모른다. 본문을 밀어내지 않게 머리줄에 작게 둔다.
 * 좁은 화면에서는 이름 아래 줄에, 넓은 화면에서는 이름 옆에 놓인다.
 * 소개는 로그인한 사람에게도 보인다: 본문이 정적 HTML이라 로그인했는지 알기 전에 먼저 그려지는데,
 * 로그인한 사람에게만 숨기면 레슨을 열 때마다 잠깐 보였다 사라진다
 */
function LessonHeader({ member }: { member: boolean }) {
  return (
    <div className="mx-auto flex min-h-12 max-w-[1100px] items-center justify-between gap-3 px-4 py-2">
      <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold text-ink no-underline">
          <LogoMark className="h-7 rounded-lg" />
          Retrievo
        </Link>
        <p className="text-[12.5px] leading-snug text-balance text-muted">{SERVICE_TAGLINE}</p>
      </div>
      {!member && (
        <Link href="/login" className="shrink-0 text-[14px] font-medium text-accent-ink">
          로그인
        </Link>
      )}
    </div>
  );
}

/** 처음 온 사람에게 서비스가 해 주는 일을 말하는 한 줄 */
const SERVICE_TAGLINE = "읽은 내용을 문제로 다시 물어보는 개발 면접 학습";

/**
 * 로그인하지 않은 사람이 보는 띠. 첫 레슨에서는 절반을 읽은 뒤에, 두 번째 레슨부터는 열자마자 뜬다.
 * 화면 아래에 떠 있고 본문을 가리지 않는다. 닫으면 다시 뜨지 않는다 (lib/guestLessons.ts).
 * 로그인한 사람의 하단 바와 같은 자리다. 읽는 도중에 나타나므로 아래에서 올라오며 뜬다
 */
function GuestNudge({ place, onClose }: { place: "first_lesson" | "second_lesson"; onClose: () => void }) {
  return (
    <aside
      aria-label="로그인 안내"
      className="bottom-bar fade-up fixed inset-x-0 bottom-0 z-10 px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-[560px] items-center gap-2">
        <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-sub">
          읽은 레슨, 며칠 뒤에도 기억날까요?{" "}
          <span className="text-muted">로그인하면 다시 물어봐 드려요.</span>
        </p>
        <Link
          href="/login"
          onClick={() => track("nudge_clicked", { place })}
          className="btn-primary flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold text-white"
        >
          로그인
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="안내 닫기"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-soft"
        >
          <CloseIcon />
        </button>
      </div>
    </aside>
  );
}

/**
 * 본문 끝의 "문제로 확인하기". 로그인하지 않은 사람에게 보인다. 로그인한 사람은 화면 아래 바로 푼다.
 * 서버가 그린 HTML에도 들어간다. 그래서 로그인 상태를 알기 전에는 버튼만 기다리게 둔다
 */
export function LessonCheck() {
  const ctx = useContext(LessonContext);
  const load = ctx?.load;
  const ready = load?.status === "ready" ? load.data : null;
  if (ready?.member) return null;
  // 레슨이 앱에 아직 없거나 배운 날 문제가 없으면 권할 것이 없다
  if (ready && ready.questions.length === 0) return null;
  const count = ready?.questions.length;
  return (
    <section id="check" className="read" aria-labelledby="check-title">
      <div className="hero flex flex-col gap-3 px-6 py-6">
        <h2 id="check-title" className="text-[20px]! font-semibold">
          문제로 확인하기
        </h2>
        <p className="text-[15px] leading-relaxed text-sub">
          읽은 내용을 꺼낼 수 있는지 {count ? `문제 ${count}개로 ` : ""}바로 확인해 보세요. 로그인하지 않아도 풀 수 있어요.
        </p>
        <div className="max-w-[360px]">
          <PrimaryButton onClick={ctx?.start} disabled={!ready}>
            {load?.status === "error" ? "문제를 불러오지 못했어요" : "문제로 확인하기"}
          </PrimaryButton>
        </div>
      </div>
    </section>
  );
}

/** 레슨을 마친 뒤. 처음에 맞힌 수, 다시 풀어 맞힌 수, 이 레슨을 언제 다시 묻는지 */
function LessonDone({
  lessonId,
  summary,
  onAgain,
  carried = false,
}: {
  lessonId: number;
  summary: RetrySummary;
  onAgain: () => void;
  /** 로그인하기 전에 푼 결과를 방금 이어받았다. 그 사실을 한 줄로 알린다 */
  carried?: boolean;
}) {
  const { total, firstCorrect: correct } = summary;
  const retried = total - correct;
  // 제출할 때 서버가 진행 상태를 바꿨으니 다시 불러온다
  const fetchProgress = useCallback(async () => {
    const [lessons, concepts, plan] = await Promise.all([api.lessons(), api.concepts(), api.plan()]);
    const progress = lessonProgress(lessons, concepts).find((p) => p.lesson.id === lessonId) ?? null;
    return { progress, reviewed: progress === null || reviewsLesson(plan, progress.lesson) };
  }, [lessonId]);
  const [load] = useRemote(fetchProgress);
  const progress = load.status === "ready" ? load.data.progress : null;
  const reviewed = load.status === "ready" ? load.data.reviewed : true;
  const learning = progress !== null && progress.state === "managed" && progress.passed === 0;
  // 복습 일정이 생긴 레슨에서만 알림을 권한다. 처음 들어오자마자 묻지 않는다. 아직 모르면 null
  const offer = useReminderOffer(
    load.status === "loading" ? null : progress !== null && reviewed && progress.state === "managed",
  );
  // 권하는 동안에는 화면의 주 버튼이 "알림 받기"다. 켜거나 사양하면 원래 버튼으로 돌아간다
  const offering = offer.stage === "offer" || offer.stage === "busy";

  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-24">
        <Score correct={correct} total={total} />
        {carried && (
          <p role="status" className="mt-6 text-[15px] leading-relaxed font-semibold text-ink">
            로그인하기 전에 푼 결과를 이어받았어요.
          </p>
        )}
        {progress && progress.best >= 1 && (
          <div className="mt-6 flex">
            <RecordChip best={progress.best} />
          </div>
        )}
        {retried > 0 && (
          <p className="mt-6 text-[15px] leading-relaxed text-ink">틀렸던 {retried}문제도 다시 풀어 모두 맞혔어요.</p>
        )}
        <p className={`${retried > 0 ? "mt-2" : "mt-6"} min-h-[3.4em] text-[15px] leading-relaxed text-muted`}>
          {progress &&
            (reviewed ? (
              <NextStep progress={progress} />
            ) : (
              <>이 레슨은 유료 요금제에서 복습해요. 무료로는 과정마다 앞쪽 레슨을 다시 물어요.</>
            ))}
        </p>
        <ReminderOfferText offer={offer} tomorrow={learning} />
      </div>
      <BottomActions>
        {offering ? (
          <>
            <PrimaryButton onClick={offer.accept} disabled={offer.stage === "busy"}>
              {offer.stage === "busy" ? "켜는 중" : "알림 받기"}
            </PrimaryButton>
            <TextButton onClick={offer.decline} disabled={offer.stage === "busy"}>
              괜찮아요
            </TextButton>
          </>
        ) : offer.stage === "loading" ? (
          // 곧 "알림 받기"로 바뀔 수 있다. 바뀌는 순간에 눌러 엉뚱한 버튼이 눌리지 않게 잠가 둔다
          <PrimaryButton disabled>레슨 목록으로</PrimaryButton>
        ) : (
          <>
            <PrimaryButton href="/lessons">레슨 목록으로</PrimaryButton>
            {learning && <TextButton onClick={onAgain}>한 번 더 풀기</TextButton>}
          </>
        )}
      </BottomActions>
    </main>
  );
}

function Score({ correct, total }: { correct: number; total: number }) {
  return (
    <>
      <div className="text-[13px] text-muted">처음에 맞힌 문제</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[88px] leading-[0.95] font-semibold tracking-[-5px]">{correct}</span>
        <span className="text-[17px] text-soft">/ {total}</span>
      </div>
      <div className="mt-6 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(total, 1)}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-2 rounded-full ${i < correct ? "bar-fill" : "bg-line-strong"}`} />
        ))}
      </div>
    </>
  );
}

/** 로그인하지 않고 레슨 문제를 푼 뒤. 기록은 남지 않았으니, 로그인하면 무엇이 달라지는지 말하고 로그인으로 보낸다 */
function TryDone({ summary, onBack }: { summary: RetrySummary; onBack: () => void }) {
  const { total, firstCorrect: correct } = summary;
  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-24">
        <Score correct={correct} total={total} />
        <p className="mt-6 text-[17px] leading-relaxed font-semibold text-ink">
          방금 푼 {total}문제, 내일 다시 물어봐 드릴까요?
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          지금 맞힌 답도 하루가 지나면 많이 잊혀요. 로그인하면 이 질문들을 1일, 3일, 7일, 18일 뒤에 다시 물어서 면접
          날까지 남게 해요.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-soft">
          {loginProviderNames()}로 바로 시작해요. 비밀번호는 받지 않아요. 로그인하면 방금 푼 결과가 그대로 이어져요.
        </p>
      </div>
      <BottomActions>
        {/* PrimaryButton의 링크 꼴은 누름을 알릴 수 없어서, 같은 모양의 링크를 직접 둔다 */}
        <Link
          href="/login"
          onClick={() => track("nudge_clicked", { place: "try_done" })}
          className="btn-primary flex h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold text-white transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
        >
          로그인하고 복습 받기
        </Link>
        <TextButton onClick={onBack}>레슨으로 돌아가기</TextButton>
      </BottomActions>
    </main>
  );
}

function NextStep({ progress: p }: { progress: LessonProgress }) {
  if (p.state === "graduated") {
    return <>장기 기억이 된 레슨이에요. 다시 풀어도 복습 일정은 바뀌지 않아요.</>;
  }
  if (p.state === "new" || p.passed === 0) {
    return <>아직 배우는 중이에요. 문제를 맞힌 질문은 다음 날부터 다시 물어요.</>;
  }
  const today = serviceDate();
  if (isDueToday(p, today)) {
    return (
      <>
        오늘이 이 레슨을 복습하는 날이에요. &apos;오늘&apos; 메뉴에서 복습해 주세요. 방금 푼 것은 연습이라 복습한 것으로
        치지 않아요.
      </>
    );
  }
  return (
    <>
      <b className="font-semibold text-ink">{nextCheckLabel(p, today)}</b>. 그날 &apos;오늘&apos; 메뉴에서 다시
      물어봐요. 그 전에 이 레슨을 다시 풀어도 복습 날짜는 그대로예요.
    </>
  );
}
