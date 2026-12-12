"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { LoginGate } from "@/components/ui/LoginGate";
import { DayDot, StudyBar, studyBarLabel } from "@/components/ui/StudyBar";
import { maxSize, studyDays, type StudyDay, type StudyInput } from "@/lib/activity";
import { api, type Report, type UnitRecall, type WeakQuestion } from "@/lib/api";
import { mockApi } from "@/lib/api/mock";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";
import { WEEKDAYS } from "@/lib/memory";
import {
  calendarWeeks,
  dayLabel,
  defaultDay,
  durationLabel,
  firstMonth,
  monthDates,
  monthOf,
  monthSeconds,
  monthSummary,
  percent,
  shiftMonth,
  unitRecallRows,
} from "@/lib/report";
import { currentSession } from "@/lib/session";
import { useRemote } from "@/lib/useRemote";

/** 로그인하지 않았으면 예시 기록으로 같은 화면을 그리고, 화면은 그것을 가린 채 로그인을 안내한다 (LoginGate) */
const fetchReport = async () => {
  const me = await currentSession();
  const source = me ? api : mockApi;
  const [report, lessons, concepts] = await Promise.all([source.report(), source.lessons(), source.concepts()]);
  return { report, lessons, concepts, guest: !me };
};

type ReportData = Awaited<ReturnType<typeof fetchReport>>;

/**
 * 기록 (2026-12-12 다시 설계). 오늘 화면이 지금 할 일과 요약을 맡고, 여기는 무엇이 남고 무엇이 빠지는지를 질문과 과정 단위로 보여 준다:
 * 자주 놓치는 질문 → 과정별 기억률 → 내 기억 곡선 → 학습한 날(달력과 날마다의 막대).
 * 모두 실제 풀이·확인 기록에서 센 값이고, 표본이 없으면 숫자 대신 아직 없다고 말한다 (1장 "숫자는 측정한 것만").
 * 전에 있던 꺼낸 횟수와 개념의 단계별 수는 뺐다: 합계만으로는 무엇을 할지 알 수 없었고 오늘 화면과 겹쳤다
 */
export function ReportScreen() {
  const [state, retry] = useRemote(fetchReport);

  if (state.status === "error") {
    return <LoadError what="기록을" message={state.message} onRetry={retry} />;
  }

  return (
    <main className="app-frame app-wide">
      <BottomNav active="기록" />
      <header className="flex h-14 shrink-0 items-center px-6">
        <h1 className="text-[17px] font-semibold tracking-[-0.3px] lg:text-[22px]">기록</h1>
      </header>
      {state.status === "loading" ? (
        <div className="mx-4 mt-1" aria-busy="true" aria-label="불러오는 중">
          <div className="card h-52" />
          <div className="card mt-4 h-48" />
        </div>
      ) : state.data.guest ? (
        <LoginGate place="guest_report" note="복습 기록이 쌓이면 자주 놓치는 질문과, 며칠 뒤에도 얼마나 기억하는지를 보여 드려요.">
          <ReportBody data={state.data} />
        </LoginGate>
      ) : (
        <ReportBody data={state.data} />
      )}
      <div className="mt-auto" />
    </main>
  );
}

function ReportBody({ data }: { data: ReportData }) {
  const { report, lessons, concepts } = data;
  const input: StudyInput = { today: report.today, activity: report.activity, lessons, concepts };
  return (
    // 넓은 화면에서는 두 단으로 나눈다. 좁은 화면에서는 안쪽 틀이 없는 것과 같다
    <div className="pb-8 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="contents lg:block lg:[&>:first-child]:mt-1">
        <WeakSection questions={report.weakQuestions} />
        <UnitSection units={report.unitRecall} />
      </div>
      <div className="contents lg:block lg:[&>:first-child]:mt-1">
        <CurveSection report={report} />
        <CalendarSection input={input} studyTime={report.studyTime ?? []} />
      </div>
    </div>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-[15px] font-semibold tracking-[-0.2px]">
      {children}
    </h2>
  );
}

/**
 * 자주 놓치는 질문: 최근 30일의 복습에서 놓친 질문을 많이 놓친 것부터. 누르면 레슨의 그 구간으로 간다.
 * 놓친 횟수만 말한다. 틀렸다는 판정이 아니라 다시 볼 곳의 목록이라 산호색을 쓰지 않는다
 */
function WeakSection({ questions }: { questions: WeakQuestion[] }) {
  return (
    <section className="card fade-up mx-4 mt-1 px-5 pt-5 pb-3" aria-labelledby="weak-title">
      <SectionTitle id="weak-title">자주 놓치는 질문</SectionTitle>
      {questions.length === 0 ? (
        <p className="mt-1.5 pb-2 text-[13px] leading-relaxed text-muted">최근 30일 동안 복습에서 놓친 질문이 없어요.</p>
      ) : (
        <>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">최근 30일의 복습에서 놓친 질문이에요. 누르면 레슨의 그 부분을 다시 읽어요.</p>
          <ul className="mt-2 divide-y divide-line">
            {questions.map((q) => (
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
          <TextButton href="/cards" className="text-accent-ink">
            놓친 질문부터 카드로 넘겨 보기
          </TextButton>
        </>
      )}
    </section>
  );
}

/** 과정별 기억률: 최근 30일의 복습에서 과정마다 기억한 비율. 낮은 과정부터 보여 주고, 표본이 모자라면 숫자를 주지 않는다 */
function UnitSection({ units }: { units: UnitRecall[] }) {
  const rows = unitRecallRows(units);
  return (
    <section className="card fade-up mx-4 mt-4 px-5 py-5" style={{ animationDelay: "50ms" }} aria-labelledby="unit-title">
      <SectionTitle id="unit-title">과정별 기억률</SectionTitle>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        {rows.length === 0
          ? "복습을 하면 과정마다 얼마나 기억하는지 여기에 보여요."
          : "최근 30일의 복습에서 기억한 비율이에요. 낮은 과정부터 보여 드려요."}
      </p>
      {rows.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {rows.map((r, i) => (
            <li key={r.unit} className="grid grid-cols-[minmax(0,104px)_1fr_56px] items-center gap-3">
              <span className="text-[13px] leading-snug text-muted">{r.unit}</span>
              <span className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                {r.percent !== null && r.percent > 0 && (
                  <span
                    className="grow-x bar-fill block h-full rounded-full"
                    style={{ width: `${Math.max(r.percent, 2)}%`, animationDelay: `${100 + i * 40}ms` }}
                  />
                )}
              </span>
              <span className="text-right text-[13px] tabular-nums">
                {r.percent === null ? (
                  <span className="text-[12px] text-soft">아직 없음</span>
                ) : (
                  <>
                    <b className="font-semibold text-ink">{r.percent}%</b>
                    <span className="sr-only">
                      , {r.total}번 가운데 {r.correct}번
                    </span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const CURVE_LABELS = ["배운 날", "1일", "3일", "7일", "18일"] as const;

/**
 * 내 기억 곡선: 배운 날의 정답률과 1일, 3일, 7일, 18일 복습의 통과율 (ADR-027).
 * 시안에 있던 "복습 없을 때 예상" 선은 측정한 값이 아니라서 넣지 않았다.
 */
function CurveSection({ report }: { report: Report }) {
  const { learnedDay, day1, day3, day7, day18 } = report.curve;
  const rates = [learnedDay, day1, day3, day7, day18];
  const values = rates.map(percent);
  const known = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  const W = 342;
  const H = 140;
  const xs = [8, 90, 171, 253, 334];
  const y = (v: number) => +(130 - v * 1.2).toFixed(1);
  const last = known.at(-1);

  return (
    <section className="card fade-up mx-4 mt-4 px-5 py-5" style={{ animationDelay: "100ms" }} aria-labelledby="curve-title">
      <SectionTitle id="curve-title">내 기억 곡선</SectionTitle>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        {last && last.i > 0 ? (
          <>
            배운 지 {CURVE_LABELS[last.i]} 뒤 확인에서 <b className="font-semibold text-ink">{last.v}%</b>를 꺼냈어요.
          </>
        ) : (
          "재확인을 하면 날짜별로 얼마나 남았는지 이어서 보여요."
        )}
      </p>
      {known.length > 0 && (
        <svg
          role="img"
          aria-label={`정답률: ${CURVE_LABELS.map((l, i) => `${l} ${values[i] ?? "기록 없음"}${values[i] === null ? "" : "%"}`).join(", ")}`}
          width="100%"
          viewBox={`0 0 ${W} ${H}`}
          className="mt-4 block"
        >
          <line x1="0" y1="10" x2={W} y2="10" stroke="var(--color-line)" />
          <line x1="0" y1="70" x2={W} y2="70" stroke="var(--color-line)" />
          <line x1="0" y1="130" x2={W} y2="130" stroke="var(--color-line-strong)" />
          {known.length > 1 && (
            <polyline
              points={known.map((p) => `${xs[p.i]},${y(p.v)}`).join(" ")}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {known.map((p) => (
            <g key={p.i}>
              <circle
                cx={xs[p.i]}
                cy={y(p.v)}
                r={p === last ? 4 : 2.5}
                fill={p === last ? "var(--color-accent)" : "#FFFFFF"}
                stroke="var(--color-accent)"
                strokeWidth="1.4"
              />
              <text
                x={xs[p.i]}
                y={y(p.v) - 9}
                textAnchor={p.i === 0 ? "start" : p.i === 3 ? "end" : "middle"}
                fontSize="11"
                fontWeight={p === last ? 600 : 400}
                fill={p === last ? "var(--color-accent-ink)" : "var(--color-soft)"}
              >
                {p.v}%
              </text>
            </g>
          ))}
        </svg>
      )}
      {/* 라벨은 곡선의 점과 같은 가로 자리에 둔다. 양 끝은 안쪽으로 붙이고 가운데는 점에 맞춘다 */}
      <div className="relative mt-1.5 h-8 text-[11px] text-soft">
        {CURVE_LABELS.map((label, i) => {
          const edge = i === 0 ? "" : i === CURVE_LABELS.length - 1 ? "-translate-x-full text-right" : "-translate-x-1/2 text-center";
          return (
            <div key={label} className={`absolute top-0 whitespace-nowrap ${edge}`} style={{ left: `${(xs[i] / W) * 100}%` }}>
              <div className="font-medium text-muted">{label}</div>
              <div>{rates[i].total > 0 ? `${rates[i].total}번` : "아직 없음"}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Chevron({ left }: { left?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} />
    </svg>
  );
}

function MonthButton({ label, left, disabled, onClick }: { label: string; left?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="relative flex size-8 items-center justify-center rounded-full text-sub before:absolute before:-inset-1.5 active:bg-surface disabled:text-faint disabled:active:bg-transparent"
    >
      <Chevron left={left} />
    </button>
  );
}

const DAY_NOTE: Record<StudyDay["mark"], string> = { done: "할 일을 다 함", some: "조금 함", none: "" };

/**
 * 학습한 날: 달력은 어느 날 했는지를, 아래 막대는 날마다 얼마나 했는지를 보여 준다 (2026-12-12, 잔디 대신).
 * 표시는 오늘 화면의 연속 학습 줄과 같다: 조금 한 날은 옅은 면에 체크, 다 한 날은 채운 면에 체크, 오늘은 테두리.
 * 기록을 받는 최근 26주 안에서 달을 넘겨 본다.
 * 날을 누르면 그날 학습한 양과 시간을 달력 아래에 말한다 (2026-12-12 사용자 의견: 시간을 달의 합계로만 보여 주지 말고 날마다도).
 * 달력의 칸에 시간을 적지 않은 것은 좁은 폰에서 칸마다 글이 두 줄이 되어 표시가 묻혀서다.
 * 학습한 시간은 화면이 잰 값이다 (lib/studyClock.ts). 재기 시작한 2026-12-12 전의 달처럼 잰 것이 없으면 그 문장을 보여 주지 않는다
 */
/** 달력에서 고른 날에 학습한 양과 시간. 시간은 잰 것이 있는 날에만 말한다 (재기 전의 날에는 없다) */
function DayDetail({ day, seconds }: { day: StudyDay; seconds: number }) {
  const amount = studyBarLabel(day);
  const time = seconds >= 60 ? durationLabel(seconds) : seconds > 0 ? "1분 미만" : "";
  return (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-surface px-3.5 py-3" aria-live="polite">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold">
          {dayLabel(day.date)}
          {day.isToday && <span className="ml-1.5 font-normal text-accent-ink">오늘</span>}
        </p>
        <p className="mt-0.5 text-[12px] text-muted">{amount || (time ? "답을 낸 것은 없어요" : "학습한 기록이 없어요")}</p>
      </div>
      {time && (
        <p className="shrink-0 text-right text-[12px] text-muted">
          학습한 시간
          <b className="block text-[15px] font-semibold text-ink tabular-nums">{time}</b>
        </p>
      )}
    </div>
  );
}

function CalendarSection({ input, studyTime }: { input: StudyInput; studyTime: Report["studyTime"] }) {
  const thisMonth = monthOf(input.today);
  const first = firstMonth(input.today);
  const [month, setMonth] = useState(thisMonth);
  const [picked, setPicked] = useState<string | null>(null);
  const days = studyDays(monthDates(month), input);
  const byDate = new Map(days.map((d) => [d.date, d]));
  // 고른 날이 지금 보는 달의 것이 아니면(달을 넘겼다) 그 달의 기본 날로 돌아간다
  const selectedDate = picked && monthOf(picked) === month ? picked : defaultDay(days);
  const selected = selectedDate ? byDate.get(selectedDate) : undefined;
  const secondsOn = new Map(studyTime.map((d) => [d.date, d.seconds]));
  const summary = monthSummary(days);
  const max = maxSize(days);
  const studied = durationLabel(monthSeconds(month, studyTime));
  const monthLabel = `${Number(month.slice(5))}월`;
  const title = month.slice(0, 4) === thisMonth.slice(0, 4) ? monthLabel : `${month.slice(0, 4)}년 ${monthLabel}`;

  return (
    <section className="card fade-up mx-4 mt-4 px-5 py-5" style={{ animationDelay: "150ms" }} aria-labelledby="calendar-title">
      <div className="flex items-center justify-between">
        <SectionTitle id="calendar-title">학습한 날</SectionTitle>
        <div className="-my-1.5 -mr-2 flex items-center gap-1">
          <MonthButton label="이전 달" left disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))} />
          <span className="min-w-[52px] text-center text-[13px] font-semibold tabular-nums" aria-live="polite">
            {title}
          </span>
          <MonthButton label="다음 달" disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))} />
        </div>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        {summary.studied === 0 ? (
          `${monthLabel}에는 학습한 날이 없어요.`
        ) : (
          <>
            {monthLabel}에 <b className="font-semibold text-ink">{summary.studied}일</b> 학습했고, 그 가운데 {summary.done}일은 그날 할 일을 다 했어요.
            {studied && (
              <>
                {" "}
                학습한 시간은 <b className="font-semibold text-ink">{studied}</b>이에요.
              </>
            )}
          </>
        )}
      </p>

      <div className="mt-4 grid grid-cols-7 gap-x-1 text-center text-[11px] text-soft" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <ol className="mt-2 grid grid-cols-7 gap-x-1 gap-y-2.5">
        {calendarWeeks(month)
          .flat()
          .map((date, i) => {
            const day = date ? byDate.get(date) : undefined;
            if (!day) return <li key={`blank-${i}`} aria-hidden="true" />;
            const n = Number(day.date.slice(8));
            const isSelected = day.date === selectedDate;
            const numberTone = isSelected
              ? "bg-ink font-semibold text-white"
              : day.isToday
                ? "font-semibold text-accent-ink"
                : day.future
                  ? "text-faint"
                  : "text-soft";
            return (
              <li key={day.date}>
                <button
                  type="button"
                  disabled={day.future}
                  aria-pressed={isSelected}
                  onClick={() => setPicked(day.date)}
                  className="flex w-full flex-col items-center gap-1 rounded-lg py-0.5 transition-transform active:scale-95 disabled:active:scale-100"
                >
                  <DayDot day={day} size="sm" />
                  <span className={`min-w-5 rounded-full px-1 text-[11px] tabular-nums ${numberTone}`}>
                    {n}
                    <span className="sr-only">
                      일{day.isToday ? " 오늘" : ""}
                      {day.mark === "none" ? "" : `, ${DAY_NOTE[day.mark]}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
      </ol>
      <div className="mt-3 flex gap-4 text-[12px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="flex size-3.5 items-center justify-center rounded-full bg-accent text-white">
            <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          할 일을 다 한 날
        </span>
        <span className="flex items-center gap-1.5">
          <span className="flex size-3.5 items-center justify-center rounded-full bg-memory-1 text-accent-ink">
            <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          조금 한 날
        </span>
      </div>

      {selected && <DayDetail day={selected} seconds={secondsOn.get(selected.date) ?? 0} />}

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[13px] text-muted">날마다 학습한 양</h3>
          <div className="flex gap-3 text-[12px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-accent-ink" aria-hidden="true" />
              레슨 <b className="font-semibold text-ink tabular-nums">{summary.lessons}</b>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-memory-2" aria-hidden="true" />
              복습 <b className="font-semibold text-ink tabular-nums">{summary.reviews}</b>
            </span>
          </div>
        </div>
        {/* key로 달이 바뀔 때 막대가 다시 차오르게 한다 */}
        <ol key={month} className="mt-3 flex h-[56px] gap-[2px]" aria-hidden="true">
          {days.map((day, i) => (
            <li key={day.date} className="min-w-0 flex-1" title={studyBarLabel(day) ? `${Number(day.date.slice(8))}일: ${studyBarLabel(day)}` : undefined}>
              <StudyBar day={day} max={max} delay={i * 12} />
            </li>
          ))}
        </ol>
        <div className="relative mt-1.5 h-4 text-[11px] text-soft tabular-nums" aria-hidden="true">
          {days.map((day, i) =>
            i % 7 === 0 ? (
              <span key={day.date} className="absolute top-0 -translate-x-1/2" style={{ left: `${((i + 0.5) / days.length) * 100}%` }}>
                {i + 1}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}
