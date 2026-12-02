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
import { useRemote } from "@/lib/useRemote";

/** 관리자가 아니면 null. 화면은 없는 주소처럼 404를 보여 준다 */
const fetchMetrics = async (): Promise<AdminMetrics | null> => {
  try {
    return await api.adminMetrics();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

/**
 * 운영 지표 (/admin). 운영자 한 명이 데스크톱에서 보는 읽기 전용 화면이다. 쓰기 기능은 없다.
 * 사용자 앱과 달리 폰 폭에 맞추지 않고, 지표를 한 화면에 모은다 (2026-12-02, 후보 세 가지 가운데 A안).
 * 맨 위에 핵심 숫자 6개, 그 아래에 재방문, 학습, AI 채점을 세 칸으로 두고, 채점 정정만 아래 표로 둔다.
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
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              <div className="card h-72" />
              <div className="card h-72" />
              <div className="card h-72" />
            </div>
          </div>
        ) : (
          <div className="fade-up">
            <Kpis m={m} />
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

/** 맨 위 핵심 숫자 6개. 7일 재방문율은 지금 가장 보려는 숫자라 대표 숫자 면(라벤더)에 둔다 */
function Kpis({ m }: { m: AdminMetrics }) {
  const day1 = ratePercent(m.retention.day1);
  const day7 = ratePercent(m.retention.day7);
  return (
    <dl className="mt-5 grid grid-cols-3 gap-3 lg:grid-cols-6">
      <Kpi label="가입자" value={m.users.total.toLocaleString("ko-KR")} sub={`최근 7일 +${m.users.joinedRecent}`} align="start">
        관리자 계정은 빼고 세요.
      </Kpi>
      <Kpi label="오늘 답한 사람" value={m.users.today.toLocaleString("ko-KR")}>
        오늘 문제를 풀거나 핵심 질문에 직접 답한 사람이에요.
      </Kpi>
      <Kpi label="이번 주 답한 사람" value={m.users.thisWeek.toLocaleString("ko-KR")} sub={`${monthDay(m.weekStart)}부터`}>
        이번 주 월요일부터 문제를 풀거나 핵심 질문에 직접 답한 사람이에요.
      </Kpi>
      <Kpi label="1일 재방문율" value={day1 === null ? "–" : `${day1}%`} sub={rateSub(m.retention.day1)}>
        레슨에서 처음 배운 날의 다음 날에 다시 답을 낸 비율이에요. 다음 날이 아직 끝나지 않은 사람은 빼요.
      </Kpi>
      <Kpi label="7일 재방문율" value={day7 === null ? "–" : `${day7}%`} sub={rateSub(m.retention.day7)} hero>
        처음 배운 날부터 6~8일 뒤 가운데 하루라도 다시 답을 낸 비율이에요. 8일 뒤가 아직 끝나지 않은 사람은 빼요.
      </Kpi>
      <Kpi label="AI 채점 비용" value={formatWon(m.grading.costWon)} sub={`최근 7일 ${formatWon(m.grading.costWonRecent)}`} align="end">
        토큰에 모델 단가를 곱하고 1달러를 1,400원으로 어림했어요. 실제 청구액은 Anthropic 콘솔에서 봐요.
      </Kpi>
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
  hero = false,
  align,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  hero?: boolean;
  align?: keyof typeof TIP_ALIGN;
  children: React.ReactNode;
}) {
  return (
    <div className={`${hero ? "hero rounded-[20px]" : "card"} flex flex-col px-3.5 py-3.5`}>
      <dt className="flex items-center gap-1 text-[13px] whitespace-nowrap text-muted">
        {label}
        <Info align={align}>{children}</Info>
      </dt>
      <dd className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.8px] tabular-nums">{value}</dd>
      <dd className="mt-0.5 text-[12px] text-soft">{sub ?? " "}</dd>
    </div>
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

function RetentionCard({ m }: { m: AdminMetrics }) {
  return (
    <Card
      title="처음 배운 주별 재방문"
      info="처음 배운 날이 그 주(월요일부터)인 사람들의 재방문율이에요. 처음 배운 날은 레슨에서 복습 일정이 처음 생긴 날이에요. 잴 날이 지나지 않으면 –로 보여요."
    >
      <table className="mt-3 w-full text-[13px] tabular-nums">
        <thead>
          <tr>
            <th scope="col" className={`${TH} text-left`}>주</th>
            <th scope="col" className={`${TH} text-right`}>사람</th>
            <th scope="col" className={`${TH} text-right`}>1일</th>
            <th scope="col" className={`${TH} text-right`}>7일</th>
          </tr>
        </thead>
        <tbody>
          {m.retention.cohorts.map((c) => (
            <tr key={c.weekStart} className={ROW}>
              <th scope="row" className="py-2 text-left font-normal text-muted">
                {monthDay(c.weekStart)}~
              </th>
              <td className={`py-2 text-right ${c.learners === 0 ? "text-faint" : ""}`}>{c.learners}</td>
              <td className="py-2 text-right">
                <RateCell rate={c.day1} />
              </td>
              <td className="py-2 text-right">
                <RateCell rate={c.day7} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function RateCell({ rate }: { rate: AdminRate }) {
  const p = ratePercent(rate);
  if (p === null) return <span className="text-faint">–</span>;
  return (
    <span title={`${rate.eligible}명 중 ${rate.returned}명`}>
      {p}%<span className="ml-1 text-[11px] text-soft">{rate.returned}/{rate.eligible}</span>
    </span>
  );
}

/** 항목마다 전체와 최근 7일 두 칸 */
function CountTable({ rows }: { rows: { label: string; count: AdminCount; won?: boolean }[] }) {
  const show = (n: number, won?: boolean) => (won ? formatWon(n) : n.toLocaleString("ko-KR"));
  return (
    <table className="mt-3 w-full text-[13px] tabular-nums">
      <thead>
        <tr>
          <th scope="col" className={`${TH} text-left`}>항목</th>
          <th scope="col" className={`${TH} text-right`}>전체</th>
          <th scope="col" className={`${TH} text-right`}>최근 7일</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className={ROW}>
            <th scope="row" className="py-2 text-left font-normal text-muted">
              {r.label}
            </th>
            <td className="py-2 text-right font-semibold">{show(r.count.total, r.won)}</td>
            <td className="py-2 text-right">{show(r.count.recent, r.won)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LearningCard({ m }: { m: AdminMetrics }) {
  const l = m.learning;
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
        </>
      }
    >
      <CountTable
        rows={[
          { label: "끝낸 레슨", count: l.lessons },
          { label: "복습", count: l.reviews },
          { label: "복습 통과", count: l.reviewsPassed },
          { label: "졸업한 핵심 질문", count: l.graduated },
        ]}
      />
    </Card>
  );
}

function GradingCard({ m }: { m: AdminMetrics }) {
  const g = m.grading;
  const unpriced = g.models.filter((model) => model.costWon === null).map((model) => model.model);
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
      <CountTable
        rows={[
          { label: "채점한 답", count: g.answers },
          { label: "어림 비용", count: { total: g.costWon, recent: g.costWonRecent }, won: true },
          { label: "채점 실패", count: g.failed },
          { label: "한도 초과", count: g.limited },
        ]}
      />
      <p className="mt-3 border-t border-line pt-2.5 text-[12px] leading-relaxed text-soft">
        오늘 {g.today.toLocaleString("ko-KR")}개 채점. 토큰은 입력 {compactNumber(g.inputTokens)}, 출력{" "}
        {compactNumber(g.outputTokens)}이에요.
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
