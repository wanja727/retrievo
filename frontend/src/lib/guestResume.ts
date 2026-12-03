import type { RetrySummary } from "@/features/solve/RetrySolve";

/*
 * 로그인하지 않고 읽던 레슨과 거기서 낸 답. 로그인하고 돌아오면 그 답을 그대로 제출해 기록을 잇고,
 * 읽던 레슨으로 돌려보낸다 (components/GuestResume.tsx).
 *
 * - 카카오 로그인은 같은 탭에서 다녀오므로 sessionStorage에 둔다. 탭을 닫으면 지워진다
 * - 서버에는 로그인한 뒤에만, 보통의 레슨 답 제출(POST /api/submissions)로 보낸다. 서버가 다시 채점한다
 * - 한 시간이 지난 것은 버린다. 한참 뒤에 로그인했는데 엉뚱한 레슨으로 끌려가지 않게 한다
 */

export const RESUME_KEY = "retrievo.guest.resume";
const MAX_AGE_MS = 60 * 60 * 1000;

/** 낸 답 하나. id는 제출할 때 쓸 clientSubmissionId: 이어받기가 두 번 돌아도 한 번만 기록된다 */
export interface GuestAttempt {
  id: string;
  questionVersionId: number;
  selected: string;
}

export interface GuestResume {
  slug: string;
  /** 마지막으로 고친 때 (ms) */
  at: number;
  attempts: GuestAttempt[];
  /** 문제를 모두 맞혀 끝냈으면 그 요약. 끝내지 않았으면 답을 잇지 않고 레슨으로만 돌려보낸다 */
  done: RetrySummary | null;
}

/** 이 레슨을 읽는 중이라고 적는다. 같은 레슨이면 낸 답을 그대로 두고, 다른 레슨이면 새로 시작한다 */
export function reading(prev: GuestResume | null, slug: string, now: number): GuestResume {
  if (prev && prev.slug === slug && isFresh(prev, now)) return { ...prev, at: now };
  return { slug, at: now, attempts: [], done: null };
}

/** 문제 풀기를 (다시) 시작했다. 앞서 낸 답은 버린다 */
export function restarted(prev: GuestResume | null, slug: string, now: number): GuestResume {
  return { slug, at: now, attempts: [], done: null };
}

export function withAttempt(prev: GuestResume | null, slug: string, attempt: GuestAttempt, now: number): GuestResume {
  const base = reading(prev, slug, now);
  return { ...base, attempts: [...base.attempts, attempt] };
}

export function withDone(prev: GuestResume | null, slug: string, done: RetrySummary, now: number): GuestResume {
  return { ...reading(prev, slug, now), done };
}

export function isFresh(state: GuestResume, now: number): boolean {
  return now - state.at <= MAX_AGE_MS;
}

/** 저장된 글을 읽는다. 모양이 맞지 않으면 없는 것으로 본다 */
export function parseResume(raw: string | null): GuestResume | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<GuestResume> | null;
    if (!v || typeof v.slug !== "string" || typeof v.at !== "number" || !Array.isArray(v.attempts)) return null;
    const attempts = v.attempts.filter(
      (a): a is GuestAttempt =>
        !!a && typeof a.id === "string" && typeof a.questionVersionId === "number" && typeof a.selected === "string",
    );
    const done =
      v.done && typeof v.done.total === "number" && typeof v.done.firstCorrect === "number"
        ? { total: v.done.total, firstCorrect: v.done.firstCorrect }
        : null;
    return { slug: v.slug, at: v.at, attempts, done };
  } catch {
    return null;
  }
}

/** 레슨 주소에 붙여 "방금 이어받은 결과"를 알리는 값 (?done=3-2: 3문제 가운데 처음에 2개 맞힘) */
export function doneParam(done: RetrySummary): string {
  return `${done.total}-${done.firstCorrect}`;
}

export function parseDoneParam(raw: string | null): RetrySummary | null {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(raw ?? "");
  if (!m) return null;
  const total = Number(m[1]);
  const firstCorrect = Number(m[2]);
  return total >= 1 && firstCorrect <= total ? { total, firstCorrect } : null;
}

function update(change: (prev: GuestResume | null, now: number) => GuestResume): void {
  try {
    const now = Date.now();
    const next = change(parseResume(window.sessionStorage.getItem(RESUME_KEY)), now);
    window.sessionStorage.setItem(RESUME_KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못하면 이어받지 못할 뿐이다
  }
}

export const guestResume = {
  reading: (slug: string) => update((prev, now) => reading(prev, slug, now)),
  restarted: (slug: string) => update((prev, now) => restarted(prev, slug, now)),
  attempt: (slug: string, questionVersionId: number, selected: string) =>
    update((prev, now) => withAttempt(prev, slug, { id: crypto.randomUUID(), questionVersionId, selected }, now)),
  done: (slug: string, summary: RetrySummary) => update((prev, now) => withDone(prev, slug, summary, now)),
  /** 이어받을 것이 있으면 돌려준다. 지우지는 않는다 */
  peek(): GuestResume | null {
    try {
      const state = parseResume(window.sessionStorage.getItem(RESUME_KEY));
      return state && isFresh(state, Date.now()) ? state : null;
    } catch {
      return null;
    }
  },
  clear(): void {
    try {
      window.sessionStorage.removeItem(RESUME_KEY);
    } catch {
      // 지우지 못해도 한 시간이 지나면 쓰지 않는다
    }
  },
};
