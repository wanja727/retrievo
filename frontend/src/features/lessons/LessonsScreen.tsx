"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { ArrowRightIcon, ChevronDownIcon, SearchIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { RecordChip } from "@/components/ui/Record";
import { api } from "@/lib/api";
import type { MyPlan } from "@/lib/api/types";
import {
  appLessonHref,
  byNextCheck,
  isDueToday,
  lessonProgress,
  nextCheckLabel,
  type LessonProgress,
} from "@/lib/lessonProgress";
import { lessonUnits, parseOpenUnits, unitToOpen, type LessonUnit } from "@/lib/lessonUnits";
import { reviewsLesson } from "@/lib/plan";
import { serviceDate } from "@/lib/schedule";
import { useClientValue, useRemote } from "@/lib/useRemote";
import { CardsEntry } from "../cards/CardsEntry";
import { FirstRunSheet } from "../today/FirstRunSheet";

const fetchLessons = async () => {
  const [lessons, concepts, plan] = await Promise.all([api.lessons(), api.concepts(), api.plan()]);
  return { progress: lessonProgress(lessons, concepts), plan };
};

/** 기억하는 중인 레슨은 곧 확인할 몇 개만 먼저 보여 준다. 복습 일정은 오늘 화면이 맡는다 */
const MANAGED_PREVIEW = 3;

/** 펼친 과정을 탭이 열려 있는 동안 기억한다. 레슨을 보고 돌아왔을 때 보던 과정이 그대로 펼쳐져 있게 하려는 것이다 */
const OPEN_KEY = "retrievo.lessons.openUnits";
const readOpen = () => {
  try {
    return sessionStorage.getItem(OPEN_KEY);
  } catch {
    return null;
  }
};

/**
 * 레슨 목록. 레슨마다 기억 기록(학습 완료, 3일·7일 뒤에도 기억, 장기 기억)을 보여준다. 가장 길게 기억한 기록이라 줄지 않는다.
 * 지금 몇 번째 확인인지는 시스템이 관리할 일이라 보여주지 않는다.
 * 기억하는 중인 레슨은 다음 확인이 가까운 순으로 몇 개만 위에 두고, 모든 레슨은 과정별로 접어서 보여 준다 (2026-12-04).
 * 레슨이 150개에 가까워져 한 줄로 늘어놓으면 고를 수 없어서다. 가장 최근에 배운 과정 하나만 펼쳐 둔다.
 */
export function LessonsScreen() {
  const [state, retry] = useRemote(fetchLessons);
  const today = useClientValue(() => serviceDate(), "");
  const [helpOpen, setHelpOpen] = useState(false);
  const [allManaged, setAllManaged] = useState(false);
  const storedOpen = useClientValue(readOpen, null);
  const [pickedOpen, setPickedOpen] = useState<string[] | null>(null);

  if (state.status === "error") {
    return <LoadError what="레슨을" message={state.message} onRetry={retry} />;
  }

  const all = state.status === "ready" ? state.data.progress : [];
  const plan = state.status === "ready" ? state.data.plan : null;
  const managed = all.filter((p) => p.state === "managed").sort(byNextCheck);
  const graduated = all.filter((p) => p.state === "graduated");
  const fresh = all.filter((p) => p.state === "new");
  const units = lessonUnits(all);
  const firstOpen = unitToOpen(units);
  const open = pickedOpen ?? parseOpenUnits(storedOpen, units) ?? (firstOpen ? [firstOpen] : []);
  const toggle = (unit: string) => {
    const next = open.includes(unit) ? open.filter((u) => u !== unit) : [...open, unit];
    setPickedOpen(next);
    try {
      sessionStorage.setItem(OPEN_KEY, JSON.stringify(next));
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
            찾아보기: 용어를 찾아 짧게 보고 레슨으로 간다. 레슨을 고르는 화면이라 여기에 둔다.
            아이콘만 두면 레슨 목록 안에서 찾는 것으로 읽혀서, 찾아보기의 입력 칸과 같은 모양으로 보여 준다. 누르면 그 칸에 커서가 간다
          */}
          <Link
            href="/terms?focus=1"
            className="tile mx-4 mt-1 mb-3 flex h-12 shrink-0 items-center gap-2.5 rounded-full px-4 text-[15px] text-faint active:bg-surface"
          >
            <SearchIcon size={18} className="shrink-0 text-muted" />
            <span className="truncate">궁금한 용어 찾기 · 예: persist가 뭐였지?</span>
          </Link>

          {state.status === "loading" ? (
            <div className="hero mx-4 mt-1 px-6 py-6" aria-busy="true" aria-label="불러오는 중">
              <div className="h-10 w-40 rounded bg-white/70" />
              <div className="mt-4 h-2 rounded bg-white/70" />
            </div>
          ) : (
            <Summary all={all} graduated={graduated.length} fresh={fresh.length} />
          )}
          {all.some((p) => p.best >= 1) && <CardsEntry className="mt-2" />}
        </div>
        <div className="contents lg:block lg:[&>section:first-child]:mt-1">
          {managed.length > 0 && (
            <section className="mx-4 mt-6 flex flex-col gap-2" aria-labelledby="managed-title">
              <SectionLabel id="managed-title" note="다음 확인이 가까운 순">
                기억하는 중 {managed.length}
              </SectionLabel>
              {(allManaged ? managed : managed.slice(0, MANAGED_PREVIEW)).map((p) => (
                <ManagedRow key={p.lesson.id} progress={p} today={today} />
              ))}
              {managed.length > MANAGED_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setAllManaged((v) => !v)}
                  aria-expanded={allManaged}
                  className="mx-auto min-h-11 px-4 text-[13px] font-medium text-accent-ink"
                >
                  {allManaged ? "접기" : `${managed.length}개 모두 보기`}
                </button>
              )}
            </section>
          )}

          {units.length > 0 && (
            <section className="mx-4 mt-6 flex flex-col gap-2" aria-labelledby="units-title">
              <SectionLabel id="units-title" note="배우는 순서대로">
                과정 {units.length}
              </SectionLabel>
              {units.map((u, i) => (
                <UnitCard
                  key={u.unit}
                  index={i}
                  unit={u}
                  open={open.includes(u.unit)}
                  onToggle={() => toggle(u.unit)}
                  today={today}
                  plan={plan}
                />
              ))}
            </section>
          )}
        </div>
      </div>

      <div className="mt-auto pt-6" />

      {helpOpen && <FirstRunSheet title="숫자의 뜻" onClose={() => setHelpOpen(false)} />}
    </main>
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

/** 과정 하나. 접혀 있을 때는 이름과 배운 수만 보이고, 누르면 레슨이 배우는 순서대로 펼쳐진다 */
function UnitCard({
  index,
  unit: u,
  open,
  onToggle,
  today,
  plan,
}: {
  index: number;
  unit: LessonUnit;
  open: boolean;
  onToggle: () => void;
  today: string;
  plan: MyPlan | null;
}) {
  const listId = `unit-lessons-${index}`;
  return (
    <div className="card overflow-hidden">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={listId}
          className="flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left active:bg-surface"
        >
          <span className="min-w-0 flex-1 text-[15px] font-semibold tracking-[-0.2px]">{u.unit}</span>
          <span className="shrink-0 text-[13px] text-muted tabular-nums">
            <span className="sr-only">
              레슨 {u.lessons.length}개 가운데 {u.learned}개 배움
            </span>
            <span aria-hidden="true">
              <b className="font-semibold text-ink">{u.learned}</b>/{u.lessons.length}
            </span>
          </span>
          <ChevronDownIcon
            className={`shrink-0 text-muted motion-safe:transition-transform motion-safe:duration-150 ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h3>
      {open && (
        <ul id={listId} className="fade-up border-t border-line">
          {u.lessons.map((p) => (
            <UnitLessonRow key={p.lesson.id} progress={p} today={today} plan={plan} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** 과정 안의 레슨 한 줄. 과정 이름은 위에 있으니 적지 않고, 알려 줄 것이 있을 때만 둘째 줄을 둔다 */
function UnitLessonRow({ progress: p, today, plan }: { progress: LessonProgress; today: string; plan: MyPlan | null }) {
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
        className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 active:bg-surface"
      >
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

function ManagedRow({ progress: p, today }: { progress: LessonProgress; today: string }) {
  const due = today !== "" && isDueToday(p, today);
  return (
    <Link href={appLessonHref(p.lesson.key)} className="card flex min-h-[72px] items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold tracking-[-0.2px]">{p.lesson.title}</div>
        <div className="mt-0.5 flex items-center gap-2 text-[13px] text-soft">
          <span className="shrink-0">{p.lesson.unit}</span>
          <span className={`truncate ${due ? "font-medium text-accent-ink" : ""}`}>
            {today === "" ? " " : nextCheckLabel(p, today)}
          </span>
        </div>
      </div>
      <RecordChip best={p.best} />
    </Link>
  );
}
