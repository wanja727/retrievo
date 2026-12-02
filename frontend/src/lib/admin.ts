import type { AdminRate } from "./api/types";

/** 재방문율(0~100, 반올림). 잴 수 있는 사람이 없으면 null: 화면은 숫자 대신 "아직 없음"을 보여 준다 */
export function ratePercent(rate: AdminRate): number | null {
  if (rate.eligible === 0) return null;
  return Math.round((rate.returned / rate.eligible) * 100);
}

/** 어림 비용. 1원보다 적으면 "1원 미만", 그 밖에는 원 단위로 반올림한다 */
export function formatWon(won: number): string {
  if (won === 0) return "0원";
  if (won < 1) return "1원 미만";
  return `${Math.round(won).toLocaleString("ko-KR")}원`;
}

/** 큰 수를 만, 억 단위로 줄인다. 만보다 작으면 그대로 */
export function compactNumber(n: number): string {
  if (n < 10_000) return n.toLocaleString("ko-KR");
  if (n < 100_000_000) return `${trim(n / 10_000)}만`;
  return `${trim(n / 100_000_000)}억`;
}

function trim(n: number): string {
  return n >= 100 ? Math.round(n).toLocaleString("ko-KR") : String(Math.round(n * 10) / 10);
}

/** "2026-11-30" → "11월 30일" */
export function monthDay(date: string): string {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;
}

/** 시각을 한국 시간으로: "12월 2일 9:41" */
export function kstDateTime(iso: string): string {
  const kst = new Date(Date.parse(iso) + 9 * 3_600_000);
  const minutes = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${kst.getUTCHours()}:${minutes}`;
}
