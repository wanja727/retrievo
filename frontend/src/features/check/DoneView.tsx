import Link from "next/link";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import { api } from "@/lib/api";
import { recordLabel } from "@/lib/memory";
import { useRemote } from "@/lib/useRemote";
import type { Applied } from "./ApplyRound";
import { FeedbackAsk } from "./FeedbackAsk";

/** 오늘 복습으로 늘어난 레슨의 기억 기록. conceptName에는 레슨 이름이 온다 */
export interface RecordGain {
  conceptName: string;
  before: number;
  after: number;
}

const fetchHome = () => api.home();

/** "더 하기"를 한 번 누를 때 더 받는 질문 수. 끝이 보이는 묶음이어야 한 번 더 할 마음이 난다 */
export const MORE_BATCH = 10;

/**
 * 오늘 복습을 다 마친 뒤. 통과한 수와 함께, 오늘 쌓인 것(연속 학습, 늘어난 기억 기록, 꺼낸 횟수)을 보여준다.
 * total은 이번에 복습한 핵심 질문 수, correct는 처음 답에서 통과한 수다 (ADR-027)
 *
 * 더 하고 싶은 사람에게 여는 길이 둘이다 (2026-12-13):
 * - 하루 한도를 넘어 내일로 넘긴 질문이 있으면 "더 하기"로 지금 더 묻는다. 복습할 때가 된 질문이라 간격을 당기지 않는다.
 *   주 버튼은 그대로 오늘로 돌아가기다: 더 하는 것은 고를 수 있는 일이지 오늘 할 일이 아니다
 * - 오늘 놓친 질문이 있으면 카드 복습의 "최근에 놓친 질문" 모음으로 가는 줄을 둔다. 카드는 일정을 바꾸지 않는 연습이다.
 *   아래 버튼을 셋으로 늘리지 않으려고 버튼이 아니라 본문의 줄로 둔다
 *
 * 첫 3일 복습을 마친 날과 레슨 하나를 졸업한 날에는 써 보니 어땠는지 한 번 묻는다 (FeedbackAsk)
 */
export function DoneView({
  total,
  correct,
  relearned = 0,
  applied = { total: 0, correct: 0 },
  later = 0,
  gains = [],
  extra = false,
  onMore,
}: {
  total: number;
  correct: number;
  /** 놓쳐서 끝에 맞힐 때까지 다시 답한 질문 수 */
  relearned?: number;
  /** 핵심 질문을 마친 뒤 푼 적용 문제 */
  applied?: Applied;
  /** 하루 한도를 넘어 다음 날로 넘긴 질문 수 */
  later?: number;
  gains?: RecordGain[];
  /** 하루 한도를 채운 뒤 더 한 묶음인가 */
  extra?: boolean;
  /** 넘긴 질문을 MORE_BATCH개까지 더 묻는다 */
  onMore?: () => void;
}) {
  // 제출할 때 서버가 값을 바꿨으니 다시 불러온다
  const [load] = useRemote(fetchHome);
  const home = load.status === "ready" ? load.data : null;
  const more = onMore && later > 0 ? Math.min(MORE_BATCH, later) : 0;

  if (total === 0 && more > 0) {
    // 오늘 몫을 이미 채우고 다시 들어왔다. 넘긴 질문을 더 하러 온 것이라 더 하기가 주 버튼이다
    return (
      <main className="app-frame celebrate">
        <div className="px-6 pt-24">
          <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.6px]">오늘 몫의 복습은 다 했어요</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            복습할 때가 된 질문이 {later}개 더 있어요. 내일로 넘겨 두었지만 지금 더 해도 돼요.
          </p>
        </div>
        <BottomActions>
          <PrimaryButton onClick={onMore}>{more}개 더 하기</PrimaryButton>
          <TextButton href="/">오늘로 돌아가기</TextButton>
        </BottomActions>
      </main>
    );
  }

  if (total === 0) {
    return (
      <main className="app-frame celebrate">
        <div className="px-6 pt-24">
          <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.6px]">
            {applied.total > 0 ? "오늘의 복습을 마쳤어요" : "오늘 복습할 질문이 없어요"}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            {applied.total > 0
              ? `적용 문제 ${applied.total}개 가운데 ${applied.correct}개를 맞혔어요.`
              : "새 레슨을 배우면 다음 날부터 질문마다 다시 물어요."}
          </p>
        </div>
        <BottomActions>
          <PrimaryButton href="/">오늘로 돌아가기</PrimaryButton>
        </BottomActions>
      </main>
    );
  }

  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-16 pb-6">
        <div className="text-[13px] text-muted">{extra ? "이번에 더 복습한 질문" : "오늘 복습한 질문"}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[88px] leading-[0.95] font-semibold tracking-[-5px]">{total}</span>
          <span className="text-[17px] text-soft">개, {correct}개 통과</span>
        </div>
        <div className="mt-6 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="bar-fill h-2 rounded-full" />
          ))}
        </div>

        <dl className="card mt-8 grid min-h-[76px] grid-cols-2 divide-x divide-line py-4">
          {home && (
            <>
              <div className="px-4">
                <dd className="text-[22px] font-semibold tracking-[-0.5px]">
                  {home.streak}
                  <span className="ml-0.5 text-[15px] font-medium text-soft">일</span>
                </dd>
                <dt className="mt-0.5 text-[11px] text-muted">연속 학습</dt>
              </div>
              <div className="px-4">
                <dd className="text-[22px] font-semibold tracking-[-0.5px]">{home.retrievals.toLocaleString("ko-KR")}</dd>
                <dt className="mt-0.5 text-[11px] text-muted">꺼낸 횟수</dt>
              </div>
            </>
          )}
        </dl>

        {gains.length > 0 && (
          <section className="mt-2 rounded-[20px] bg-accent-soft px-4 pt-4 pb-1.5" aria-labelledby="gains-title">
            <h2 id="gains-title" className="text-[13px] text-muted">
              기억이 더 오래 가요
            </h2>
            <ul className="mt-1">
              {gains.map((g) => (
                <li key={g.conceptName} className="flex min-h-11 items-center gap-3 text-[15px]">
                  <span className="min-w-0 flex-1 truncate text-sub">{g.conceptName}</span>
                  <span className="shrink-0 font-semibold text-accent-ink">{recordLabel(g.after)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {applied.total > 0 && (
          <p className="mt-6 text-[15px] leading-relaxed text-ink">
            적용 문제는 {applied.total}개 가운데 {applied.correct}개를 맞혔어요.
          </p>
        )}
        {relearned > 0 && (
          <p className={`${applied.total > 0 ? "mt-2" : "mt-6"} text-[15px] leading-relaxed text-ink`}>
            놓친 질문 {relearned}개는 맞힐 때까지 다시 답해 봤어요.
          </p>
        )}
        <p className={`${relearned > 0 || applied.total > 0 ? "mt-2" : "mt-6"} text-[15px] leading-relaxed text-muted`}>
          통과한 질문은 더 긴 간격 뒤에 다시 물어요. 놓친 질문은 내일 다시 물어요.
          {later > 0 && ` 오늘 다 묻지 못한 ${later}개는 내일로 넘겼어요.`}
        </p>
        {relearned > 0 && (
          <Link
            href="/cards?deck=missed"
            className="-mx-2 mt-2 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-medium text-accent-ink active:bg-surface"
          >
            놓친 질문을 카드로 더 넘겨 보기
            <ArrowRightIcon size={16} />
          </Link>
        )}
        <FeedbackAsk />
      </div>
      <BottomActions>
        <PrimaryButton href="/">오늘로 돌아가기</PrimaryButton>
        {more > 0 && <TextButton onClick={onMore}>{more}개 더 하기</TextButton>}
      </BottomActions>
    </main>
  );
}
