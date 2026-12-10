"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { ArrowRightIcon, CheckIcon, SearchIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { RecordChip } from "@/components/ui/Record";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api";
import type { MyPlan } from "@/lib/api/types";
import {
  appLessonHref,
  isDueToday,
  lessonProgress,
  nextCheckLabel,
  type LessonProgress,
} from "@/lib/lessonProgress";
import { lessonUnits, unitToShow, type LessonUnit } from "@/lib/lessonUnits";
import { reviewsLesson } from "@/lib/plan";
import { serviceDate } from "@/lib/schedule";
import { currentSession } from "@/lib/session";
import { useClientValue, useRemote } from "@/lib/useRemote";
import { CardsEntry } from "../cards/CardsEntry";
import { InterviewEntry } from "../interview/InterviewEntry";
import { FirstRunSheet } from "../today/FirstRunSheet";
import { UnitIcon } from "./UnitIcon";

/** 레슨 목록은 로그인하지 않아도 받는다. 로그인하지 않았으면 내 기록과 요금제 없이 목록만 보여 준다 (레슨 읽기에는 로그인 벽이 없다) */
const fetchLessons = async () => {
  const me = await currentSession();
  const [lessons, concepts, plan] = await Promise.all([
    api.lessons(),
    me ? api.concepts() : [],
    me ? api.plan() : null,
  ]);
  return { progress: lessonProgress(lessons, concepts), plan, guest: !me };
};

/** 고른 과정을 탭이 열려 있는 동안 기억한다. 레슨을 보고 돌아왔을 때 보던 과정이 그대로 있게 하려는 것이다 */
const UNIT_KEY = "retrievo.lessons.unit";
const readUnit = () => {
  try {
    return sessionStorage.getItem(UNIT_KEY);
  } catch {
    return null;
  }
};

/**
 * 레슨 목록. 레슨마다 기억 기록(학습 완료, 3일·7일 뒤에도 기억, 장기 기억)을 보여준다. 가장 길게 기억한 기록이라 줄지 않는다.
 * 지금 몇 번째 확인인지는 시스템이 관리할 일이라 보여주지 않는다.
 * 모든 레슨은 과정별로 보여 준다 (2026-12-04).
 * 레슨이 150개에 가까워져 한 줄로 늘어놓으면 고를 수 없어서다. 과정을 격자에서 고르면 그 과정의 레슨만 아래에 나온다.
 * 과정마다 접었다 펴는 모양은 써 보니 세로로 길어졌고, 과정 화면을 따로 두면 한 번 더 들어가야 해서 이 모양을 골랐다.
 * 처음에는 가장 최근에 배운 과정을 보여 준다.
 * 기억하는 중인 레슨을 다음 확인 순으로 늘어놓던 목록은 뺐다. 보고 할 수 있는 일이 레슨을 다시 여는 것뿐이고,
 * 곧 물어볼 레슨을 미리 읽게 해서 꺼내 보는 연습을 흐린다. 복습 일정은 오늘 화면이 맡고, 다음 확인 시점은 과정 안의 레슨 줄에 남아 있다.
 */
export function LessonsScreen() {
  const [state, retry] = useRemote(fetchLessons);
  const today = useClientValue(() => serviceDate(), "");
  const [helpOpen, setHelpOpen] = useState(false);
  const storedUnit = useClientValue(readUnit, null);
  const [pickedUnit, setPickedUnit] = useState<string | null>(null);

  if (state.status === "error") {
    return <LoadError what="레슨을" message={state.message} onRetry={retry} />;
  }

  const all = state.status === "ready" ? state.data.progress : [];
  const plan = state.status === "ready" ? state.data.plan : null;
  const guest = state.status === "ready" && state.data.guest;
  const graduated = all.filter((p) => p.state === "graduated");
  const fresh = all.filter((p) => p.state === "new");
  const units = lessonUnits(all);
  const shownName = unitToShow(pickedUnit ?? storedUnit, units);
  const shown = units.find((u) => u.unit === shownName);
  const pick = (unit: string) => {
    setPickedUnit(unit);
    try {
      sessionStorage.setItem(UNIT_KEY, unit);
    } catch {
      // 저장하지 못해도 이 화면에서는 그대로 동작한다
    }
  };

  return (
    <main className="app-frame app-wide">
      <BottomNav active="레슨" />
      <header className="flex h-14 shrink-0 items-center px-6">
        <h1 className="text-[17px] font-semibold tracking-[-0.3px] lg:text-[22px]">레슨</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="숫자의 뜻"
          className="ml-auto inline-flex size-6 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink"
        >
          ?
        </button>
      </header>

      {/* 넓은 화면에서는 두 단으로 나눈다: 왼쪽에 찾아보기와 요약을 붙여 두고, 오른쪽에 레슨 목록. 좁은 화면에서는 감싼 틀이 없는 것과 같다 */}
      <div className="contents lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="contents lg:sticky lg:top-5 lg:block">
          {/*
            찾아보기: 용어를 찾아 짧게 보고 레슨으로 간다. 레슨 제목으로도 찾는다. 레슨을 고르는 화면이라 여기에 둔다.
            아이콘만 두면 레슨 목록 안에서 찾는 것으로 읽혀서, 찾아보기의 입력 칸과 같은 모양으로 보여 준다. 누르면 그 칸에 커서가 간다
          */}
          <Link
            href="/terms?focus=1"
            className="tile mx-4 mt-1 mb-3 flex h-12 shrink-0 items-center gap-2.5 rounded-full px-4 text-[15px] text-faint active:bg-surface"
          >
            <SearchIcon size={18} className="shrink-0 text-muted" />
            <span className="truncate">레슨이나 용어 찾기 · 예: persist가 뭐였지?</span>
          </Link>

          {state.status === "loading" ? (
            <div className="hero mx-4 mt-1 px-6 py-6" aria-busy="true" aria-label="불러오는 중">
              <div className="h-10 w-40 rounded bg-white/70" />
              <div className="mt-4 h-2 rounded bg-white/70" />
            </div>
          ) : (
            <Summary all={all} graduated={graduated.length} fresh={fresh.length} />
          )}
          {guest && <LoginEntry />}
          {all.some((p) => p.best >= 1) && <CardsEntry className="mt-2" />}
          {all.some((p) => p.best >= 1) && <InterviewEntry className="mt-2" />}
        </div>
        <div className="contents lg:block lg:[&>section:first-child]:mt-1">
          {shown && (
            <section className="mx-4 mt-6" aria-labelledby="units-title">
              <SectionLabel id="units-title">과정 {units.length}</SectionLabel>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {units.map((u, i) => (
                  <li key={u.unit} className="flex">
                    <UnitTile index={i} unit={u} picked={u.unit === shown.unit} onPick={() => pick(u.unit)} />
                  </li>
                ))}
              </ul>

              {/* 과정을 바꾸면 목록이 새로 들어온다는 것을 알리려고 과정마다 다시 그린다 */}
              <div key={shown.unit} className="fade-up mt-7">
                <div className="flex items-baseline justify-between gap-3 px-2">
                  <h2 id="unit-lessons-title" className="text-[17px] font-semibold tracking-[-0.3px]">
                    {shown.unit}
                  </h2>
                  <span className="shrink-0 text-[13px] text-soft">
                    {shown.learned === 0
                      ? `레슨 ${shown.lessons.length}개`
                      : shown.learned === shown.lessons.length
                        ? `${shown.lessons.length}개 모두 배웠어요`
                        : `${shown.lessons.length}개 가운데 ${shown.learned}개 배웠어요`}
                  </span>
                </div>
                <ol className="card mt-2.5 overflow-hidden" aria-labelledby="unit-lessons-title">
                  {shown.lessons.map((p, i) => (
                    <UnitLessonRow key={p.lesson.id} order={i + 1} progress={p} today={today} plan={plan} />
                  ))}
                </ol>
              </div>
            </section>
          )}
        </div>
      </div>

      <div className="mt-auto pt-6" />

      {helpOpen && <FirstRunSheet title="숫자의 뜻" onClose={() => setHelpOpen(false)} />}
    </main>
  );
}

/** 로그인하지 않은 사람에게 보이는 줄. 레슨은 그냥 읽을 수 있고, 로그인하면 무엇이 달라지는지만 말한다 */
function LoginEntry() {
  return (
    <Link
      href="/login"
      onClick={() => track("nudge_clicked", { place: "guest_lessons" })}
      className="card fade-up mx-4 mt-2 flex min-h-[62px] items-center gap-3 px-4 py-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold tracking-[-0.2px]">로그인하고 기록 남기기</span>
        <span className="mt-0.5 block text-[13px] text-muted">배운 레슨을 며칠 간격으로 다시 물어봐 드려요</span>
      </span>
      <ArrowRightIcon size={16} className="shrink-0 text-faint" />
    </Link>
  );
}

function SectionLabel({ id, children, note }: { id: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between px-2 pb-0.5">
      <h2 id={id} className="text-[13px] font-semibold text-sub">
        {children}
      </h2>
      {note && <span className="text-[13px] text-soft">{note}</span>}
    </div>
  );
}

/** 배운 레슨 수와 비율 막대. 레슨이 몇 개로 늘어도 모양이 같도록, 레슨마다 한 칸이 아니라 세 구간의 비율로 그린다 */
function Summary({ all, graduated, fresh }: { all: LessonProgress[]; graduated: number; fresh: number }) {
  const learned = all.filter((p) => p.best >= 1).length;
  return (
    <section className="hero mx-4 mt-1 px-6 pt-5 pb-6" aria-labelledby="summary-title">
      <h2 id="summary-title" className="text-[13px] text-muted">
        배운 레슨
      </h2>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="text-[56px] leading-none font-semibold tracking-[-2.5px]">{learned}</span>
        <span className="text-[22px] font-medium text-soft">/ {all.length}</span>
      </div>
      <div
        role="img"
        aria-label={`레슨 ${all.length}개 가운데 ${learned}개를 배웠고 ${graduated}개는 장기 기억`}
        className="mt-4 flex h-2 gap-[3px]"
      >
        {[
          { n: graduated, cls: "bar-fill" },
          { n: learned - graduated, cls: "bg-accent-line" },
          { n: fresh, cls: "bg-white" },
        ]
          .filter((seg) => seg.n > 0)
          .map((seg) => (
            <span key={seg.cls} className={`min-w-2 basis-0 rounded-full ${seg.cls}`} style={{ flexGrow: seg.n }} />
          ))}
      </div>
      <div className="mt-3 flex gap-4 text-[13px] text-muted lg:flex-wrap lg:gap-y-1 lg:whitespace-nowrap">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
          장기 기억 {graduated}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-accent-line" aria-hidden="true" />
          기억하는 중 {learned - graduated}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-white" aria-hidden="true" />
          시작 전 {fresh}
        </span>
      </div>
    </section>
  );
}

const TILE_RING_R = 17;
const TILE_RING_LENGTH = 2 * Math.PI * TILE_RING_R;

/**
 * 과정 격자의 한 칸: 과정의 그림을 진행 고리가 감싸고, 옆에 이름과 배운 수를 둔다.
 * 고리는 배운 만큼 차서, 숫자를 읽지 않아도 어느 과정을 얼마나 했는지 보인다. 고른 칸은 고른 보기와 같은 옅은 라벤더 면이다
 */
function UnitTile({
  index,
  unit: u,
  picked,
  onPick,
}: {
  index: number;
  unit: LessonUnit;
  picked: boolean;
  onPick: () => void;
}) {
  const share = u.lessons.length === 0 ? 0 : u.learned / u.lessons.length;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={picked}
      className={`flex min-h-[60px] w-full items-center gap-2.5 rounded-[16px] border px-3 py-2.5 text-left motion-safe:transition-colors motion-safe:duration-150 ${
        picked ? "border-accent-line bg-accent-soft" : "border-line bg-white active:bg-surface"
      }`}
    >
      <span className={`relative flex size-10 shrink-0 items-center justify-center ${picked ? "text-accent-ink" : "text-sub"}`}>
        <svg width="40" height="40" viewBox="0 0 40 40" className="absolute inset-0" aria-hidden="true">
          <circle
            cx="20"
            cy="20"
            r={TILE_RING_R}
            fill="none"
            stroke={picked ? "var(--color-accent-line)" : "var(--color-line)"}
            strokeWidth="2.5"
          />
          {share > 0 && (
            <circle
              className="ring-draw"
              cx="20"
              cy="20"
              r={TILE_RING_R}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={TILE_RING_LENGTH}
              strokeDashoffset={TILE_RING_LENGTH * (1 - share)}
              transform="rotate(-90 20 20)"
              style={{ "--ring-length": TILE_RING_LENGTH, animationDelay: `${100 + index * 40}ms` } as React.CSSProperties}
            />
          )}
        </svg>
        <UnitIcon unit={u.unit} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block text-[13px] leading-snug tracking-[-0.2px] ${
            picked ? "font-semibold text-accent-ink" : "font-medium"
          }`}
        >
          {u.unit}
        </span>
        <span className="mt-0.5 block text-[12px] text-muted tabular-nums">
          <span className="sr-only">
            레슨 {u.lessons.length}개 가운데 {u.learned}개 배움
          </span>
          <span aria-hidden="true">
            <b className="font-semibold text-ink">{u.learned}</b>/{u.lessons.length}
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * 과정 안의 레슨 한 줄. 앞에 배우는 순서를 번호로 두고, 배운 레슨은 번호 대신 체크다: 왼쪽 줄만 봐도 어디까지 왔는지 보인다.
 * 과정 이름은 위에 있으니 적지 않고, 알려 줄 것이 있을 때만 둘째 줄을 둔다
 */
function UnitLessonRow({
  order,
  progress: p,
  today,
  plan,
}: {
  order: number;
  progress: LessonProgress;
  today: string;
  plan: MyPlan | null;
}) {
  const due = today !== "" && isDueToday(p, today);
  const note =
    p.state === "managed"
      ? today === ""
        ? " "
        : nextCheckLabel(p, today)
      : // 무료 범위 밖 레슨은 당일 문제만 풀고 복습은 하지 않는다
        p.state === "new" && plan && !reviewsLesson(plan, p.lesson)
        ? "복습은 유료 요금제"
        : null;
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={appLessonHref(p.lesson.key)}
        className="flex min-h-12 items-center gap-3 py-2 pr-4 pl-3 active:bg-surface"
      >
        {p.best >= 1 ? (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-solid text-white">
            <CheckIcon size={13} strokeWidth={3} />
            <span className="sr-only">배웠어요</span>
          </span>
        ) : (
          <span className="w-6 shrink-0 text-center text-[13px] text-soft tabular-nums" aria-hidden="true">
            {order}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium tracking-[-0.2px]">{p.lesson.title}</div>
          {note && (
            <div className={`mt-0.5 truncate text-[13px] ${due ? "font-medium text-accent-ink" : "text-soft"}`}>
              {note}
            </div>
          )}
        </div>
        {p.best >= 1 ? <RecordChip best={p.best} /> : <ArrowRightIcon size={16} className="shrink-0 text-faint" />}
      </Link>
    </li>
  );
}
