/*
 * 학습한 시간 재기 (2026-12-12). 레슨 본문, 복습, 카드 복습, 면접 대비를 보고 있는 동안만 센다.
 * 추정하지 않고 실제로 잰다. 다만 화면을 켜 둔 채 자리를 비운 시간은 빼야 해서, 조작이 한동안 없으면 멈춘다.
 * 이 파일은 계산만 한다. 이벤트를 듣고 서버에 보내는 일은 components/StudyTimer.tsx가 한다.
 */

/** 마지막 조작(누르기, 스크롤, 자판) 뒤에 이만큼 지나면 세지 않는다. 긴 코드를 스크롤 없이 읽는 시간을 생각해 2분으로 잡았다 */
export const IDLE_MS = 120_000;

/** 한 번의 틱이 더할 수 있는 가장 긴 시간. 기기가 잠들었다 깨어나면 틱 사이가 길게 벌어진다 */
export const MAX_TICK_MS = 5_000;

/** 서버가 한 번에 받는 가장 긴 시간(초). StudyTimeController.MAX_SECONDS와 같다 */
export const MAX_SEND_SECONDS = 300;

/** 학습 시간을 세는 화면인가. 레슨 목록(/lessons)은 세지 않고 레슨 본문(/lessons/이름)부터 센다 */
export function isStudyPath(pathname: string): boolean {
  return /^\/lessons\/[^/]+/.test(pathname) || /^\/(check|cards|interview)(\/|$)/.test(pathname);
}

export interface StudyClock {
  /** 아직 서버에 보내지 않은 시간(ms) */
  pending: number;
  /** 마지막으로 틱을 센 시각. 세지 않는 동안에는 null이다 */
  lastTick: number | null;
  /** 마지막으로 조작한 시각 */
  lastActive: number;
}

export function newClock(now: number): StudyClock {
  return { pending: 0, lastTick: null, lastActive: now };
}

/**
 * 시간이 흐른 것을 반영한다. counting은 지금 셀 조건(학습 화면이고 화면이 보인다)인지다.
 * 조작이 IDLE_MS 넘게 없었으면 세지 않는다. 다시 세기 시작한 첫 틱은 기준만 잡고 더하지 않는다
 */
export function tick(clock: StudyClock, now: number, counting: boolean): StudyClock {
  if (!counting || now - clock.lastActive > IDLE_MS) return { ...clock, lastTick: null };
  if (clock.lastTick === null) return { ...clock, lastTick: now };
  const elapsed = Math.min(Math.max(now - clock.lastTick, 0), MAX_TICK_MS);
  return { ...clock, pending: clock.pending + elapsed, lastTick: now };
}

/** 조작이 있었다 */
export function touch(clock: StudyClock, now: number): StudyClock {
  return { ...clock, lastActive: now };
}

/** 보낼 만큼(1초 이상) 쌓였으면 보낼 초와, 그만큼 뺀 시계를 준다. 1초에 못 미치는 나머지는 남겨 둔다 */
export function take(clock: StudyClock): { seconds: number; clock: StudyClock } {
  const seconds = Math.min(Math.floor(clock.pending / 1000), MAX_SEND_SECONDS);
  return { seconds, clock: { ...clock, pending: clock.pending - seconds * 1000 } };
}
