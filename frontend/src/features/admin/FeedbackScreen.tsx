"use client";

import { notFound } from "next/navigation";
import { useCallback, useId, useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { api, ApiError, type FeedbackCategory, type FeedbackChange, type FeedbackFilter, type FeedbackPage, type FeedbackRow, type FeedbackStatus } from "@/lib/api";
import { kstDateTime } from "@/lib/admin";
import { feedbackHref } from "@/lib/adminContent";
import { CATEGORY_LABEL, fixPlace, groupFeedback, groupTitle, MAX_REPLY_LENGTH, SURFACE_LABEL, workRequest } from "@/lib/feedback";
import { diffWords } from "@/lib/textDiff";
import { useRemote } from "@/lib/useRemote";

const PAGE_SIZE = 30;
/** 작업 요청으로 한 번에 복사하는 가장 많은 수. 서버가 한 번에 주는 수와 같다 */
const COPY_LIMIT = 300;

const CATEGORIES = Object.keys(CATEGORY_LABEL) as FeedbackCategory[];

/** 상태를 저장한다. 저장했으면 true */
type Mark = (row: FeedbackRow, status: FeedbackStatus, reply: string) => Promise<boolean>;

/**
 * 학습자 의견 (/admin/feedback). 2026-12-21 게시판 모양으로 다시 만들었다 (후보 그림에서 고름, docs/design.md).
 * 한 줄에 의견 하나: 학습자가 쓴 글을 제목처럼 쓰고, 그 아래에 운영자의 답을 한 줄 붙인다. 요청과 처리가 한 쌍으로 읽힌다.
 * 줄을 누르면 전체 글, 운영자 답, 바뀐 문장(전과 후를 나란히), "자세히"(고칠 곳, 그때의 글, 그때의 상황)가 펼쳐진다.
 * 상태와 갈래로 거르고 30건씩 페이지로 나눈다. 쌓여도 지난 의견을 찾아볼 수 있다.
 * 처리 전 의견은 작업 요청 글로 한꺼번에 복사해 에이전트에게 넘긴다 (lib/feedback.ts의 workRequest). 에이전트는 처리한 뒤 상태와 답을
 * 직접 보낸다 (docs/ops-records.md의 "처리 결과 보내기"). 이 화면에서도 바꿀 수 있다.
 * 누가 쓴 의견인지는 보이지 않는다. 색은 라벤더만 쓴다. 민트와 산호는 판정 색이라 상태를 나타내는 데 쓰지 않는다
 */
export function FeedbackScreen() {
  const [tab, setTab] = useState<FeedbackFilter>("OPEN");
  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [page, setPage] = useState(1);
  /** 관리자가 아니면 null. 화면은 없는 주소처럼 404를 보여 준다 */
  const fetchPage = useCallback(async (): Promise<FeedbackPage | null> => {
    try {
      return await api.adminFeedback({ status: tab, category, page, size: PAGE_SIZE });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }, [tab, category, page]);
  const [state, retry] = useRemote(fetchPage);
  /** 이 화면에서 바꾼 상태와 답 (의견 번호 → 바꾼 것). 받아 온 목록 위에 덮는다 */
  const [changed, setChanged] = useState<Record<number, Pick<FeedbackRow, "status" | "reply">>>({});
  /** 이 화면에서 처리한 수. 다시 받아 오기 전까지 탭의 수를 맞춘다 */
  const [moved, setMoved] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (state.status === "error") {
    return <LoadError what="의견을" message={state.message} onRetry={retry} />;
  }
  if (state.status === "ready" && state.data === null) notFound();
  const data = state.status === "ready" ? state.data : null;
  const rows = data?.rows.map((r) => ({ ...r, ...changed[r.id] })) ?? null;
  const open = data ? data.open - moved : 0;
  const closed = data ? data.closed + moved : 0;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  /** 거르는 조건이 바뀌면 처음 페이지로 간다. 다시 받아 온 수에는 이 화면에서 처리한 것이 이미 들어 있다 */
  const refilter = (next: () => void) => {
    next();
    setPage(1);
    setMoved(0);
    setExpanded(null);
  };

  const mark: Mark = async (row, status, reply) => {
    if (busy) return false;
    const text = status === "OPEN" ? null : reply.trim() || null;
    setBusy(true);
    setFailed(false);
    try {
      await api.markFeedback(row.id, status, text);
      setChanged((c) => ({ ...c, [row.id]: { status, reply: text } }));
      if ((row.status === "OPEN") !== (status === "OPEN")) setMoved((m) => m + (status === "OPEN" ? -1 : 1));
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const loadOpen = async () => (await api.adminFeedback({ status: "OPEN", category, page: 1, size: COPY_LIMIT })).rows;

  return (
    <main className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[960px] px-8 pt-6 pb-12">
        <header>
          <h1 className="text-[20px] font-semibold tracking-[-0.3px]">학습자 의견</h1>
          <p className="mt-1.5 text-[14px] text-muted">줄을 누르면 전체 글과 답, 고칠 곳이 보여요. 답은 의견을 보낸 사람에게 보여요.</p>
        </header>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="의견의 상태" className="flex gap-1">
            <TabButton on={tab === "OPEN"} onClick={() => refilter(() => setTab("OPEN"))}>
              처리 전 {data ? open : ""}
            </TabButton>
            <TabButton on={tab === "CLOSED"} onClick={() => refilter(() => setTab("CLOSED"))}>
              처리함 {data ? closed : ""}
            </TabButton>
            <TabButton on={tab === "ALL"} onClick={() => refilter(() => setTab("ALL"))}>
              전체 {data ? open + closed : ""}
            </TabButton>
          </div>
          <select
            aria-label="갈래"
            value={category ?? ""}
            onChange={(e) => refilter(() => setCategory((e.target.value || null) as FeedbackCategory | null))}
            className="h-9 rounded-full border border-line-strong bg-white px-3 text-[13px] text-sub"
          >
            <option value="">모든 갈래</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
          <div className="flex-1" />
          {open > 0 && <CopyButton load={loadOpen} label={`처리 전 ${Math.min(open, COPY_LIMIT)}건 작업 요청으로 복사`} />}
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-[13px] font-medium text-ink">
            저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.
          </p>
        )}

        {!rows ? (
          <div aria-busy="true" aria-label="불러오는 중" className="mt-4 grid gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-2xl bg-surface" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="mt-4 rounded-[20px] border border-line px-5 py-8 text-center text-[15px] text-muted">
            {tab === "OPEN" ? "처리할 의견이 없어요." : tab === "CLOSED" ? "처리한 의견이 없어요." : "받은 의견이 없어요."}
          </p>
        ) : (
          <ul className="mt-4 border-y border-line">
            {rows.map((row) => (
              <FeedbackLine
                key={row.id}
                row={row}
                expanded={expanded === row.id}
                onToggle={() => setExpanded((id) => (id === row.id ? null : row.id))}
                busy={busy}
                onMark={mark}
              />
            ))}
          </ul>
        )}

        {data && pages > 1 && <Pager page={data.page} pages={pages} onGo={(p) => {
          setPage(p);
          setExpanded(null);
        }} />}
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

/** 처리 전 의견을 받아 와 작업 요청 글로 클립보드에 넣는다. 넣지 못하는 브라우저에서는 글을 펼쳐 직접 복사하게 한다 */
function CopyButton({ load, label }: { load: () => Promise<FeedbackRow[]>; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [manual, setManual] = useState<string | null>(null);
  const copy = async () => {
    let text: string;
    try {
      text = workRequest(await load());
    } catch {
      setState("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setManual(null);
      setState("copied");
      window.setTimeout(() => setState((s) => (s === "copied" ? "idle" : s)), 2000);
    } catch {
      setManual(text);
      setState("idle");
    }
  };
  return (
    <div className={`flex shrink-0 flex-col items-end gap-2 ${manual ? "w-full max-w-[560px]" : ""}`}>
      <button type="button" onClick={copy} className="btn-primary flex h-9 items-center rounded-full px-4 text-[13px] font-semibold whitespace-nowrap text-white">
        <span role="status">{state === "copied" ? "복사했어요" : state === "failed" ? "불러오지 못했어요. 다시 눌러 주세요" : label}</span>
      </button>
      {manual && (
        <textarea
          readOnly
          aria-label="작업 요청 글. 직접 복사해 주세요"
          value={manual}
          rows={10}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-2xl border border-line-strong px-3 py-2 font-mono text-[12px] leading-relaxed"
        />
      )}
    </div>
  );
}

const STATUS_LABEL: Record<FeedbackStatus, string> = { OPEN: "처리 전", DONE: "반영함", DISMISSED: "반영 안 함" };

function StatusPill({ status }: { status: FeedbackStatus }) {
  return (
    <span
      className={`inline-flex h-6 items-center justify-self-start rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap ${
        status === "DONE" ? "bg-accent-soft text-accent-ink" : "bg-surface text-sub"
      }`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** 의견이 가리키는 곳의 이름. 예) "N+1 문제의 문제 lazy-loop-count", 레슨과 상관없는 의견은 갈래 */
function placeOf(row: FeedbackRow): string {
  return groupTitle(groupFeedback([row])[0]);
}

/** 펼친 줄에 적는 곳과 갈래. 레슨과 상관없는 의견은 곳의 이름이 갈래라서 한 번만 적는다 */
function placeLine(row: FeedbackRow): string {
  const place = `${placeOf(row)}, ${SURFACE_LABEL[row.surface]}`;
  return row.surface === "APP" ? place : `${place}, ${CATEGORY_LABEL[row.category]}`;
}

/** 한국 시간의 월.일 */
function shortDate(iso: string): string {
  const kst = new Date(Date.parse(iso) + 9 * 3_600_000);
  return `${kst.getUTCMonth() + 1}.${kst.getUTCDate()}`;
}

function FeedbackLine({
  row,
  expanded,
  onToggle,
  busy,
  onMark,
}: {
  row: FeedbackRow;
  expanded: boolean;
  onToggle: () => void;
  busy: boolean;
  onMark: Mark;
}) {
  const detailId = useId();
  return (
    <li className="border-t border-line first:border-t-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={onToggle}
        className="grid w-full grid-cols-[92px_minmax(0,1fr)_48px] items-start gap-3 px-2 py-3 text-left transition-colors hover:bg-surface"
      >
        <StatusPill status={row.status} />
        <span className="min-w-0">
          {/* 펼치면 전체 글이 이 자리에서 이어진다. 답은 아래의 답 칸에 있으니 줄에서는 뺀다 */}
          <span className={`block text-[15px] text-ink ${expanded ? "leading-relaxed whitespace-pre-wrap" : "truncate"}`}>{row.message}</span>
          {expanded ? (
            <span className="mt-0.5 block text-[12px] text-soft">{placeLine(row)}</span>
          ) : row.reply ? (
            <span className="mt-0.5 block truncate text-[13px] text-sub">
              <span aria-hidden="true">↳ </span>
              <span className="sr-only">답: </span>
              {row.reply}
            </span>
          ) : (
            <span className="mt-0.5 block truncate text-[12px] text-soft">
              {placeOf(row)}, {SURFACE_LABEL[row.surface]}
            </span>
          )}
        </span>
        <span className="pt-0.5 text-right text-[12px] text-soft tabular-nums">{shortDate(row.createdAt)}</span>
      </button>
      {expanded && (
        // 줄의 글과 같은 칸에 맞춰 이어 쓴다. 바탕이나 테두리로 한 겹 더 싸지 않는다
        <div id={detailId} className="grid grid-cols-[92px_minmax(0,1fr)_48px] gap-3 px-2 pb-4">
          <div className="col-start-2 min-w-0">
            <Reply key={`${row.status}:${row.reply ?? ""}`} row={row} busy={busy} onMark={onMark} />
            {row.changes && row.changes.length > 0 && <Changes changes={row.changes} />}
            <Details row={row} />
          </div>
        </div>
      )}
    </li>
  );
}

const PILL = "rounded-full border px-3 py-1 text-[12px] font-medium whitespace-nowrap aria-disabled:opacity-60";
const TEXT_BUTTON = "text-[12px] font-medium aria-disabled:opacity-60";
const CAPTION = "text-[12px] font-medium text-soft";

/**
 * 운영자의 답. 상태는 줄 왼쪽의 알약에 있으니 여기서 다시 쓰지 않는다.
 * 처리 전이면 답을 적고 상태를 고른다. 처리한 것은 제목 옆의 글 버튼으로 답을 고치거나 다시 연다
 */
function Reply({ row, busy, onMark }: { row: FeedbackRow; busy: boolean; onMark: Mark }) {
  const [reply, setReply] = useState(row.reply ?? "");
  const [editing, setEditing] = useState(false);
  const open = row.status === "OPEN";
  const save = async () => {
    if (await onMark(row, row.status, reply)) setEditing(false);
  };
  if (open || editing) {
    return (
      <section aria-label="운영자 답" className="mt-3">
        <h3 className={CAPTION}>운영자 답</h3>
        <textarea
          aria-label={`의견 #${row.id}에 다는 답`}
          placeholder="보낸 사람에게 보일 한 줄 답 (비워도 돼요)"
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          maxLength={MAX_REPLY_LENGTH}
          rows={2}
          className="mt-1.5 block w-full resize-y rounded-xl border border-line-strong px-3 py-2 text-[14px] leading-relaxed"
        />
        {/* disabled로 막으면 요청하는 동안 초점을 잃는다 */}
        <div className="mt-2 flex gap-1.5">
          {open ? (
            <>
              <button type="button" aria-disabled={busy} onClick={() => onMark(row, "DONE", reply)} className={`${PILL} border-accent-line text-accent-ink hover:bg-accent-soft`}>
                반영했어요
              </button>
              <button type="button" aria-disabled={busy} onClick={() => onMark(row, "DISMISSED", reply)} className={`${PILL} border-line-strong text-muted hover:bg-surface`}>
                반영하지 않아요
              </button>
            </>
          ) : (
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
          )}
        </div>
      </section>
    );
  }
  return (
    <section aria-label="운영자 답" className="mt-3">
      <div className="flex items-baseline gap-3">
        <h3 className={CAPTION}>운영자 답</h3>
        <button type="button" onClick={() => setEditing(true)} className={`${TEXT_BUTTON} text-accent-ink hover:underline`}>
          {row.reply ? "답 고치기" : "답 달기"}
        </button>
        <button type="button" aria-disabled={busy} onClick={() => onMark(row, "OPEN", "")} className={`${TEXT_BUTTON} text-soft hover:underline`}>
          다시 열기
        </button>
      </div>
      <p className={`mt-1 text-[14px] leading-relaxed whitespace-pre-wrap ${row.reply ? "text-ink" : "text-soft"}`}>{row.reply ?? "보낸 답이 없어요"}</p>
    </section>
  );
}

/** 처리하며 바꾼 문장. 바꾼 곳마다 전과 후를 두 칸에 나란히 두고, 지운 말과 넣은 말을 표시한다 (2026-12-21, 후보 그림 C에서 고름) */
function Changes({ changes }: { changes: FeedbackChange[] }) {
  return (
    <section aria-label="바뀐 문장" className="mt-4">
      <h3 className={CAPTION}>바뀐 문장 {changes.length}곳</h3>
      <ul className="mt-1.5 grid gap-3">
        {changes.map((change, i) => {
          const diff = diffWords(change.before, change.after);
          return (
            <li key={i}>
              {change.where && <p className="mb-1 text-[12px] text-soft">{change.where}</p>}
              <div className="grid grid-cols-2 gap-2 text-[13px] leading-relaxed">
                <div className="rounded-xl bg-surface px-3 py-2">
                  <p className="text-[11px] font-medium text-soft">전</p>
                  <p className="mt-0.5 break-words whitespace-pre-wrap text-sub">
                    {diff.before.map((part, k) =>
                      part.changed ? (
                        <del key={k} className="text-soft decoration-soft">
                          {part.text}
                        </del>
                      ) : (
                        <span key={k}>{part.text}</span>
                      ),
                    )}
                  </p>
                </div>
                <div className="rounded-xl bg-accent-soft px-3 py-2">
                  <p className="text-[11px] font-medium text-accent-ink">후</p>
                  <p className="mt-0.5 break-words whitespace-pre-wrap text-ink">
                    {diff.after.map((part, k) =>
                      part.changed ? (
                        <ins key={k} className="rounded-[3px] bg-accent-line/60 px-0.5 text-accent-ink no-underline">
                          {part.text}
                        </ins>
                      ) : (
                        <span key={k}>{part.text}</span>
                      ),
                    )}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 고칠 때만 필요한 것. 접어 둔다 */
function Details({ row }: { row: FeedbackRow }) {
  const group = groupFeedback([row])[0];
  const href = feedbackHref(row);
  const items: [string, string][] = [
    ["의견 번호", `#${row.id}`],
    ["보낸 시각", kstDateTime(row.createdAt)],
    ...(row.resolvedAt ? ([["처리한 시각", kstDateTime(row.resolvedAt)]] as [string, string][]) : []),
    [group.kind === "app" ? "다루는 곳" : "고칠 곳", fixPlace(group).replaceAll("`", "")],
    ...(group.kind !== "lesson" && row.targetText ? ([["그때의 글", row.targetText]] as [string, string][]) : []),
    ...Object.entries(row.context),
  ];
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-[12px] font-medium text-accent-ink">자세히</summary>
      <dl className="mt-2 grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-relaxed">
        {items.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-soft">{name}</dt>
            <dd className="break-words whitespace-pre-wrap text-sub">{value}</dd>
          </div>
        ))}
      </dl>
      {/* 지금의 문제를 학습자가 보는 화면으로 연다. 고친 뒤라면 그때의 글과 다를 수 있다 */}
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-soft"
        >
          {group.kind === "lesson" ? "레슨에서 열어 보기" : "지금의 문제 열어 보기"}
        </a>
      )}
    </details>
  );
}

/** 페이지 번호. 지금 페이지 앞뒤로 몇 개만 보인다 */
function Pager({ page, pages, onGo }: { page: number; pages: number; onGo: (page: number) => void }) {
  const from = Math.max(1, Math.min(page - 3, pages - 6));
  const numbers = Array.from({ length: Math.min(7, pages) }, (_, i) => from + i);
  const cell = "flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-[13px] tabular-nums";
  return (
    <nav aria-label="페이지" className="mt-4 flex justify-center gap-1">
      <button type="button" aria-label="앞 페이지" aria-disabled={page <= 1} onClick={() => page > 1 && onGo(page - 1)} className={`${cell} text-sub hover:bg-surface aria-disabled:opacity-40`}>
        ‹
      </button>
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n}페이지`}
          aria-current={n === page ? "page" : undefined}
          onClick={() => onGo(n)}
          className={`${cell} ${n === page ? "bg-accent-soft font-semibold text-accent-ink" : "text-sub hover:bg-surface"}`}
        >
          {n}
        </button>
      ))}
      <button type="button" aria-label="다음 페이지" aria-disabled={page >= pages} onClick={() => page < pages && onGo(page + 1)} className={`${cell} text-sub hover:bg-surface aria-disabled:opacity-40`}>
        ›
      </button>
    </nav>
  );
}
