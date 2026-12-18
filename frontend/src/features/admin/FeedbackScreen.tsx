"use client";

import { notFound } from "next/navigation";
import { useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { api, ApiError, type FeedbackRow, type FeedbackStatus } from "@/lib/api";
import { kstDateTime } from "@/lib/admin";
import { feedbackHref } from "@/lib/adminContent";
import { CATEGORY_LABEL, fixPlace, groupFeedback, groupTitle, MAX_REPLY_LENGTH, SURFACE_LABEL, workRequest, type FeedbackGroup } from "@/lib/feedback";
import { useRemote } from "@/lib/useRemote";

/** 관리자가 아니면 null. 화면은 없는 주소처럼 404를 보여 준다 */
const fetchFeedback = async (): Promise<FeedbackRow[] | null> => {
  try {
    return await api.adminFeedback();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

type Tab = "open" | "closed";

/** 상태와 답을 저장한다. 저장했으면 true */
type Mark = (id: number, status: FeedbackStatus, reply: string) => Promise<boolean>;

/**
 * 학습자 의견 (/admin/feedback). 학습자가 레슨 본문과 문제에 남긴 의견을 고칠 곳마다 묶어 보여 준다 (2026-12-17).
 * 레슨과 상관없는 의견(서비스 의견, 레슨 추가 요청, 면접에서 받은 질문)은 갈래마다 묶는다 (2026-12-19).
 * 이 화면의 일은 두 가지다.
 * - 아직 보지 않은 의견을 작업 요청 글로 복사한다. 그 글을 에이전트에게 그대로 넘긴다 (lib/feedback.ts의 workRequest).
 *   고칠 곳(콘텐츠 저장소의 레슨과 문제 키), 그때의 글, 학습자의 답과 판정이 함께 들어간다
 * - 묶음마다 "열어 보기"로 의견이 가리키는 문제를 학습자가 보는 화면으로 연다 (/admin/content, 2026-12-18).
 *   의견을 남긴 화면과 같은 방식으로 열린다: 문제 풀이, 빈칸 채우기, 말로 답하기, 카드. 레슨 본문은 레슨의 그 구역
 * - 작업이 끝난 의견에 한 줄 답을 적고 상태를 바꾼다: 반영했어요, 반영하지 않아요. 답은 보낸 사람이 "내가 보낸 의견"에서 본다.
 *   답은 비워도 되고 나중에 고칠 수 있다. 잘못 눌렀으면 다시 연다 (답도 지워진다)
 * 지표 화면처럼 운영자 한 명이 데스크톱에서 본다. 누가 쓴 의견인지는 보이지 않는다.
 * 색은 라벤더만 쓴다. 민트와 산호는 판정 색이라 상태를 나타내는 데 쓰지 않는다
 */
export function FeedbackScreen() {
  const [state, retry] = useRemote(fetchFeedback);
  /** 이 화면에서 바꾼 상태와 답 (의견 번호 → 바꾼 것). 받아 온 목록 위에 덮는다 */
  const [changed, setChanged] = useState<Record<number, Pick<FeedbackRow, "status" | "reply">>>({});
  const [tab, setTab] = useState<Tab>("open");
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  if (state.status === "error") {
    return <LoadError what="의견을" message={state.message} onRetry={retry} />;
  }
  if (state.status === "ready" && state.data === null) notFound();
  const rows = state.status === "ready" && state.data ? state.data.map((r) => ({ ...r, ...changed[r.id] })) : null;

  const open = rows?.filter((r) => r.status === "OPEN") ?? [];
  const closed = rows?.filter((r) => r.status !== "OPEN") ?? [];
  const shown = tab === "open" ? open : closed;
  const groups = groupFeedback(shown);

  const mark: Mark = async (id, status, reply) => {
    if (busy !== null) return false;
    const text = status === "OPEN" ? null : reply.trim() || null;
    setBusy(id);
    setFailed(false);
    try {
      await api.markFeedback(id, status, text);
      setChanged((c) => ({ ...c, [id]: { status, reply: text } }));
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[1200px] px-8 pt-6 pb-12">
        <header className="flex items-start justify-between gap-6">
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.3px]">학습자 의견</h1>
            <p className="mt-2 max-w-[720px] text-[15px] leading-relaxed text-muted">
              학습자가 보낸 의견이에요. 레슨과 문제의 의견은 고칠 곳마다, 나머지는 갈래마다 묶었어요. 작업 요청을 복사해 에이전트에게 넘기고, 끝난
              의견은 답을 적고 상태를 바꿔 주세요. 답은 의견을 보낸 사람에게 보여요.
            </p>
          </div>
          {open.length > 0 && <CopyButton rows={open} label={`아직 보지 않은 ${open.length}건을 작업 요청으로 복사`} primary />}
        </header>

        <div role="tablist" aria-label="의견의 상태" className="mt-5 flex gap-1">
          <TabButton on={tab === "open"} onClick={() => setTab("open")}>
            아직 보지 않은 의견 {rows ? open.length : ""}
          </TabButton>
          <TabButton on={tab === "closed"} onClick={() => setTab("closed")}>
            처리한 의견 {rows ? closed.length : ""}
          </TabButton>
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-[13px] font-medium text-ink">
            저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.
          </p>
        )}

        {!rows ? (
          <div aria-busy="true" aria-label="불러오는 중" className="mt-4 grid gap-3">
            <div className="card h-44" />
            <div className="card h-44" />
          </div>
        ) : groups.length === 0 ? (
          <p className="card mt-4 px-5 py-8 text-center text-[15px] text-muted">
            {tab === "open" ? "아직 보지 않은 의견이 없어요." : "처리한 의견이 없어요."}
          </p>
        ) : (
          <div className="fade-up mt-4 grid gap-3">
            {groups.map((group) => (
              <GroupCard key={group.key} group={group} busy={busy} onMark={mark} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`flex h-9 items-center rounded-full px-4 text-[14px] tabular-nums transition-colors ${
        on ? "bg-accent-soft font-semibold text-accent-ink" : "font-medium text-soft hover:bg-surface"
      }`}
    >
      {children}
    </button>
  );
}

/** 작업 요청 글을 클립보드에 넣는다. 넣지 못하는 브라우저에서는 글을 펼쳐 직접 복사하게 한다 */
function CopyButton({ rows, label, primary = false }: { rows: FeedbackRow[]; label: string; primary?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(workRequest(rows));
      setState("copied");
      window.setTimeout(() => setState((s) => (s === "copied" ? "idle" : s)), 2000);
    } catch {
      setState("manual");
    }
  };
  return (
    <div className={`flex shrink-0 flex-col items-end gap-2 ${state === "manual" ? "w-full max-w-[560px]" : ""}`}>
      <button
        type="button"
        onClick={copy}
        className={
          primary
            ? "btn-primary flex h-10 items-center rounded-full px-5 text-[14px] font-semibold whitespace-nowrap text-white"
            : "rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium whitespace-nowrap text-accent-ink hover:bg-accent-soft active:bg-accent-soft"
        }
      >
        <span role="status">{state === "copied" ? "복사했어요" : label}</span>
      </button>
      {state === "manual" && (
        <textarea
          readOnly
          aria-label="작업 요청 글. 직접 복사해 주세요"
          value={workRequest(rows)}
          rows={10}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-2xl border border-line-strong px-3 py-2 font-mono text-[12px] leading-relaxed"
        />
      )}
    </div>
  );
}

function GroupCard({
  group,
  busy,
  onMark,
}: {
  group: FeedbackGroup;
  busy: number | null;
  onMark: Mark;
}) {
  const first = group.rows[0];
  const href = feedbackHref(first);
  return (
    <section className="card px-5 py-4" aria-label={groupTitle(group)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.2px]">
            {groupTitle(group)}
            <span className="ml-2 text-[13px] font-normal text-soft">의견 {group.rows.length}건</span>
          </h2>
          {group.kind !== "app" && <p className="mt-0.5 font-mono text-[11px] break-all text-soft">{group.key}</p>}
          {group.kind !== "lesson" && first.targetText && <p className="mt-2 text-[13px] leading-relaxed text-sub">{first.targetText}</p>}
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{group.kind === "app" ? "다루는 곳" : "고칠 곳"}: {fixPlace(group).replaceAll("`", "")}</p>
        </div>
        <div className="flex shrink-0 items-start gap-1.5">
          {/* 지금의 문제를 학습자가 보는 화면으로 연다. 고친 뒤라면 위의 글(그때의 글)과 다를 수 있다 */}
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium whitespace-nowrap text-accent-ink hover:bg-accent-soft active:bg-accent-soft"
            >
              {group.kind === "lesson" ? "레슨에서 열어 보기" : "지금의 문제 열어 보기"}
            </a>
          )}
          <CopyButton rows={group.rows} label="이 묶음만 복사" />
        </div>
      </div>
      <ul className="mt-3">
        {group.rows.map((row) => (
          <FeedbackItem key={row.id} row={row} busy={busy !== null} onMark={onMark} />
        ))}
      </ul>
    </section>
  );
}

const STATUS_LABEL: Record<FeedbackStatus, string> = { OPEN: "아직 보지 않음", DONE: "반영함", DISMISSED: "반영하지 않음" };
const PILL = "rounded-full border px-3 py-1 text-[12px] font-medium whitespace-nowrap aria-disabled:opacity-60";

function FeedbackItem({
  row,
  busy,
  onMark,
}: {
  row: FeedbackRow;
  busy: boolean;
  onMark: Mark;
}) {
  const context = Object.entries(row.context);
  const [reply, setReply] = useState(row.reply ?? "");
  const [editing, setEditing] = useState(false);
  const open = row.status === "OPEN";
  const save = async () => {
    if (await onMark(row.id, row.status, reply)) setEditing(false);
  };
  return (
    <li className="border-t border-line py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-soft tabular-nums">
            #{row.id}, {kstDateTime(row.createdAt)}, {SURFACE_LABEL[row.surface]}
            <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-ink">{CATEGORY_LABEL[row.category]}</span>
            {row.status !== "OPEN" && <span className="ml-2 font-medium text-sub">{STATUS_LABEL[row.status]}</span>}
          </p>
          <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-wrap">{row.message}</p>
          {context.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-[12px] font-medium text-accent-ink">그때의 상황 보기</summary>
              <dl className="mt-2 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed">
                {context.map(([name, value]) => (
                  <div key={name} className="contents">
                    <dt className="text-soft">{name}</dt>
                    <dd className="whitespace-pre-wrap">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {!open && !editing && (
            <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-wrap text-sub">
              <span className="text-soft">보낸 사람에게 보이는 답: </span>
              {row.reply ?? "없음"}
            </p>
          )}
          {(open || editing) && (
            <textarea
              aria-label={`의견 #${row.id}에 다는 답`}
              placeholder="보낸 사람에게 보일 한 줄 답 (비워도 돼요)"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              maxLength={MAX_REPLY_LENGTH}
              rows={2}
              className="mt-3 block w-full max-w-[560px] resize-y rounded-2xl border border-line-strong px-3 py-2 text-[14px] leading-relaxed"
            />
          )}
        </div>
        {/* disabled로 막으면 요청하는 동안 초점을 잃는다 */}
        <div className="flex shrink-0 gap-1.5">
          {open ? (
            <>
              <button type="button" aria-disabled={busy} onClick={() => onMark(row.id, "DONE", reply)} className={`${PILL} border-accent-line text-accent-ink hover:bg-accent-soft`}>
                반영했어요
              </button>
              <button type="button" aria-disabled={busy} onClick={() => onMark(row.id, "DISMISSED", reply)} className={`${PILL} border-line-strong text-muted hover:bg-surface`}>
                반영하지 않아요
              </button>
            </>
          ) : editing ? (
            <>
              <button type="button" aria-disabled={busy} onClick={save} className={`${PILL} border-accent-line text-accent-ink hover:bg-accent-soft`}>
                답 저장
              </button>
              <button
                type="button"
                onClick={() => {
                  setReply(row.reply ?? "");
                  setEditing(false);
                }}
                className={`${PILL} border-line-strong text-muted hover:bg-surface`}
              >
                취소
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEditing(true)} className={`${PILL} border-accent-line text-accent-ink hover:bg-accent-soft`}>
                {row.reply ? "답 고치기" : "답 달기"}
              </button>
              <button type="button" aria-disabled={busy} onClick={() => onMark(row.id, "OPEN", "")} className={`${PILL} border-line-strong text-muted hover:bg-surface`}>
                다시 열기
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
