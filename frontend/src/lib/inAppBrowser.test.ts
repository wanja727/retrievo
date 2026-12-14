import { describe, expect, it } from "vitest";
import { inAppBrowser } from "./inAppBrowser";

const URL_ = "https://retrievo.kr/login";

const UA = {
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  desktopChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  kakaoAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK/11.2.0 (INAPP)",
  kakaoIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK/11.2.0 (INAPP)",
  naverIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.9.5; 15PRO)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 350.0.0.0.0 Android",
  lineIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0",
  unknownAndroidWebview:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("inAppBrowser", () => {
  it("보통의 브라우저는 앱 안의 브라우저가 아니다", () => {
    expect(inAppBrowser(UA.androidChrome, URL_)).toBeNull();
    expect(inAppBrowser(UA.iosSafari, URL_)).toBeNull();
    expect(inAppBrowser(UA.desktopChrome, URL_)).toBeNull();
  });

  it("카카오톡은 기기와 상관없이 카카오톡의 주소로 밖에서 연다", () => {
    const expected = { app: "카카오톡", openUrl: "kakaotalk://web/openExternal?url=https%3A%2F%2Fretrievo.kr%2Flogin" };
    expect(inAppBrowser(UA.kakaoAndroid, URL_)).toEqual(expected);
    expect(inAppBrowser(UA.kakaoIos, URL_)).toEqual(expected);
  });

  it("라인은 주소에 표시를 붙인다", () => {
    expect(inAppBrowser(UA.lineIos, URL_)).toEqual({
      app: "라인",
      openUrl: "https://retrievo.kr/login?openExternalBrowser=1",
    });
  });

  it("그 밖의 Android 앱은 Chrome으로 여는 intent 주소를 쓴다", () => {
    const intent =
      "intent://retrievo.kr/login#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fretrievo.kr%2Flogin;end";
    expect(inAppBrowser(UA.instagramAndroid, URL_)).toEqual({ app: "인스타그램", openUrl: intent });
    expect(inAppBrowser(UA.unknownAndroidWebview, URL_)).toEqual({ app: "이 앱", openUrl: intent });
  });

  it("그 밖의 아이폰 앱은 코드로 열 방법이 없다", () => {
    expect(inAppBrowser(UA.naverIos, URL_)).toEqual({ app: "네이버 앱", openUrl: null });
  });
});
