/*
 * 로그인하지 않은 사람이 읽은 레슨. "로그인하면 다시 물어 줘요" 띠를 언제 보일지 정하려고 센다.
 * 이 브라우저(localStorage)에만 두고 서버나 방문 통계로 보내지 않는다. 본문은 가리지 않는다 (docs/roadmap.md "가입 권유").
 */

const SEEN_KEY = "retrievo.guest.lessons";
const DISMISSED_KEY = "retrievo.guest.nudge.off";

/** 기억하는 레슨 수의 상한. 띠에는 "여러 개 읽었다"만 필요하다 */
const MAX_SEEN = 30;

/** 읽은 레슨 목록에 이 레슨을 더한다. 이미 있으면 그대로, 상한을 넘으면 오래된 것부터 버린다 */
export function addSeen(seen: readonly string[], slug: string): string[] {
  if (seen.includes(slug)) return [...seen];
  return [...seen, slug].slice(-MAX_SEEN);
}

/**
 * 띠를 보일 때인가. 두 번째 레슨부터는 열자마자, 첫 레슨에서는 본문의 절반을 읽은 뒤(readHalf)에 보인다.
 * 검색으로 온 사람은 대부분 레슨 하나만 읽고 떠나서 두 번째 레슨만 기다리면 띠를 보지 못한다.
 * 그렇다고 들어오자마자 권하면 아직 읽은 것이 없어 띠의 말("읽은 레슨, 며칠 뒤에도 기억날까요?")이 맞지 않는다.
 * 닫은 적이 있으면 guestLessonCount가 0을 준다
 */
export function shouldNudge(seenCount: number, readHalf: boolean): boolean {
  return seenCount >= 2 || (seenCount === 1 && readHalf);
}

function parse(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/**
 * 이 레슨까지 쳐서 읽은 레슨 수. 띠를 닫았으면 0이다 (띠를 보이지 않는다).
 * 읽기만 한다: 화면을 그리는 중에 불러도 된다. 적는 것은 recordGuestLesson이 한다.
 * 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 늘 첫 레슨으로 본다: 띠가 뜨지 않는다
 */
export function guestLessonCount(slug: string): number {
  try {
    if (window.localStorage.getItem(DISMISSED_KEY) !== null) return 0;
    return addSeen(parse(window.localStorage.getItem(SEEN_KEY)), slug).length;
  } catch {
    return 1;
  }
}

/** 이 레슨을 읽은 것으로 적는다 */
export function recordGuestLesson(slug: string): void {
  try {
    const seen = addSeen(parse(window.localStorage.getItem(SEEN_KEY)), slug);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // 적지 못하면 다음 레슨도 첫 레슨으로 본다
  }
}

/** 띠를 닫았다. 다시 조르지 않는다 */
export function dismissGuestNudge(): void {
  try {
    window.localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // 저장하지 못하면 이 화면에서만 닫힌다
  }
}
