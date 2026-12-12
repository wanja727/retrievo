"use client";

import { BottomNav } from "@/components/ui/BottomNav";
import { LoadError } from "@/components/ui/LoadError";
import { LoginGate } from "@/components/ui/LoginGate";
import type { StudyInput } from "@/lib/activity";
import { api, type Report, type UnitRecall } from "@/lib/api";
import { mockApi } from "@/lib/api/mock";
import { percent, unitRecallRows } from "@/lib/report";
import { currentSession } from "@/lib/session";
import { useRemote } from "@/lib/useRemote";
import { CalendarSection } from "./CalendarSection";

/** 로그인하지 않았으면 예시 기록으로 같은 화면을 그리고, 화면은 그것을 가린 채 로그인을 안내한다 (LoginGate) */
const fetchReport = async () => {
  const me = await currentSession();
  const source = me ? api : mockApi;
  const [report, lessons, concepts] = await Promise.all([source.report(), source.lessons(), source.concepts()]);
  return { report, lessons, concepts, guest: !me };
};

type ReportData = Awaited<ReturnType<typeof fetchReport>>;

/**
 * 기록 (2026-12-12 다시 설계). 오늘 화면이 지금 할 일과 요약을 맡고, 여기는 쌓인 것을 길게 보여 준다:
 * 학습한 날(달력, 열두 달, 학습한 양과 시간의 막대) → 내 기억 곡선 → 과정별 기억률 (같은 날 사용자가 순서를 정함).
 * 자주 놓치는 질문은 오늘 화면으로 옮겼다 (features/today/WeakQuestions.tsx).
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
        <LoginGate place="guest_report" note="학습한 날이 달력에 쌓이고, 며칠 뒤에도 얼마나 기억하는지를 보여 드려요.">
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
      <div className="contents lg:block">
        <CalendarSection input={input} studyTime={report.studyTime ?? []} />
      </div>
      <div className="contents lg:block lg:[&>:first-child]:mt-1">
        <CurveSection report={report} />
        <UnitSection units={report.unitRecall} />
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

/** 과정별 기억률: 최근 30일의 복습에서 과정마다 기억한 비율. 낮은 과정부터 보여 주고, 표본이 모자라면 숫자를 주지 않는다 */
function UnitSection({ units }: { units: UnitRecall[] }) {
  const rows = unitRecallRows(units);
  return (
    <section className="card fade-up mx-4 mt-4 px-5 py-5" style={{ animationDelay: "100ms" }} aria-labelledby="unit-title">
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
  // 위쪽에 숫자가 들어갈 자리(16)를 둔다. 없으면 100%에 가까운 점의 숫자가 그림 밖으로 나가 보이지 않는다 (2026-12-13)
  const TOP = 26;
  const BASE = TOP + 120;
  const H = BASE + 10;
  const xs = [8, 90, 171, 253, 334];
  const y = (v: number) => +(BASE - v * 1.2).toFixed(1);
  const last = known.at(-1);
  /**
   * 점마다 숫자를 둘 자리. 기본은 점 바로 위다. 양 끝의 숫자는 그림 안쪽으로 붙인다.
   * 선이 가파르면 숫자가 선에 걸려서 선이 지나지 않는 쪽으로 옮긴다: 가파르게 내려온 점은 오른쪽 위, 가파르게 올라갈 점은 왼쪽 위,
   * 골짜기와 가파르게 내려와 끝난 점은 아래. 그래도 스치는 선과 가로줄은 숫자의 흰 테두리가 가린다
   */
  const STEEP = 30;
  const labelAt = (n: number) => {
    const p = known[n];
    const cy = y(p.v);
    const fall = n > 0 ? cy - y(known[n - 1].v) : 0;
    const rise = n < known.length - 1 ? cy - y(known[n + 1].v) : 0;
    const first = p.i === 0;
    const end = p.i === xs.length - 1;
    const below =
      cy + 16 < BASE && ((fall > STEEP && rise > STEEP) || (end && fall > STEEP) || (first && rise > STEEP));
    const side = first || end || below ? 0 : fall > STEEP ? 1 : rise > STEEP ? -1 : 0;
    return {
      x: xs[p.i] + side * 5,
      y: below ? cy + 16 : cy - 9,
      anchor: first || side === 1 ? ("start" as const) : end || side === -1 ? ("end" as const) : ("middle" as const),
    };
  };

  return (
    <section className="card fade-up mx-4 mt-4 px-5 py-5" style={{ animationDelay: "50ms" }} aria-labelledby="curve-title">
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
          <line x1="0" y1={TOP} x2={W} y2={TOP} stroke="var(--color-line)" />
          <line x1="0" y1={TOP + 60} x2={W} y2={TOP + 60} stroke="var(--color-line)" />
          <line x1="0" y1={BASE} x2={W} y2={BASE} stroke="var(--color-line-strong)" />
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
            <circle
              key={p.i}
              cx={xs[p.i]}
              cy={y(p.v)}
              r={p === last ? 4 : 2.5}
              fill={p === last ? "var(--color-accent)" : "#FFFFFF"}
              stroke="var(--color-accent)"
              strokeWidth="1.4"
            />
          ))}
          {/* 숫자는 선과 점 위에 그리고, 흰 테두리로 아래에 깔린 선을 가린다 */}
          {known.map((p, n) => {
            const at = labelAt(n);
            return (
              <text
                key={p.i}
                x={at.x}
                y={at.y}
                textAnchor={at.anchor}
                fontSize="11"
                fontWeight={p === last ? 600 : 400}
                fill={p === last ? "var(--color-accent-ink)" : "var(--color-soft)"}
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {p.v}%
              </text>
            );
          })}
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
