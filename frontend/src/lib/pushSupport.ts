/*
 * 복습 알림에서 브라우저를 건드리지 않는 계산. 테스트하기 쉽게 lib/push.ts에서 떼어 두었다
 */

export interface BrowserFacts {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  userAgent: string;
  maxTouchPoints: number;
  /** 홈 화면에 설치한 앱으로 열렸는지 */
  standalone: boolean;
}

/** 아이패드는 Mac으로 소개하므로 터치가 되는 Mac도 iOS로 본다 */
export function isIos(facts: Pick<BrowserFacts, "userAgent" | "maxTouchPoints">): boolean {
  return /iPad|iPhone|iPod/.test(facts.userAgent) || (facts.userAgent.includes("Macintosh") && facts.maxTouchPoints > 1);
}

/** 구독 여부를 보기 전에 알 수 있는 것: 받을 수 있는 브라우저인지 */
export function supportOf(facts: BrowserFacts): "ok" | "needs-install" | "unsupported" {
  if (facts.serviceWorker && facts.pushManager && facts.notification) return "ok";
  // iOS Safari는 홈 화면에 추가하기 전에는 Push API를 내보이지 않는다
  if (isIos(facts) && !facts.standalone) return "needs-install";
  return "unsupported";
}

/** 알림을 받을 시각(한국 시간). minute은 0 또는 30 */
export interface ReminderTime {
  hour: number;
  minute: number;
}

/** 받을 시각을 화면에 적는 말. 6:00 → "오전 6시", 12:30 → "낮 12시 30분", 20:30 → "오후 8시 30분" */
export function timeLabel({ hour, minute }: ReminderTime): string {
  const base = hour === 12 ? "낮 12시" : hour < 12 ? `오전 ${hour}시` : `오후 ${hour - 12}시`;
  return minute === 0 ? base : `${base} ${minute}분`;
}

/** 시각을 select의 값으로 쓰는 수: 자정부터 센 분 */
export function timeValue({ hour, minute }: ReminderTime): number {
  return hour * 60 + minute;
}

export function timeOf(value: number): ReminderTime {
  return { hour: Math.floor(value / 60), minute: value % 60 };
}

/** 고를 수 있는 시각: 오전 6시부터 오후 11시 30분까지 30분 단위. 서버(Reminders.FIRST_HOUR, LAST_HOUR, MINUTE_STEP)와 같다 */
export const REMINDER_TIMES: ReminderTime[] = Array.from({ length: 36 }, (_, i) => timeOf(6 * 60 + i * 30));

/** VAPID 공개 키(base64url)를 구독에 넘길 바이트로 */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
