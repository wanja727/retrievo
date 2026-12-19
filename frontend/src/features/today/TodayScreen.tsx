"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { PrimaryButton, TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon, FeedbackIcon } from "@/components/ui/icons";
import { LoginGate } from "@/components/ui/LoginGate";
import { SearchEntry } from "@/components/ui/SearchEntry";
import { DayDot, StudyBar, studyBarLabel } from "@/components/ui/StudyBar";
import { maxSize, studyDays, type StudyDay } from "@/lib/activity";
import { api, DEFAULT_PACE, type Home, type Pace, type Rate } from "@/lib/api";
import { mockApi } from "@/lib/api/mock";
import {
  greeting,
  lessonsLearnedOn,
  recallPercent,
  roadmap,
  unitProgress,
  withName,
  type Roadmap,
  type UnitProgress,
} from "@/lib/home";
import { lessonProgress } from "@/lib/lessonProgress";
import { WEEKDAYS, weekDates } from "@/lib/memory";
import { minutesFor } from "@/lib/schedule";
import { currentSession } from "@/lib/session";
import { useCountUp } from "@/lib/useCountUp";
import { useClientValue, useRemote } from "@/lib/useRemote";
import { CardsEntry } from "../cards/CardsEntry";
import { InterviewEntry } from "../interview/InterviewEntry";
import { FirstRunSheet } from "./FirstRunSheet";
import { PaceSheet } from "./PaceSheet";
import { WeakQuestions } from "./WeakQuestions";

const FIRST_RUN_KEY = "retrievo.firstRunSeen";

/** 로그인하지 않았으면(me가 null) 예시 데이터로 같은 화면을 그리고, 화면은 그것을 가린 채 로그인을 안내한다 (LoginGate) */
const fetchToday = async () => {
  const me = await currentSession();
  const source = me ? api : mockApi;
  const [home, lessons, concepts] = await Promise.all([source.home(), source.lessons(), source.concepts()]);
  return { home, concepts, me, lessons: lessonProgress(lessons, concepts) };
};

type TodayData = Awaited<ReturnType<typeof fetchToday>>;

function todayLabel(): string {
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" }).format(new Date());
}

function currentHour(): number {
  return new Date().getHours();
}

function firstRunSeen(): boolean {
  try {
    return localStorage.getItem(FIRST_RUN_KEY) !== null;
  } catch {
    return true; // 저장소를 못 쓰면 안내를 띄우지 않는다
  }
}

/**
 * 오늘 (2026-11-28 다시 설계). 위에서 아래로 시간 범위가 넓어진다:
 * 인사 → 오늘 할 일(과 찾아보기, 카드 복습으로 가는 줄) → 연속 학습 → 이번 주 → 최근 기억률 → 전체 로드맵 → 과정별 진행도.
 * 숫자를 늘어놓지 않고 그림으로 보여 준다. 계산은 lib/home.ts에 있다.
 */
export function TodayScreen() {
  const [state, retry] = useRemote(fetchToday);
  // 날짜, 시각, 첫 사용 여부는 브라우저에서만 알 수 있다
  const dateLabel = useClientValue(todayLabel, "");
  const hour = useClientValue<number | null>(currentHour, null);
  const seen = useClientValue(firstRunSeen, true);
  const [sheetOpen, setSheetOpen] = useState<boolean | null>(null);
  const [paceOpen, setPaceOpen] = useState(false);
  const data = state.status === "ready" ? state.data : null;
  // 첫 사용 안내는 로그인한 사람에게만 띄운다. 로그인하지 않은 사람에게는 로그인 안내가 먼저다
  const showFirstRun = sheetOpen ?? (!seen && !!data?.me);

  const closeFirstRun = () => {
    setSheetOpen(false);
    try {
      localStorage.setItem(FIRST_RUN_KEY, "1");
    } catch {
      // 저장하지 못하면 다음에 한 번 더 보일 뿐이다
    }
  };

  const tasks = data ? todayTasks(data) : null;
  // 이번 주의 날마다: 연속 학습 줄의 표시와 이번 주 막대가 함께 쓴다
  const week = data
    ? studyDays(weekDates(data.home.today), {
        today: data.home.today,
        activity: data.home.weekSolved,
        lessons: data.lessons.map((p) => p.lesson),
        concepts: data.concepts,
      })
    : [];
  const me = data?.me;
  const hello =
    data && tasks && me && hour !== null
      ? withName(
          greeting({ hour, allDone: tasks.allDone, firstDay: data.home.learned === 0, streak: data.home.streak }),
          me.nickname,
        )
      : data && !me
        ? "꺼낼수록 쌓이는 지식"
        : "";

  const body = data && tasks && (
    // 넓은 화면에서는 두 단으로 나눈다: 왼쪽은 오늘과 이번 주, 오른쪽은 길게 본 것. 좁은 화면에서는 감싼 틀이 없는 것과 같다
    <div className="contents lg:grid lg:grid-cols-2 lg:items-start">
      <div className="contents lg:block">
        <Tasks tasks={tasks} onHelp={() => setSheetOpen(true)} onPace={() => setPaceOpen(true)} />
        {/* 할 일 위에 두지 않는다: 복습이 먼저다 */}
        <SearchEntry from="today" className="mt-4" />
        {/* 오늘 할 일이 아니라 틈날 때 하는 연습이라, 할 일 아래에 작은 줄로 둔다. 배운 레슨이 있을 때만 */}
        {data.home.learned > 0 && <CardsEntry className="mt-4 lg:mt-2" />}
        {data.home.learned > 0 && <InterviewEntry className="mt-2" />}
        <Streak home={data.home} week={week} />
        <Week week={week} />
      </div>
      <div className="contents lg:block lg:[&>:first-child]:mt-3">
        <Recall rate={data.home.recall} />
        <WeakQuestions questions={data.home.weakQuestions ?? []} />
        <RoadmapCard map={roadmap(data.lessons)} />
        <Units units={unitProgress(data.lessons)} />
      </div>
    </div>
  );

  return (
    <main className="app-frame app-wide">
      <BottomNav active="오늘" />
      <header className="px-6 pt-3 pb-1 lg:pt-5">
        <div className="flex h-8 items-center justify-between lg:h-[18px]">
          <p className="text-[13px] text-muted">{dateLabel}</p>
          {/* 넓은 화면에서는 왼쪽 메뉴의 맨 아래에 있다 (BottomNav). 오른쪽 끝은 아래 카드의 끝에 맞춘다 */}
          {data?.me && (
            <Link
              href="/me/feedback/new?from=today"
              className="relative -mr-2 flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-medium text-sub before:absolute before:-inset-1.5 lg:hidden"
            >
              <FeedbackIcon size={15} />
              의견 보내기
            </Link>
          )}
        </div>
        <h1 className="mt-1 min-h-[30px] text-[22px] leading-[30px] font-semibold tracking-[-0.5px]">{hello}</h1>
      </header>

      {state.status === "loading" && <Skeleton />}

      {state.status === "error" && (
        <div className="py-8 text-center text-[15px] text-muted">
          <p>오늘 화면을 불러오지 못했어요.</p>
          <p className="mt-1 text-[13px] text-faint">{state.message}</p>
          <button type="button" onClick={retry} className="mt-4 text-[15px] font-semibold text-accent-ink underline">
            다시 불러오기
          </button>
        </div>
      )}

      {data && !data.me ? (
        <LoginGate
          place="guest_today"
          note="배운 내용을 잊을 때쯤, 알아서 다시 물어봐 드려요. 오늘 할 일과 기억률도 여기서 볼 수 있어요."
          browse
        >
          {body}
        </LoginGate>
      ) : (
        body
      )}

      <div className="mt-auto pt-6" />

      {showFirstRun && <FirstRunSheet title={sheetOpen ? "숫자의 뜻" : undefined} onClose={closeFirstRun} />}
      {paceOpen && data && (
        <PaceSheet
          pace={paceOf(data.home)}
          onClose={() => setPaceOpen(false)}
          onSaved={() => {
            // 오늘 할 일(새 레슨 수, 복습 한도)이 바뀌었으니 다시 불러온다
            setPaceOpen(false);
            retry();
          }}
        />
      )}
    </main>
  );
}

/** 오늘 쓰는 하루 학습량. 서버가 주지 않으면(배포가 엇갈린 잠깐) 고를 수 있게 되기 전의 값이다 */
function paceOf(home: Home): Pace {
  return home.pace ?? DEFAULT_PACE;
}

interface TodayTasks {
  /** 오늘 복습할 개념: 끝낸 것과 남은 것 */
  reviewTotal: number;
  reviewLeft: number;
  /** 복습할 때가 되었지만 하루 한도를 넘어 내일로 넘긴 수 */
  reviewLater: number;
  /** 오늘 배우기로 한 새 레슨 수 (하루 학습량) */
  lessonGoal: number;
  /** 오늘 배움을 마친 레슨 수 */
  lessonsToday: number;
  /** 아직 배우지 않은 레슨이 남았는가 */
  hasNewLesson: boolean;
  /** 새 레슨을 오늘의 학습량만큼 배웠거나, 더 배울 레슨이 없다 */
  lessonDone: boolean;
  allDone: boolean;
}

/**
 * 오늘 할 일은 복습과 새 레슨이다. 새 레슨 수와 복습 한도는 사용자가 고른 하루 학습량을 따르고(처음에는 레슨 1개),
 * 어떤 레슨을 배울지는 사용자가 고른다
 */
function todayTasks({ home, concepts, lessons }: TodayData): TodayTasks {
  const lessonGoal = paceOf(home).lessons;
  const lessonsToday = lessonsLearnedOn(concepts, new Set([home.today]));
  const hasNewLesson = lessons.some((p) => p.best === 0);
  const reviewLeft = home.checksTotal - home.checksDone;
  const lessonDone = lessonsToday >= lessonGoal || !hasNewLesson;
  return {
    reviewTotal: home.checksTotal,
    reviewLeft,
    reviewLater: home.checksLater ?? 0,
    lessonGoal,
    lessonsToday,
    hasNewLesson,
    lessonDone,
    allDone: reviewLeft === 0 && lessonDone,
  };
}

/**
 * 오늘 할 일: 복습과 새 레슨. 복습은 남은 개수를 보이고, 다 끝내면 오늘 답한 개수를 보인다. 끝낸 줄은 체크로 채워지고, 버튼은 남은 것 가운데 첫 번째로 간다.
 * 오른쪽 위의 "학습량 바꾸기"로 하루에 배울 레슨 수를 고른다 (PaceSheet).
 * 오늘 몫의 복습을 끝냈는데 내일로 넘긴 질문이 있으면 더 하러 가는 줄을 둔다. 오늘 할 일은 아니라서 작은 글 버튼이다
 */
function Tasks({ tasks, onHelp, onPace }: { tasks: TodayTasks; onHelp: () => void; onPace: () => void }) {
  const { reviewTotal, reviewLeft, reviewLater, lessonGoal, lessonsToday, hasNewLesson, lessonDone, allDone } = tasks;
  const reviewDone = reviewTotal - reviewLeft;
  const extras = [
    ...(allDone && hasNewLesson ? [{ href: "/lessons", label: "레슨 더 배우기" }] : []),
    ...(reviewLeft === 0 && reviewLater > 0 ? [{ href: "/check", label: `내일로 넘긴 복습 ${reviewLater}개 더 하기` }] : []),
  ];
  return (
    <section className="hero fade-up mx-4 mt-3 px-5 pt-4 pb-5" aria-labelledby="tasks-title">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <h2 id="tasks-title">오늘 할 일</h2>
        <button
          type="button"
          onClick={onHelp}
          aria-label="숫자의 뜻"
          className="relative inline-flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-semibold text-accent-ink before:absolute before:-inset-2.5"
        >
          ?
        </button>
        <button
          type="button"
          onClick={onPace}
          className="relative ml-auto text-[13px] font-medium text-accent-ink before:absolute before:-inset-2.5"
        >
          학습량 바꾸기
        </button>
      </div>
      <ul className="mt-3 flex flex-col gap-3.5">
        {reviewTotal > 0 ? (
          <Task
            done={reviewLeft === 0}
            title={`복습 ${reviewLeft > 0 ? reviewLeft : reviewTotal}개`}
            note={
              reviewLeft === 0
                ? "오늘 복습할 질문에 다 답했어요"
                : reviewDone > 0
                  ? `${reviewDone}개 답했어요. 남은 복습은 약 ${minutesFor(reviewLeft)}분`
                  : `전에 배운 질문을 다시 꺼내요. 약 ${minutesFor(reviewLeft)}분`
            }
          />
        ) : (
          <Task done title="복습 없음" note="오늘은 다시 물어볼 질문이 없어요" />
        )}
        {(hasNewLesson || lessonsToday > 0) && (
          <Task
            done={lessonDone}
            title={`새 레슨 ${lessonGoal}개`}
            note={
              lessonDone
                ? `오늘 ${lessonsToday}개 배웠어요`
                : lessonsToday > 0
                  ? `오늘 ${lessonsToday}개 배웠어요. ${lessonGoal - lessonsToday}개 더 골라요`
                  : "배우고 싶은 레슨을 골라요"
            }
          />
        )}
      </ul>
      {reviewLeft > 0 ? (
        <PrimaryButton href="/check" className="mt-5">
          {reviewDone > 0 ? "복습 이어 하기" : "복습 시작하기"}
          <ArrowRightIcon />
        </PrimaryButton>
      ) : (
        !allDone && (
          <PrimaryButton href="/lessons" className="mt-5">
            새 레슨 고르기
            <ArrowRightIcon />
          </PrimaryButton>
        )
      )}
      {extras.length > 0 && (
        <div className="mt-2 -mb-2">
          {extras.map((e) => (
            <TextButton key={e.href} href={e.href} className="text-accent-ink">
              {e.label}
            </TextButton>
          ))}
        </div>
      )}
    </section>
  );
}

function Task({ done, title, note }: { done: boolean; title: string; note: string }) {
  return (
    <li className="flex items-center gap-3">
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
          done ? "pop bg-accent text-white" : "border-[1.5px] border-accent bg-white"
        }`}
        aria-hidden="true"
      >
        {done && <Check size={13} />}
      </span>
      <div className="min-w-0">
        <div className="text-[17px] leading-snug font-semibold tracking-[-0.3px]">
          {title}
          <span className="sr-only">{done ? " (끝냄)" : " (남음)"}</span>
        </div>
        <div className="mt-0.5 text-[13px] text-muted">{note}</div>
      </div>
    </li>
  );
}

function Check({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/**
 * 연속 학습 일수와 이번 주. 답을 낸 날에는 체크가 있다: 조금 한 날은 옅은 면, 오늘 할 일을 다 한 날은 채운 면. 오늘은 테두리다.
 * 연속 학습은 답을 낸 날을 세므로 체크가 있는 날이 이어진 날이다. 기록 화면의 달력과 같은 표시다 (DayDot)
 */
function Streak({ home, week }: { home: Home; week: StudyDay[] }) {
  const streak = useCountUp(home.streak);
  return (
    <section className="card fade-up mx-4 mt-3 px-5 py-4" style={{ animationDelay: "50ms" }} aria-label={`연속 학습 ${home.streak}일`}>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[28px] leading-none font-semibold tracking-[-1px] tabular-nums">{streak}</span>
        <span className="text-[15px] font-medium text-sub">일 연속 학습</span>
      </div>
      <ol className="mt-3.5 grid grid-cols-7 gap-1.5" aria-hidden="true">
        {week.map((day, i) => (
          <li key={day.date} className="flex flex-col items-center gap-1.5">
            <DayDot day={day} size="md" />
            <span className={`text-[11px] ${day.isToday ? "font-semibold text-accent-ink" : "text-soft"}`}>{WEEKDAYS[i]}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * 이번 주 학습량: 한 복습 수, 배운 레슨 수, 요일별 막대. 막대 하나에 레슨(진한 색)을 아래에, 복습을 위에 쌓는다.
 * 왼쪽 숫자도 막대와 같은 순서로 복습을 위에, 레슨을 아래에 둔다.
 * 레슨 하나는 복습 질문 하나보다 조금 두껍게 그린다 (lib/activity.ts). 왼쪽 숫자 옆의 네모가 막대의 색을 알려 준다
 */
function Week({ week }: { week: StudyDay[] }) {
  const lessons = week.reduce((sum, d) => sum + d.lessons, 0);
  const reviews = week.reduce((sum, d) => sum + d.reviews, 0);
  const max = maxSize(week);
  const lessonCount = useCountUp(lessons);
  const reviewCount = useCountUp(reviews);
  return (
    <section
      className="card fade-up mx-4 mt-2 px-5 py-4"
      style={{ animationDelay: "100ms" }}
      aria-label={`이번 주에 복습 ${reviews}개를 하고 레슨 ${lessons}개를 배웠어요`}
    >
      <h2 className="text-[13px] text-muted">이번 주</h2>
      <div className="mt-1.5 flex items-end gap-5" aria-hidden="true">
        <div className="shrink-0 pb-[21px]">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] leading-none font-semibold tracking-[-1px] tabular-nums">{reviewCount}</span>
            <span className="flex items-center gap-1.5 text-[15px] font-medium text-sub">
              <span className="size-2 rounded-[2px] bg-memory-2" />
              복습
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-[28px] leading-none font-semibold tracking-[-1px] tabular-nums">{lessonCount}</span>
            <span className="flex items-center gap-1.5 text-[15px] font-medium text-sub">
              <span className="size-2 rounded-[2px] bg-accent-ink" />
              레슨
            </span>
          </div>
        </div>
        <ol className="grid min-w-0 flex-1 grid-cols-7 gap-1.5">
          {week.map((day, i) => (
            <li key={day.date} className="flex flex-col items-center gap-1.5" title={studyBarLabel(day) || undefined}>
              <span className="block h-[60px] w-full">
                <StudyBar day={day} max={max} delay={150 + i * 40} />
              </span>
              <span className={`text-[11px] ${day.isToday ? "font-semibold text-accent-ink" : "text-soft"}`}>{WEEKDAYS[i]}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const RING_R = 34;
const RING_LENGTH = 2 * Math.PI * RING_R;

/** 최근 기억률: 최근 30일 동안 다시 물었을 때 기억한 비율. 내려갈 수 있지만 복습하면 회복된다 */
function Recall({ rate }: { rate: Rate }) {
  const percent = recallPercent(rate);
  const shown = useCountUp(percent ?? 0, 900);
  return (
    <section className="card fade-up mx-4 mt-2 flex items-center gap-4 px-5 py-4" style={{ animationDelay: "150ms" }} aria-labelledby="recall-title">
      <svg width="84" height="84" viewBox="0 0 84 84" className="shrink-0" aria-hidden="true">
        <circle cx="42" cy="42" r={RING_R} fill="none" stroke="var(--color-line)" strokeWidth="9" />
        {percent !== null && percent > 0 && (
          <circle
            className="ring-draw"
            cx="42"
            cy="42"
            r={RING_R}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - percent / 100)}
            transform="rotate(-90 42 42)"
            style={{ "--ring-length": RING_LENGTH } as React.CSSProperties}
          />
        )}
        <text x="42" y="49" textAnchor="middle" fontSize="20" fontWeight="600" fill="var(--color-ink)" className="tabular-nums">
          {percent === null ? "" : `${shown}%`}
        </text>
      </svg>
      <div className="min-w-0">
        <h2 id="recall-title" className="text-[15px] font-semibold tracking-[-0.2px]">
          최근 기억률{percent !== null && <span className="sr-only"> {percent}%</span>}
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          {percent !== null ? (
            <>
              최근 30일 동안 다시 물은 {rate.total}번 가운데 <b className="font-semibold text-ink">{rate.correct}번</b> 기억했어요.
            </>
          ) : rate.total > 0 ? (
            `지금까지 ${rate.total}번 다시 물었어요. 5번이 쌓이면 기억률을 보여 드려요.`
          ) : (
            "배운 것은 다음 날부터 다시 물어요. 그때부터 얼마나 기억하는지 보여 드려요."
          )}
        </p>
      </div>
    </section>
  );
}

/** 막대에서 차지하는 너비(%). 0이 아니면 보일 만큼은 준다 */
function share(n: number, total: number): number {
  if (n === 0 || total === 0) return 0;
  return Math.max((n / total) * 100, 2);
}

/** 전체 로드맵: 레슨 전체 가운데 어디까지 왔는지. 진한 색은 장기 기억, 연한 색은 배운 레슨 */
function RoadmapCard({ map }: { map: Roadmap }) {
  const learning = map.learned - map.longTerm;
  return (
    <Link
      href="/lessons"
      className="card fade-up mx-4 mt-2 block px-5 py-4"
      style={{ animationDelay: "200ms" }}
      aria-label={`백엔드 로드맵. 레슨 ${map.total}개 가운데 ${map.learned}개를 배웠고 ${map.longTerm}개는 장기 기억이 됐어요`}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-[-0.2px]">백엔드 로드맵</h2>
        <span className="text-[13px] text-muted">
          <b className="font-semibold text-ink">{map.learned}</b> / {map.total} 레슨
        </span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="grow-x flex h-full" style={{ animationDelay: "250ms" }}>
          <span className="bg-accent-ink" style={{ width: `${share(map.longTerm, map.total)}%` }} />
          <span className="bg-memory-2" style={{ width: `${share(learning, map.total)}%` }} />
        </div>
      </div>
      <div className="mt-2.5 flex gap-4 text-[12px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px] bg-accent-ink" />
          장기 기억 {map.longTerm}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px] bg-memory-2" />
          배움 {learning}
        </span>
      </div>
    </Link>
  );
}

/** 과정별 진행도: 어떤 주제를 많이 배웠는지 */
function Units({ units }: { units: UnitProgress[] }) {
  return (
    <section className="card fade-up mx-4 mt-2 px-5 py-4" style={{ animationDelay: "250ms" }} aria-labelledby="units-title">
      <h2 id="units-title" className="text-[15px] font-semibold tracking-[-0.2px]">
        과정별 진행도
      </h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {units.map((u, i) => (
          <li key={u.unit} className="grid grid-cols-[minmax(0,104px)_1fr_44px] items-center gap-3">
            <span className="text-[13px] leading-snug text-muted">{u.unit}</span>
            <span className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span
                className="grow-x bar-fill block h-full rounded-full"
                style={{ width: `${share(u.learned, u.total)}%`, animationDelay: `${300 + i * 40}ms` }}
              />
            </span>
            <span className="text-right text-[13px] text-muted tabular-nums">
              <b className="font-semibold text-ink">{u.learned}</b>/{u.total}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="불러오는 중">
      <div className="hero mx-4 mt-3 h-[212px]" />
      <div className="card mx-4 mt-3 h-[124px]" />
      <div className="card mx-4 mt-2 h-[128px]" />
      <div className="card mx-4 mt-2 h-[116px]" />
    </div>
  );
}
