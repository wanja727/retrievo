import { describe, expect, it } from "vitest";
import { isIos, keyBytes, REMINDER_TIMES, supportOf, timeLabel, timeOf, timeValue, type BrowserFacts } from "./pushSupport";

const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";

function facts(over: Partial<BrowserFacts>): BrowserFacts {
  return {
    serviceWorker: true,
    pushManager: true,
    notification: true,
    userAgent: ANDROID_CHROME,
    maxTouchPoints: 5,
    standalone: false,
    ...over,
  };
}

describe("supportOf", () => {
  it("Push API가 있으면 받을 수 있다", () => {
    expect(supportOf(facts({}))).toBe("ok");
    expect(supportOf(facts({ userAgent: IPHONE_SAFARI, standalone: true }))).toBe("ok");
  });

  it("아이폰의 Safari는 홈 화면에 추가해야 받을 수 있다", () => {
    expect(supportOf(facts({ userAgent: IPHONE_SAFARI, pushManager: false, notification: false }))).toBe("needs-install");
    expect(supportOf(facts({ userAgent: IPAD_AS_MAC, pushManager: false, notification: false }))).toBe("needs-install");
  });

  it("홈 화면에 추가했는데도 없으면 지원하지 않는 버전이다", () => {
    expect(supportOf(facts({ userAgent: IPHONE_SAFARI, pushManager: false, standalone: true }))).toBe("unsupported");
  });

  it("앱 안의 브라우저처럼 Push API가 없는 곳은 지원하지 않는다", () => {
    expect(supportOf(facts({ pushManager: false }))).toBe("unsupported");
    expect(supportOf(facts({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0, pushManager: false }))).toBe("unsupported");
  });
});

describe("isIos", () => {
  it("터치가 되는 Mac은 아이패드다", () => {
    expect(isIos({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: ANDROID_CHROME, maxTouchPoints: 5 })).toBe(false);
  });
});

describe("timeLabel", () => {
  it("오전, 낮, 오후로 적고 정각이면 분을 적지 않는다", () => {
    expect(timeLabel({ hour: 6, minute: 0 })).toBe("오전 6시");
    expect(timeLabel({ hour: 12, minute: 0 })).toBe("낮 12시");
    expect(timeLabel({ hour: 12, minute: 30 })).toBe("낮 12시 30분");
    expect(timeLabel({ hour: 20, minute: 0 })).toBe("오후 8시");
    expect(timeLabel({ hour: 20, minute: 30 })).toBe("오후 8시 30분");
    expect(timeLabel({ hour: 23, minute: 30 })).toBe("오후 11시 30분");
  });

  it("고를 수 있는 시각은 오전 6시부터 오후 11시 30분까지 30분 단위다", () => {
    expect(REMINDER_TIMES).toHaveLength(36);
    expect(REMINDER_TIMES[0]).toEqual({ hour: 6, minute: 0 });
    expect(REMINDER_TIMES[1]).toEqual({ hour: 6, minute: 30 });
    expect(REMINDER_TIMES.at(-1)).toEqual({ hour: 23, minute: 30 });
  });

  it("select의 값과 시각을 서로 바꾼다", () => {
    expect(timeValue({ hour: 20, minute: 30 })).toBe(1230);
    expect(timeOf(1230)).toEqual({ hour: 20, minute: 30 });
  });
});

describe("keyBytes", () => {
  it("base64url 키를 바이트로 푼다", () => {
    // RFC 8291의 예제에 나오는 공개 키. 압축하지 않은 P-256 점은 0x04로 시작하는 65바이트다
    const bytes = keyBytes("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });
});
