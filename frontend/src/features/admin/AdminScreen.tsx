"use client";

import { notFound } from "next/navigation";
import { Fragment, useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import {
  api,
  ApiError,
  type AdminCount,
  type AdminMetrics,
  type AdminOverrideDetail,
  type AdminOverrideRow,
  type AdminRate,
} from "@/lib/api";
import { compactNumber, formatWon, kstDateTime, monthDay, ratePercent } from "@/lib/admin";
import { excludeThisBrowser } from "@/lib/analytics";
import { useCountUp } from "@/lib/useCountUp";
import { useRemote } from "@/lib/useRemote";

/** 관리자가 아니면 null. 화면은 없는 주소처럼 404를 보여 준다 */
const fetchMetrics = async (): Promise<AdminMetrics | null> => {
  try {
    const m = await api.adminMetrics();
    // 지표가 열렸으면 운영자의 브라우저다. 이 브라우저의 방문은 방문 통계에서 뺀다
    excludeThisBrowser();
    // 프런트가 백엔드보다 먼저 배포된 동안에는 날짜별 숫자가 없을 수 있다
    return { ...m, daily: m.daily ?? [] };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

/**
 * 운영 지표 (/admin). 운영자 한 명이 데스크톱에서 보는 읽기 전용 화면이다. 쓰기 기능은 없다.
 * 사용자 앱과 달리 폰 폭에 맞추지 않고, 지표를 한 화면에 모은다 (2026-12-02, 후보 세 가지 가운데 A안).
 * 맨 위에 핵심 숫자 6개, 그 아래에 최근 30일의 날짜별 막대, 재방문과 학습과 AI 채점 세 칸, 채점 정정 표 순이다.
 * 숫자만 늘어놓지 않고 그림으로 보여 준다: 비율은 고리, 흐름은 막대, 주별 재방문은 진해지는 칸 (2026-12-02).
 * 색은 라벤더 한 가지의 단계만 쓴다. 민트와 산호는 판정 색이라 쓰지 않는다.
 * 지표의 정의는 ⓘ에 마우스를 올리거나 초점을 주면 보인다. 학습자의 닉네임과 답은 가려 두고 한 건씩 열어 본다
 */
export function AdminScreen() {
  const [state, retry] = useRemote(fetchMetrics);

  if (state.status === "error") {
    return <LoadError what="지표를" message={state.message} onRetry={retry} />;
  }
  if (state.status === "ready" && state.data === null) notFound();
  const m = state.status === "ready" ? state.data : null;

  return (
    <main className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[1200px] px-8 pt-6 pb-12">
        <header className="flex items-baseline justify-between">
          <h1 className="text-[20px] font-semibold tracking-[-0.3px]">운영 지표</h1>
          {m && (
            <p className="text-[13px] text-soft">
              {kstDateTime(m.generatedAt)} 기준. 최근 7일은 {monthDay(m.recentFrom)}부터 오늘까지예요
            </p>
          )}
        </header>
        {!m ? (
          <div aria-busy="true" aria-label="불러오는 중">
            <div className="mt-5 grid grid-cols-3 gap-3 lg:grid-cols-6">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="card h-[104px]" />
              ))}
            </div>
            <div className="card mt-3 h-[218px]" />
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              <div className="card h-72" />
              <div className="card h-72" />
              <div className="card h-72" />
            </div>
          </div>
        ) : (
          <div className="fade-up">
            <Kpis m={m} />
            {m.daily.length > 0 && <TrendCard m={m} />}
            <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
              <RetentionCard m={m} />
              <LearningCard m={m} />
              <GradingCard m={m} />
            </div>
            <OverridesCard m={m} />
            <p className="mt-4 text-[12px] text-soft">
              날짜는 한국 시간 새벽 4시에 바뀌어요.
              {m.excludedAdmins > 0 &&
                ` 관리자 계정 ${m.excludedAdmins}개는 사용자와 학습 지표에서 뺐어요. AI 채점과 채점 정정은 모두 셌어요.`}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

const TIP_ALIGN = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0",
} as const;

/** 지표의 정의. ⓘ에 마우스를 올리거나 키보드로 초점을 주면 보인다. 화면 양 끝의 것은 안쪽으로 펼친다 */
function Info({ align = "center", children }: { align?: keyof typeof TIP_ALIGN; children: React.ReactNode }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        aria-label="정의 보기"
        className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-[12px] leading-none text-faint hover:text-accent-ink focus-visible:text-accent-ink"
      >
        ⓘ
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-6 ${TIP_ALIGN[align]} z-10 hidden w-64 rounded-xl border border-line-strong bg-white px-3 py-2.5 text-left text-[12px] leading-relaxed font-normal text-muted group-focus-within:block group-hover:block`}
      >
        {children}
      </span>
    </span>
  );
}

/** 0에서 올라가며 나타나는 숫자. 값이 쌓였다는 것을 보여 준다 */
function Num({ value, format = (n) => n.toLocaleString("ko-KR") }: { value: number; format?: (n: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

const RING_R = 15;
const RING_LENGTH = 2 * Math.PI * RING_R;

/** 비율을 고리로. percent가 null이면 빈 고리 */
function Ring({ percent, hero = false }: { percent: number | null; hero?: boolean }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" className="shrink-0" aria-hidden="true">
      <circle cx="20" cy="20" r={RING_R} fill="none" stroke={hero ? "var(--color-memory-1)" : "var(--color-line)"} strokeWidth="5" />
      {percent !== null && percent > 0 && (
        <circle
          className="ring-draw"
          cx="20"
          cy="20"
          r={RING_R}
          fill="none"
          stroke={hero ? "var(--color-accent-ink)" : "var(--color-accent)"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - percent / 100)}
          transform="rotate(-90 20 20)"
          style={{ "--ring-length": RING_LENGTH } as React.CSSProperties}
        />
      )}
    </svg>
  );
}

/** 타일 안의 작은 막대: 최근 14일의 흐름. 숫자는 타일의 큰 숫자와 아래 그래프가 말한다 */
function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 0);
  return (
    <div className="flex h-7 min-w-0 items-end justify-end gap-[2px] overflow-hidden" aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          className={`grow-y w-[4px] shrink-0 rounded-t-[2px] ${i === values.length - 1 ? "bg-accent" : "bg-memory-2"}`}
          style={{ height: max === 0 || v === 0 ? 2 : `${Math.max(8, (v / max) * 100)}%`, opacity: v === 0 ? 0.45 : 1 }}
        />
      ))}
    </div>
  );
}

const SPARK_DAYS = 14;

/** 맨 위 핵심 숫자 6개. 7일 재방문율은 지금 가장 보려는 숫자라 대표 숫자 면(라벤더)에 둔다 */
function Kpis({ m }: { m: AdminMetrics }) {
  const day1 = ratePercent(m.retention.day1);
  const day7 = ratePercent(m.retention.day7);
  const recent = m.daily.slice(-SPARK_DAYS);
  const percent = (n: number) => `${n}%`;
  return (
    <dl className="mt-5 grid grid-cols-3 gap-3 lg:grid-cols-6">
      <Kpi
        label="가입자"
        value={<Num value={m.users.total} />}
        sub={`최근 7일 +${m.users.joinedRecent}`}
        visual={<Spark values={recent.map((d) => d.joined)} />}
        align="start"
        info="관리자 계정은 빼고 세요. 막대는 최근 14일 동안 날마다 가입한 사람이에요."
      />
      <Kpi
        label="오늘 답한 사람"
        value={<Num value={m.users.today} />}
        sub={m.users.total > 0 ? `가입자의 ${Math.round((m.users.today / m.users.total) * 100)}%` : undefined}
        info="오늘 문제를 풀거나 핵심 질문에 직접 답한 사람이에요."
      />
      <Kpi
        label="이번 주 답한 사람"
        value={<Num value={m.users.thisWeek} />}
        sub={`${monthDay(m.weekStart)}부터`}
        info="이번 주 월요일부터 문제를 풀거나 핵심 질문에 직접 답한 사람이에요."
      />
      <Kpi
        label="1일 재방문율"
        value={day1 === null ? "–" : <Num value={day1} format={percent} />}
        sub={rateSub(m.retention.day1)}
        visual={<Ring percent={day1} />}
        info="레슨에서 처음 배운 날의 다음 날에 다시 답을 낸 비율이에요. 다음 날이 아직 끝나지 않은 사람은 빼요."
      />
      <Kpi
        label="7일 재방문율"
        value={day7 === null ? "–" : <Num value={day7} format={percent} />}
        sub={rateSub(m.retention.day7)}
        visual={<Ring percent={day7} hero />}
        hero
        info="처음 배운 날부터 6~8일 뒤 가운데 하루라도 다시 답을 낸 비율이에요. 8일 뒤가 아직 끝나지 않은 사람은 빼요."
      />
      <Kpi
        label="AI 채점 비용"
        value={<Num value={m.grading.costWon} format={formatWon} />}
        sub={`최근 7일 ${formatWon(m.grading.costWonRecent)}`}
        visual={<Spark values={recent.map((d) => d.costWon)} />}
        align="end"
        info="토큰에 모델 단가를 곱하고 1달러를 1,400원으로 어림했어요. 실제 청구액은 Anthropic 콘솔에서 봐요. 막대는 최근 14일의 하루 비용이에요."
      />
    </dl>
  );
}

function rateSub(rate: AdminRate): string {
  return rate.eligible > 0 ? `${rate.eligible}명 중 ${rate.returned}명` : "아직 잴 사람이 없어요";
}

function Kpi({
  label,
  value,
  sub,
  visual,
  hero = false,
  align,
  info,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  /** 숫자 옆의 작은 그림 (고리, 막대) */
  visual?: React.ReactNode;
  hero?: boolean;
  align?: keyof typeof TIP_ALIGN;
  info: string;
}) {
  return (
    <div className={`${hero ? "hero rounded-[20px]" : "card"} flex flex-col px-3.5 py-3.5`}>
      <dt className="flex items-center gap-1 text-[13px] whitespace-nowrap text-muted">
        {label}
        <Info align={align}>{info}</Info>
      </dt>
      <dd className="mt-1 flex items-end justify-between gap-2">
        <span className={`text-[28px] leading-tight font-semibold tracking-[-0.8px] tabular-nums ${hero ? "text-accent-ink" : ""}`}>
          {value}
        </span>
        {visual}
      </dd>
      <dd className="mt-0.5 text-[12px] text-soft">{sub ?? " "}</dd>
    </div>
  );
}

const TRENDS = [
  { key: "active", label: "답한 사람", unit: "명", info: "그날 문제를 풀거나 핵심 질문에 직접 답한 사람이에요. 관리자는 빼요." },
  { key: "joined", label: "가입", unit: "명", info: "그날 가입한 사람이에요. 관리자는 빼요." },
  { key: "graded", label: "AI 채점", unit: "개", info: "그날 모델이 채점한 답이에요. 모든 사용자를 세요." },
] as const;

type TrendKey = (typeof TRENDS)[number]["key"];

/** 최근 30일의 날짜별 막대. 볼 숫자 하나를 골라서 본다. 막대에 마우스를 올리면 그날의 값이 보인다 */
function TrendCard({ m }: { m: AdminMetrics }) {
  const [key, setKey] = useState<TrendKey>("active");
  const trend = TRENDS.find((t) => t.key === key)!;
  const values = m.daily.map((d) => d[key]);
  const max = Math.max(...values, 1);
  const total = values.reduce((sum, v) => sum + v, 0);
  const peak = m.daily.reduce((best, d) => (d[key] > best[key] ? d : best), m.daily[0]);
  const last = m.daily.length - 1;
  return (
    <section className="card mt-3 px-5 py-4" aria-label="날짜별 추세">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1 text-[15px] font-semibold tracking-[-0.2px]">
          최근 {m.daily.length}일 {trend.label}
          <Info align="start">{trend.info} 날짜는 새벽 4시에 바뀌어요.</Info>
        </h2>
        <div className="flex gap-1.5" role="group" aria-label="볼 숫자">
          {TRENDS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={t.key === key}
              onClick={() => setKey(t.key)}
              className={`rounded-full border px-3 py-1 text-[12px] font-medium ${
                t.key === key ? "border-accent-line bg-accent-soft text-accent-ink" : "border-line text-muted hover:bg-surface"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-[12px] text-soft">
        {total === 0
          ? "아직 기록이 없어요."
          : `가장 많은 날은 ${monthDay(peak.date)}, ${peak[key].toLocaleString("ko-KR")}${trend.unit}이에요.`}
      </p>
      <div
        key={key}
        role="img"
        aria-label={`최근 ${m.daily.length}일 ${trend.label}. 오늘 ${values[last]}${trend.unit}, 가장 많은 날 ${peak[key]}${trend.unit}`}
        className="relative mt-3 flex h-[112px] items-stretch gap-[3px] border-b border-line-strong"
      >
        {m.daily.map((d, i) => (
          <div key={d.date} className="group relative flex flex-1 items-end justify-center hover:bg-surface">
            <span
              className={`grow-y w-full max-w-[22px] rounded-t-[4px] ${i === last ? "bg-accent" : "bg-memory-2"}`}
              style={{ height: d[key] === 0 ? 0 : `${Math.max(4, (d[key] / max) * 100)}%`, animationDelay: `${i * 12}ms` }}
            />
            <span
              className={`pointer-events-none absolute -top-7 z-10 hidden rounded-lg border border-line-strong bg-white px-2 py-1 text-[12px] whitespace-nowrap text-ink tabular-nums group-hover:block ${
                i < 3 ? "left-0" : i > last - 3 ? "right-0" : "left-1/2 -translate-x-1/2"
              }`}
            >
              {monthDay(d.date)}{" "}
              <b className="font-semibold">
                {d[key].toLocaleString("ko-KR")}
                {trend.unit}
              </b>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] text-[11px] text-soft tabular-nums" aria-hidden="true">
        {m.daily.map((d, i) => (
          <span key={d.date} className="relative h-4 flex-1">
            {(i === last || (last - i) % 7 === 0) && (
              <span className={`absolute whitespace-nowrap ${i === last ? "right-0 font-medium text-accent-ink" : "left-1/2 -translate-x-1/2"}`}>
                {i === last ? "오늘" : `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`}
              </span>
            )}
          </span>
        ))}
      </div>
    </section>
  );
}

function Card({ title, info, children }: { title: string; info: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card px-5 py-4" aria-label={title}>
      <h2 className="flex items-center gap-1 text-[15px] font-semibold tracking-[-0.2px]">
        {title}
        <Info>{info}</Info>
      </h2>
      {children}
    </section>
  );
}

const TH = "pb-2 text-[12px] font-medium text-soft";
const ROW = "border-t border-line";

/** 주별 재방문: 비율이 높을수록 칸이 진해진다 (기억 지도와 같은 단계). 사람이 없는 주는 뺀다 */
function RetentionCard({ m }: { m: AdminMetrics }) {
  const cohorts = m.retention.cohorts.filter((c) => c.learners > 0);
  return (
    <Card
      title="처음 배운 주별 재방문"
      info="처음 배운 날이 그 주(월요일부터)인 사람들의 재방문율이에요. 처음 배운 날은 레슨에서 복습 일정이 처음 생긴 날이에요. 높을수록 칸이 진해요. 잴 날이 지나지 않으면 –로 보여요."
    >
      {cohorts.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted">최근 {m.retention.cohorts.length}주 동안 처음 배운 사람이 없어요.</p>
      ) : (
        <table className="mt-2 w-full border-separate border-spacing-x-1 border-spacing-y-1 text-[13px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className="pb-1 text-left text-[12px] font-medium text-soft">주</th>
              <th scope="col" className="pb-1 text-right text-[12px] font-medium text-soft">사람</th>
              <th scope="col" className="w-[32%] pb-1 text-center text-[12px] font-medium text-soft">1일</th>
              <th scope="col" className="w-[32%] pb-1 text-center text-[12px] font-medium text-soft">7일</th>
            </tr>
          </thead>
          <tbody>
            {cohorts.map((c) => (
              <tr key={c.weekStart}>
                <th scope="row" className="text-left font-normal whitespace-nowrap text-muted">
                  {monthDay(c.weekStart)}~
                </th>
                <td className="pr-1 text-right whitespace-nowrap">{c.learners}명</td>
                <RateCell rate={c.day1} />
                <RateCell rate={c.day7} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** 비율에 따른 칸의 색. 진한 면에는 흰 글자를 얹는다 */
function heat(percent: number): string {
  if (percent >= 75) return "bg-accent-solid text-white";
  if (percent >= 50) return "bg-memory-2 text-ink";
  if (percent >= 25) return "bg-memory-1 text-ink";
  return "bg-surface text-ink";
}

function RateCell({ rate }: { rate: AdminRate }) {
  const p = ratePercent(rate);
  if (p === null) return <td className="rounded-lg bg-surface py-1.5 text-center text-faint">–</td>;
  return (
    <td className={`rounded-lg py-1.5 text-center whitespace-nowrap ${heat(p)}`} title={`${rate.eligible}명 중 ${rate.returned}명`}>
      <span className="font-semibold">{p}%</span>
      <span className="ml-1.5 hidden text-[11px] xl:inline">
        {rate.eligible}명 중 {rate.returned}
      </span>
    </td>
  );
}

/** 항목 한 줄: 전체 숫자와 최근 7일에 늘어난 만큼. 막대는 전체 가운데 최근 7일이 차지하는 몫 */
function GrowthRow({ label, count }: { label: string; count: AdminCount }) {
  const share = count.total > 0 ? Math.min(100, (count.recent / count.total) * 100) : 0;
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums">
          <b className="text-[15px] font-semibold">{count.total.toLocaleString("ko-KR")}</b>
          <span className="ml-2 text-[12px] text-accent-ink">최근 7일 +{count.recent.toLocaleString("ko-KR")}</span>
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        {share > 0 && <div className="bar-fill grow-x h-full rounded-full" style={{ width: `${share}%` }} />}
      </div>
    </li>
  );
}

function LearningCard({ m }: { m: AdminMetrics }) {
  const l = m.learning;
  const pass = l.reviews.total > 0 ? Math.round((l.reviewsPassed.total / l.reviews.total) * 100) : null;
  return (
    <Card
      title="학습"
      info={
        <>
          끝낸 레슨: 사용자마다 레슨의 개념을 모두 배운 것이에요. 날짜는 마지막 개념을 배운 날이에요.
          <br />
          복습: 1, 3, 7, 18일 복습에 답한 것이에요. 그날의 첫 답만 세요.
          <br />
          졸업한 핵심 질문: 18일 복습까지 통과한 질문이에요. 사용자마다 따로 세요.
          <br />
          막대는 전체 가운데 최근 7일에 생긴 몫이에요.
        </>
      }
    >
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3">
        <Ring percent={pass} />
        <div>
          <p className="text-[12px] text-muted">복습 통과율</p>
          <p className="text-[20px] leading-tight font-semibold tracking-[-0.4px] tabular-nums">
            {pass === null ? "–" : `${pass}%`}
            {pass !== null && (
              <span className="ml-2 text-[12px] font-normal tracking-normal text-soft">
                {l.reviews.total.toLocaleString("ko-KR")}번 중 {l.reviewsPassed.total.toLocaleString("ko-KR")}번
              </span>
            )}
          </p>
        </div>
      </div>
      <ul className="mt-1 divide-y divide-line">
        <GrowthRow label="끝낸 레슨" count={l.lessons} />
        <GrowthRow label="복습" count={l.reviews} />
        <GrowthRow label="졸업한 핵심 질문" count={l.graduated} />
      </ul>
    </Card>
  );
}

function GradingCard({ m }: { m: AdminMetrics }) {
  const g = m.grading;
  const unpriced = g.models.filter((model) => model.costWon === null).map((model) => model.model);
  const each = g.answers.total > 0 ? g.costWon / g.answers.total : null;
  const trouble = g.failed.total + g.limited.total;
  return (
    <Card
      title="AI 채점"
      info={
        <>
          핵심 질문에 글이나 음성으로 답해 모델이 채점한 것이에요.
          <br />
          채점 실패: 모델을 부를 수 없어 채점하지 못한 답(키 만료, 시간 초과 등)이에요. 학습자는 스스로 체크하기로 넘어가요.
          <br />
          한도 초과: 하루 채점 한도를 넘어 막은 답이에요.
        </>
      }
    >
      <div className="mt-3 rounded-2xl bg-surface px-3.5 py-3">
        <p className="text-[12px] text-muted">답 하나에 드는 비용</p>
        <p className="text-[20px] leading-tight font-semibold tracking-[-0.4px] tabular-nums">
          {each === null ? "–" : `약 ${each < 1 ? each.toFixed(2) : Math.round(each).toLocaleString("ko-KR")}원`}
          <span className="ml-2 text-[12px] font-normal tracking-normal text-soft">
            오늘 {g.today.toLocaleString("ko-KR")}개 채점
          </span>
        </p>
      </div>
      <ul className="mt-1">
        <GrowthRow label="채점한 답" count={g.answers} />
      </ul>
      {trouble === 0 ? (
        <p className="flex items-center gap-2 border-t border-line pt-2.5 text-[13px] text-muted">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent-solid text-[10px] font-bold text-white" aria-hidden="true">
            ✓
          </span>
          채점하지 못한 답이 없어요.
        </p>
      ) : (
        <table className="w-full border-t border-line text-[13px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${TH} pt-2.5 text-left`}>채점하지 못한 답</th>
              <th scope="col" className={`${TH} pt-2.5 text-right`}>전체</th>
              <th scope="col" className={`${TH} pt-2.5 text-right`}>최근 7일</th>
            </tr>
          </thead>
          <tbody>
            {[
              { label: "채점 실패", count: g.failed },
              { label: "한도 초과", count: g.limited },
            ].map((r) => (
              <tr key={r.label} className={ROW}>
                <th scope="row" className="py-1.5 text-left font-normal text-muted">{r.label}</th>
                <td className="py-1.5 text-right font-semibold">{r.count.total.toLocaleString("ko-KR")}</td>
                <td className={`py-1.5 text-right ${r.count.recent > 0 ? "font-semibold text-accent-ink" : "text-faint"}`}>
                  {r.count.recent.toLocaleString("ko-KR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2.5 text-[12px] leading-relaxed text-soft">
        토큰은 입력 {compactNumber(g.inputTokens)}, 출력 {compactNumber(g.outputTokens)}이에요.
        {unpriced.length > 0 && ` 단가를 모르는 모델(${unpriced.join(", ")})은 비용에서 뺐어요.`}
      </p>
    </Card>
  );
}

function OverridesCard({ m }: { m: AdminMetrics }) {
  const { count, recent } = m.overrides;
  return (
    <section className="card mt-3 px-5 py-4" aria-label="채점 정정">
      <h2 className="flex items-center gap-1 text-[15px] font-semibold tracking-[-0.2px]">
        채점 정정
        <span className="ml-1 text-[13px] font-normal text-soft">
          전체 {count.total}건, 최근 7일 {count.recent}건
        </span>
        <Info>
          학습자가 &ldquo;빠졌어요&rdquo; 판정을 &ldquo;맞게 말했어요&rdquo;로 바로잡은 것이에요. 자주 뒤집히는 포인트는 문장을
          고칠 후보예요. 닉네임과 답은 가려 두었어요.
        </Info>
      </h2>
      {recent.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted">아직 정정한 판정이 없어요.</p>
      ) : (
        <table className="mt-3 w-full table-fixed text-[13px]">
          <colgroup>
            <col className="w-[110px]" />
            <col className="w-[30%]" />
            <col />
            <col className="w-[96px]" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={`${TH} text-left`}>때</th>
              <th scope="col" className={`${TH} text-left`}>질문</th>
              <th scope="col" className={`${TH} text-left`}>정정한 포인트와 채점 코멘트</th>
              <th scope="col" className={`${TH} text-right`}>학습자의 답</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((row) => (
              <OverrideRow key={row.id} row={row} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

type Reveal = { status: "hidden" } | { status: "loading" } | { status: "shown"; detail: AdminOverrideDetail } | { status: "error" };

function OverrideRow({ row }: { row: AdminOverrideRow }) {
  const [reveal, setReveal] = useState<Reveal>({ status: "hidden" });

  const toggle = async () => {
    if (reveal.status === "shown") {
      setReveal({ status: "hidden" });
      return;
    }
    setReveal({ status: "loading" });
    try {
      setReveal({ status: "shown", detail: await api.adminOverride(row.id) });
    } catch {
      setReveal({ status: "error" });
    }
  };

  return (
    <Fragment>
      <tr className={`${ROW} align-top`}>
        <td className="py-2.5 pr-3 text-muted tabular-nums">{kstDateTime(row.createdAt)}</td>
        <td className="py-2.5 pr-4">
          <p className="leading-snug font-semibold">{row.questionText}</p>
          <p className="mt-0.5 font-mono text-[11px] break-all text-soft">{row.questionKey}</p>
        </td>
        <td className="py-2.5 pr-4 leading-relaxed">
          <p>
            <span className="text-soft">포인트 {row.pointIndex + 1}</span> {row.pointText}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">{row.graderComment}</p>
        </td>
        <td className="py-2.5 text-right">
          <button
            type="button"
            onClick={toggle}
            disabled={reveal.status === "loading"}
            aria-expanded={reveal.status === "shown"}
            className="rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium whitespace-nowrap text-accent-ink hover:bg-accent-soft active:bg-accent-soft disabled:text-faint"
          >
            {reveal.status === "shown" ? "다시 가리기" : reveal.status === "loading" ? "불러오는 중" : "답 보기"}
          </button>
        </td>
      </tr>
      {reveal.status === "shown" && (
        <tr>
          <td />
          <td colSpan={3} className="pb-3">
            <div className="rounded-2xl bg-surface px-4 py-3 leading-relaxed">
              <p className="text-[12px] text-soft">{reveal.detail.nickname}의 답</p>
              <p className="mt-0.5 whitespace-pre-wrap">{reveal.detail.answerText}</p>
            </div>
          </td>
        </tr>
      )}
      {reveal.status === "error" && (
        <tr>
          <td />
          <td colSpan={3} className="pb-3 text-[12px] text-muted">
            답을 불러오지 못했어요.
          </td>
        </tr>
      )}
    </Fragment>
  );
}
