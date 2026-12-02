"use client";

import { notFound } from "next/navigation";
import { useState } from "react";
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

/** 4주 동안 모으려는 실사용자 수 */
const USER_GOAL = 20;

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
 * 운영 지표 (/admin). 운영자 한 명만 보는 읽기 전용 화면이다. 쓰기 기능은 없다.
 * 숫자를 보여 주고 지표마다 무엇을 셌는지 한 줄로 적는다. 학습자의 닉네임과 답은 가려 두고 한 건씩 열어 본다
 */
export function AdminScreen() {
  const [state, retry] = useRemote(fetchMetrics);

  if (state.status === "error") {
    return <LoadError what="지표를" message={state.message} onRetry={retry} />;
  }
  if (state.status === "ready" && state.data === null) notFound();

  return (
    <main className="app-frame">
      <header className="flex h-14 shrink-0 items-center justify-between px-6">
        <h1 className="text-[17px] font-semibold tracking-[-0.3px]">운영 지표</h1>
        {state.status === "ready" && state.data && (
          <span className="text-[12px] text-soft">{kstDateTime(state.data.generatedAt)} 기준</span>
        )}
      </header>
      {state.status === "loading" || !state.data ? (
        <div className="mx-4 mt-1" aria-busy="true" aria-label="불러오는 중">
          <div className="hero h-56" />
          <div className="card mt-4 h-64" />
          <div className="card mt-4 h-48" />
        </div>
      ) : (
        <div className="fade-up pb-10">
          <Hero m={state.data} />
          <RetentionSection m={state.data} />
          <LearningSection m={state.data} />
          <GradingSection m={state.data} />
          <OverridesSection m={state.data} />
          <p className="mx-6 mt-6 text-[12px] leading-relaxed text-soft">
            날짜는 한국 시간 새벽 4시에 바뀌어요. 최근 7일은 {monthDay(state.data.recentFrom)}부터 오늘까지예요.
            {state.data.excludedAdmins > 0 &&
              ` 관리자 계정 ${state.data.excludedAdmins}개는 사용자와 학습 지표에서 뺐어요. AI 채점과 채점 정정은 모두 셌어요.`}
          </p>
        </div>
      )}
    </main>
  );
}

function Section({ id, title, note, children }: { id: string; title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card mx-4 mt-4 px-5 py-5" aria-labelledby={id}>
      <h2 id={id} className="text-[15px] font-semibold tracking-[-0.2px]">
        {title}
      </h2>
      {note && <p className="mt-1 text-[12px] leading-relaxed text-soft">{note}</p>}
      {children}
    </section>
  );
}

/** 맨 위: 이번 달 목표인 실사용자 수와 7일 재방문율 */
function Hero({ m }: { m: AdminMetrics }) {
  const day7 = ratePercent(m.retention.day7);
  const goal = Math.min(m.users.total / USER_GOAL, 1);
  return (
    <section className="hero mx-4 mt-1 px-6 pt-5 pb-5" aria-labelledby="hero-title">
      <h2 id="hero-title" className="sr-only">
        사용자
      </h2>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-[13px] text-muted">가입자</p>
          <p className="mt-1 flex items-baseline gap-1">
            <span className="text-[44px] leading-none font-semibold tracking-[-2px]">{m.users.total}</span>
            <span className="text-[15px] font-medium text-soft">/ {USER_GOAL}명</span>
          </p>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-white"
            role="img"
            aria-label={`목표 ${USER_GOAL}명 가운데 ${m.users.total}명`}
          >
            <div className="bar-fill grow-x h-full rounded-full" style={{ width: `${goal * 100}%` }} />
          </div>
        </div>
        <div>
          <p className="text-[13px] text-muted">7일 재방문율</p>
          <p className="mt-1 flex items-baseline gap-1">
            <span className="text-[44px] leading-none font-semibold tracking-[-2px]">{day7 ?? "–"}</span>
            {day7 !== null && <span className="text-[15px] font-medium text-soft">%</span>}
          </p>
          <p className="mt-2.5 text-[12px] text-soft">
            {m.retention.day7.eligible > 0
              ? `${m.retention.day7.eligible}명 중 ${m.retention.day7.returned}명`
              : "아직 잴 사람이 없어요"}
          </p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="최근 7일 가입" value={m.users.joinedRecent} />
        <Stat label="오늘 답한 사람" value={m.users.today} />
        <Stat label="이번 주 답한 사람" value={m.users.thisWeek} />
      </dl>
      <p className="mt-3 text-[12px] leading-relaxed text-muted">
        답한 사람은 문제를 풀거나 질문에 직접 답한 사람이에요. 이번 주는 월요일({monthDay(m.weekStart)})부터예요.
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white/55 px-3 py-3">
      <dd className="text-[22px] font-semibold tracking-[-0.5px]">{value.toLocaleString("ko-KR")}</dd>
      <dt className="mt-0.5 text-[11px] text-muted">{label}</dt>
    </div>
  );
}

function RateText({ rate }: { rate: AdminRate }) {
  const p = ratePercent(rate);
  if (p === null) return <span className="text-faint">–</span>;
  return (
    <span>
      <b className="font-semibold">{p}%</b>
      <span className="ml-1 text-[11px] text-soft">
        {rate.returned}/{rate.eligible}
      </span>
    </span>
  );
}

function RetentionSection({ m }: { m: AdminMetrics }) {
  const { day1, day7, cohorts } = m.retention;
  return (
    <Section
      id="retention-title"
      title="재방문율"
      note="레슨에서 처음 배운 날을 기준으로 다시 답을 냈는지 봐요. 1일은 다음 날, 7일은 6~8일 뒤 가운데 하루예요. 그날이 아직 끝나지 않은 사람은 빼고 세요."
    >
      <dl className="mt-4 grid grid-cols-2 gap-2">
        <BigRate label="1일 재방문율" rate={day1} />
        <BigRate label="7일 재방문율" rate={day7} />
      </dl>
      <table className="mt-5 w-full text-[13px]">
        <caption className="sr-only">처음 배운 주마다의 재방문율</caption>
        <thead>
          <tr className="border-b border-line text-left text-[11px] text-soft">
            <th scope="col" className="pb-2 font-medium">처음 배운 주</th>
            <th scope="col" className="pb-2 text-right font-medium">사람</th>
            <th scope="col" className="pb-2 text-right font-medium">1일</th>
            <th scope="col" className="pb-2 text-right font-medium">7일</th>
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.weekStart} className="border-b border-line last:border-0">
              <th scope="row" className="py-2.5 text-left font-normal text-muted">
                {monthDay(c.weekStart)}~
              </th>
              <td className="py-2.5 text-right tabular-nums">{c.learners || <span className="text-faint">0</span>}</td>
              <td className="py-2.5 text-right tabular-nums">
                <RateText rate={c.day1} />
              </td>
              <td className="py-2.5 text-right tabular-nums">
                <RateText rate={c.day7} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function BigRate({ label, rate }: { label: string; rate: AdminRate }) {
  const p = ratePercent(rate);
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <dd className="flex items-baseline gap-1">
        <span className="text-[26px] font-semibold tracking-[-0.8px]">{p ?? "–"}</span>
        {p !== null && <span className="text-[13px] text-soft">%</span>}
        <span className="ml-auto text-[12px] text-soft">
          {rate.eligible > 0 ? `${rate.returned}/${rate.eligible}명` : "아직 없음"}
        </span>
      </dd>
      <dt className="mt-0.5 text-[11px] text-muted">{label}</dt>
    </div>
  );
}

/** 전체와 최근 7일을 한 줄로 */
function CountRow({ label, note, count }: { label: string; note: string; count: AdminCount }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0 last:pb-0">
      <div className="min-w-0">
        <dt className="text-[14px] font-medium">{label}</dt>
        <p className="mt-0.5 text-[12px] leading-relaxed text-soft">{note}</p>
      </div>
      <dd className="shrink-0 text-right">
        <span className="text-[20px] font-semibold tabular-nums tracking-[-0.4px]">{count.total.toLocaleString("ko-KR")}</span>
        <span className="block text-[11px] text-soft">최근 7일 {count.recent.toLocaleString("ko-KR")}</span>
      </dd>
    </div>
  );
}

function LearningSection({ m }: { m: AdminMetrics }) {
  const { lessons, reviews, reviewsPassed, graduated } = m.learning;
  return (
    <Section id="learning-title" title="학습">
      <dl className="mt-1">
        <CountRow label="끝낸 레슨" note="사용자마다 레슨의 개념을 모두 배운 것. 날짜는 마지막 개념을 배운 날" count={lessons} />
        <CountRow label="복습" note="1, 3, 7, 18일 복습에 답한 것. 그날의 첫 답만 세요" count={reviews} />
        <CountRow label="복습 통과" note="복습 가운데 통과한 것" count={reviewsPassed} />
        <CountRow label="졸업한 핵심 질문" note="18일 복습까지 통과한 질문. 사용자마다 따로 세요" count={graduated} />
      </dl>
    </Section>
  );
}

function GradingSection({ m }: { m: AdminMetrics }) {
  const g = m.grading;
  const unpriced = g.models.filter((model) => model.costWon === null);
  return (
    <Section
      id="grading-title"
      title="AI 채점"
      note="핵심 질문에 글이나 음성으로 답해 모델이 채점한 것. 비용은 토큰에 모델 단가를 곱하고 1달러를 1,400원으로 어림했어요. 실제 청구액은 Anthropic 콘솔에서 봐요."
    >
      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Tile label="채점한 답" value={g.answers.total.toLocaleString("ko-KR")} sub={`7일 ${g.answers.recent.toLocaleString("ko-KR")}`} />
        <Tile label="오늘" value={g.today.toLocaleString("ko-KR")} />
        <Tile label="어림 비용" value={formatWon(g.costWon)} sub={`7일 ${formatWon(g.costWonRecent)}`} />
      </dl>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <Tile label="입력 토큰" value={compactNumber(g.inputTokens)} />
        <Tile label="출력 토큰" value={compactNumber(g.outputTokens)} />
      </dl>
      {(g.models.length > 1 || unpriced.length > 0) && (
        <ul className="mt-3 text-[12px] text-muted">
          {g.models.map((model) => (
            <li key={model.model} className="flex justify-between gap-3 py-1">
              <span className="truncate font-mono">{model.model}</span>
              <span className="shrink-0 tabular-nums">
                {model.answers.toLocaleString("ko-KR")}개, {model.costWon === null ? "단가 모름" : formatWon(model.costWon)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-4">
        <CountRow
          label="한도까지 쓴 날"
          note="하루 채점 한도를 다 쓴 날(사용자 × 날). 한도는 지금 요금제로 봐요"
          count={g.limitReachedDays}
        />
        <div className="flex items-start justify-between gap-4 pt-3">
          <div className="min-w-0">
            <dt className="text-[14px] font-medium">채점하지 못한 답</dt>
            <p className="mt-0.5 text-[12px] leading-relaxed text-soft">
              서버가 켜진 {kstDateTime(g.incidents.since)}부터 세요. 기록에 남지 않아 다시 켜지면 0부터 세요
            </p>
          </div>
          <dd className="shrink-0 text-right text-[12px] text-soft">
            <span className="block">
              모델 실패 <b className="text-[15px] font-semibold text-ink tabular-nums">{g.incidents.failed}</b>
            </span>
            <span className="block">
              한도 초과 <b className="text-[15px] font-semibold text-ink tabular-nums">{g.incidents.limited}</b>
            </span>
          </dd>
        </div>
      </dl>
    </Section>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-surface px-3 py-3">
      <dd className="text-[18px] font-semibold tracking-[-0.4px] tabular-nums">{value}</dd>
      <dt className="mt-0.5 text-[11px] text-muted">{label}</dt>
      {sub && <dd className="text-[11px] text-soft">{sub}</dd>}
    </div>
  );
}

function OverridesSection({ m }: { m: AdminMetrics }) {
  const { count, recent } = m.overrides;
  return (
    <Section
      id="overrides-title"
      title="채점 정정"
      note={
        <>
          학습자가 &ldquo;빠졌어요&rdquo; 판정을 &ldquo;맞게 말했어요&rdquo;로 바로잡은 것. 전체 {count.total}건, 최근 7일{" "}
          {count.recent}건. 닉네임과 답은 가려 두었어요.
        </>
      }
    >
      {recent.length === 0 ? (
        <p className="mt-4 text-[13px] text-muted">아직 정정한 판정이 없어요.</p>
      ) : (
        <ul className="mt-3">
          {recent.map((row) => (
            <OverrideItem key={row.id} row={row} />
          ))}
        </ul>
      )}
    </Section>
  );
}

type Reveal = { status: "hidden" } | { status: "loading" } | { status: "shown"; detail: AdminOverrideDetail } | { status: "error" };

function OverrideItem({ row }: { row: AdminOverrideRow }) {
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
    <li className="border-b border-line py-3.5 last:border-0 last:pb-0">
      <p className="text-[11px] text-soft">
        {kstDateTime(row.createdAt)}
        <span className="ml-2 font-mono break-all">{row.questionKey}</span>
      </p>
      <p className="mt-1 text-[14px] leading-snug font-semibold">{row.questionText}</p>
      <p className="mt-1.5 text-[13px] leading-relaxed">
        <span className="text-soft">포인트 {row.pointIndex + 1}</span> {row.pointText}
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">채점: {row.graderComment}</p>
      {reveal.status === "shown" && (
        <div className="mt-2 rounded-2xl bg-surface px-3 py-2.5 text-[13px] leading-relaxed">
          <p className="text-[11px] text-soft">{reveal.detail.nickname}의 답</p>
          <p className="mt-0.5 whitespace-pre-wrap">{reveal.detail.answerText}</p>
        </div>
      )}
      {reveal.status === "error" && <p className="mt-2 text-[12px] text-muted">답을 불러오지 못했어요.</p>}
      <button
        type="button"
        onClick={toggle}
        disabled={reveal.status === "loading"}
        aria-expanded={reveal.status === "shown"}
        className="mt-2 rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium text-accent-ink active:bg-accent-soft disabled:text-faint"
      >
        {reveal.status === "shown" ? "다시 가리기" : reveal.status === "loading" ? "불러오는 중" : "답 보기"}
      </button>
    </li>
  );
}
