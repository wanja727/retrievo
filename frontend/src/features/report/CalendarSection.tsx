"use client";

import { useState } from "react";
import { DayDot, StudyBar, studyBarLabel } from "@/components/ui/StudyBar";
import { LESSON_SIZE, maxSize, studyDays, type StudyDay, type StudyInput } from "@/lib/activity";
import type { Report } from "@/lib/api";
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
  monthTitle,
  shiftMonth,
  yearMonths,
} from "@/lib/report";

type View = "month" | "year";
type StudyTime = Report["studyTime"];

const DAY_NOTE: Record<StudyDay["mark"], string> = { done: "할 일을 다 함", some: "조금 함", none: "" };

/**
 * 학습한 날 (2026-12-12). 달로 보면 달력이 어느 날 했는지를, 해로 보면 열두 달의 작은 달력이 한 해의 흐름을 보여 준다.
 * 그 아래 막대 두 줄이 얼마나 했는지(레슨과 복습)와 얼마나 오래 했는지(학습한 시간)를 보여 준다. 해로 보면 막대는 달마다의 합이다.
 * - 표시는 오늘 화면의 연속 학습 줄과 같다 (DayDot)
 * - 달력의 날을 누르면 그날 학습한 양과 시간을 달력 아래에 말한다. 칸마다 시간을 적으면 좁은 폰에서 표시가 묻힌다
 * - 연간 보기는 잔디(53주를 한 줄로)가 아니라 달마다의 작은 달력이다: 320px에서 53칸은 칸이 4px라 읽을 수 없었고,
 *   달로 끊으면 옆으로 밀지 않고 한눈에 들어온다. 달을 누르면 그 달의 달력으로 간다 (같은 날 사용자 의견: 한눈에 보는 연간 보기)
 * - 학습한 시간은 화면이 잰 값이다 (lib/studyClock.ts). 잰 것이 없는 기간에는 시간의 문장과 막대를 그리지 않는다
 */
export function CalendarSection({ input, studyTime }: { input: StudyInput; studyTime: StudyTime }) {
  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(monthOf(input.today));
  return (
    <section className="card fade-up mx-4 mt-1 px-5 py-5" aria-labelledby="calendar-title">
      <div className="flex items-center justify-between">
        <h2 id="calendar-title" className="text-[15px] font-semibold tracking-[-0.2px]">
          학습한 날
        </h2>
        <div role="group" aria-label="보는 범위" className="-my-1 flex rounded-full bg-surface p-0.5">
          {(["month", "year"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`relative h-7 rounded-full border px-3 text-[13px] before:absolute before:-inset-y-2 before:inset-x-0 ${
                view === v ? "border-line bg-white font-semibold text-ink" : "border-transparent text-muted"
              }`}
            >
              {v === "month" ? "월간" : "연간"}
            </button>
          ))}
        </div>
      </div>
      {view === "month" ? (
        <MonthView input={input} studyTime={studyTime} month={month} onMonth={setMonth} />
      ) : (
        <YearView
          input={input}
          studyTime={studyTime}
          onOpen={(m) => {
            setMonth(m);
            setView("month");
          }}
        />
      )}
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

function Summary({ period, studied, done, seconds }: { period: string; studied: number; done: number; seconds: number }) {
  const time = durationLabel(seconds);
  return (
    <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
      {studied === 0 ? (
        `${period}는 학습한 날이 없어요.`
      ) : (
        <>
          {period} <b className="font-semibold text-ink">{studied}일</b> 학습했고, 그 가운데 {done}일은 그날 할 일을 다 했어요.
          {time && (
            <>
              {" "}
              학습한 시간은 <b className="font-semibold text-ink">{time}</b>이에요.
            </>
          )}
        </>
      )}
    </p>
  );
}

function CheckSwatch({ className }: { className: string }) {
  return (
    <span className={`flex size-3.5 items-center justify-center rounded-full ${className}`}>
      <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

function MonthView({
  input,
  studyTime,
  month,
  onMonth,
}: {
  input: StudyInput;
  studyTime: StudyTime;
  month: string;
  onMonth: (month: string) => void;
}) {
  const thisMonth = monthOf(input.today);
  const first = firstMonth(input.today);
  const [picked, setPicked] = useState<string | null>(null);
  const days = studyDays(monthDates(month), input);
  const byDate = new Map(days.map((d) => [d.date, d]));
  // 고른 날이 지금 보는 달의 것이 아니면(달을 넘겼다) 그 달의 기본 날로 돌아간다
  const selectedDate = picked && monthOf(picked) === month ? picked : defaultDay(days);
  const selected = selectedDate ? byDate.get(selectedDate) : undefined;
  const secondsOn = new Map(studyTime.map((d) => [d.date, d.seconds]));
  const summary = monthSummary(days);
  const monthLabel = `${Number(month.slice(5))}월`;
  const title = month.slice(0, 4) === thisMonth.slice(0, 4) ? monthLabel : `${month.slice(0, 4)}년 ${monthLabel}`;

  return (
    <>
      <div className="mt-3 -ml-2 flex items-center gap-1">
        <MonthButton label="이전 달" left disabled={month <= first} onClick={() => onMonth(shiftMonth(month, -1))} />
        <span className="min-w-[52px] text-center text-[13px] font-semibold tabular-nums" aria-live="polite">
          {title}
        </span>
        <MonthButton label="다음 달" disabled={month >= thisMonth} onClick={() => onMonth(shiftMonth(month, 1))} />
      </div>
      <Summary period={`${monthLabel}에`} studied={summary.studied} done={summary.done} seconds={monthSeconds(month, studyTime)} />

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
            const isSelected = day.date === selectedDate;
            const numberTone = isSelected
              ? "bg-accent-solid font-semibold text-white"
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
                    {Number(day.date.slice(8))}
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
          <CheckSwatch className="day-gem day-gem-sm" />할 일을 다 한 날
        </span>
        <span className="flex items-center gap-1.5">
          <CheckSwatch className="bg-memory-1 text-accent-ink" />
          조금 한 날
        </span>
      </div>

      {selected && <DayDetail day={selected} seconds={secondsOn.get(selected.date) ?? 0} />}

      <Charts
        key={month}
        unit="날마다"
        bars={days}
        seconds={days.map((d) => secondsOn.get(d.date) ?? 0)}
        labels={days.map((d, i) => (i % 7 === 0 ? String(i + 1) : null))}
        names={days.map((d) => `${Number(d.date.slice(8))}일`)}
        gap="gap-[2px]"
      />
    </>
  );
}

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

function YearView({ input, studyTime, onOpen }: { input: StudyInput; studyTime: StudyTime; onOpen: (month: string) => void }) {
  const thisMonth = monthOf(input.today);
  const months = yearMonths(input.today).map((month) => {
    const days = studyDays(monthDates(month), input);
    return { month, days, summary: monthSummary(days), seconds: monthSeconds(month, studyTime) };
  });
  const all = monthSummary(months.flatMap((m) => m.days));
  // 달마다의 합을 막대 하나로 그린다
  const bars: StudyDay[] = months.map((m) => ({
    date: `${m.month}-01`,
    lessons: m.summary.lessons,
    reviews: m.summary.reviews,
    size: m.summary.lessons * LESSON_SIZE + m.summary.reviews,
    mark: "none",
    isToday: false,
    future: false,
  }));

  return (
    <>
      <Summary
        period="최근 열두 달에"
        studied={all.studied}
        done={all.done}
        seconds={months.reduce((sum, m) => sum + m.seconds, 0)}
      />
      <ol className="mt-3 -mx-1 grid grid-cols-3 gap-x-1 gap-y-2 min-[400px]:grid-cols-4">
        {months.map((m, i) => {
          const title = monthTitle(m.month, i === 0 || m.month.endsWith("-01"));
          return (
            <li key={m.month}>
              <button
                type="button"
                onClick={() => onOpen(m.month)}
                aria-label={`${title}, ${m.summary.studied}일 학습. 달력으로 보기`}
                className="block w-full rounded-lg p-1.5 text-left active:bg-surface"
              >
                <span className={`block text-[11px] ${m.month === thisMonth ? "font-semibold text-accent-ink" : "text-soft"}`}>{title}</span>
                <span className="mt-1 grid grid-cols-7 gap-[2px]" aria-hidden="true">
                  {calendarWeeks(m.month)
                    .flat()
                    .map((date, c) => {
                      const day = date ? m.days.find((d) => d.date === date) : undefined;
                      const tone = !day
                        ? ""
                        : day.mark === "done"
                          ? "bg-accent"
                          : day.mark === "some"
                            ? "bg-memory-2"
                            : day.future
                              ? "bg-surface"
                              : "bg-line";
                      return <span key={c} className={`aspect-square rounded-[2px] ${tone} ${day?.isToday ? "outline outline-1 outline-offset-1 outline-accent" : ""}`} />;
                    })}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex gap-4 text-[12px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-accent" />할 일을 다 한 날
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-memory-2" />
          조금 한 날
        </span>
      </div>

      <Charts
        unit="달마다"
        bars={bars}
        seconds={months.map((m) => m.seconds)}
        labels={months.map((m) => String(Number(m.month.slice(5))))}
        names={months.map((m) => `${Number(m.month.slice(5))}월`)}
        gap="gap-1.5"
      />
    </>
  );
}

/**
 * 막대 두 줄: 학습한 양(레슨을 아래에, 복습을 위에)과 학습한 시간. 가로 자리가 같아서 아래의 눈금 하나를 함께 쓴다.
 * 시간은 잰 것이 하나도 없으면 그리지 않는다
 */
function Charts({
  unit,
  bars,
  seconds,
  labels,
  names,
  gap,
}: {
  unit: "날마다" | "달마다";
  bars: StudyDay[];
  seconds: number[];
  /** 눈금의 글. 글을 두지 않는 자리는 null */
  labels: (string | null)[];
  /** 막대 하나의 이름: "12일", "3월" */
  names: string[];
  gap: string;
}) {
  const max = maxSize(bars);
  const total = monthSummary(bars);
  const maxSeconds = Math.max(...seconds, 1);
  const totalTime = durationLabel(seconds.reduce((sum, s) => sum + s, 0));
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-[13px] text-muted">{unit} 학습한 양</h3>
        <div className="flex gap-3 text-[12px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-memory-2" aria-hidden="true" />
            복습 <b className="font-semibold text-ink tabular-nums">{total.reviews}</b>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-accent-ink" aria-hidden="true" />
            레슨 <b className="font-semibold text-ink tabular-nums">{total.lessons}</b>
          </span>
        </div>
      </div>
      <ol className={`mt-3 flex h-[56px] ${gap}`} aria-hidden="true">
        {bars.map((bar, i) => (
          <li key={bar.date} className="min-w-0 flex-1" title={studyBarLabel(bar) ? `${names[i]}: ${studyBarLabel(bar)}` : undefined}>
            <StudyBar day={bar} max={max} delay={i * 12} />
          </li>
        ))}
      </ol>

      {totalTime && (
        <>
          <div className="mt-5 flex items-baseline justify-between">
            <h3 className="text-[13px] text-muted">{unit} 학습한 시간</h3>
            <p className="text-[12px] text-muted">
              모두 <b className="font-semibold text-ink tabular-nums">{totalTime}</b>
            </p>
          </div>
          <ol className={`mt-3 flex h-[56px] ${gap}`} aria-hidden="true">
            {seconds.map((s, i) => (
              <li key={bars[i].date} className="flex h-full min-w-0 flex-1 items-end" title={s >= 60 ? `${names[i]}: ${durationLabel(s)}` : undefined}>
                {s > 0 ? (
                  <span
                    className="grow-y w-full rounded-md bg-accent"
                    style={{ height: `${Math.max((s / maxSeconds) * 100, 10)}%`, animationDelay: `${i * 12}ms` }}
                  />
                ) : (
                  <span className={`h-1 w-full rounded-md ${bars[i].future ? "" : "bg-line"}`} />
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="relative mt-1.5 h-4 text-[11px] text-soft tabular-nums" aria-hidden="true">
        {labels.map((label, i) =>
          label === null ? null : (
            <span key={i} className="absolute top-0 -translate-x-1/2" style={{ left: `${((i + 0.5) / labels.length) * 100}%` }}>
              {label}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
