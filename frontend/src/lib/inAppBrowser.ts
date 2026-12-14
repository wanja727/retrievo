/*
 * 앱 안의 브라우저(카카오톡, 네이버 앱, 인스타그램 같은 앱이 링크를 열 때 쓰는 웹뷰)를 알아보고,
 * 같은 주소를 기본 브라우저에서 여는 길을 만든다 (2026-12-15).
 *
 * Google은 이런 웹뷰에서 로그인을 막는다 (403 disallowed_useragent). 카카오톡으로 받은 링크로 들어온 사람은
 * Google 로그인 버튼을 눌러도 오류 화면만 본다. 그래서 로그인 화면이 버튼을 누를 때 기본 브라우저로 옮긴다
 * (features/login/LoginScreen.tsx). 소개 화면과 레슨은 웹뷰에서도 잘 읽히므로 옮기지 않는다.
 *
 * 밖으로 여는 방법은 앱과 기기마다 다르다:
 * - 카카오톡: 카카오톡이 받는 주소 kakaotalk://web/openExternal
 * - 라인: 주소에 openExternalBrowser=1을 붙인다
 * - 그 밖의 Android 앱: intent 주소로 Chrome을 연다. Chrome이 없으면 같은 주소를 그대로 연다
 * - 그 밖의 아이폰 앱(네이버, 인스타그램 등): 코드로 여는 믿을 만한 방법이 없다. x-safari-https 주소는 앱이 막기도 해서 쓰지 않는다.
 *   openUrl을 null로 두고 화면이 "Safari로 열기"를 안내한다
 *
 * 알아보는 것은 이름이 알려진 앱과 Android의 웹뷰 표시(wv)뿐이다. 모르는 것을 웹뷰로 잘못 알면 멀쩡한 브라우저에서
 * 로그인이 막히므로 넓게 잡지 않는다. Play에서 설치한 앱(TWA)과 홈 화면에 추가한 앱은 웹뷰가 아니다.
 */

export interface InAppBrowser {
  /** 화면에 적을 앱 이름. 어느 앱인지 모르면 "이 앱" */
  app: string;
  /** 누르면 기본 브라우저가 열리는 주소. 코드로 열 방법이 없으면 null */
  openUrl: string | null;
}

/** 이름이 알려진 앱. 사용자 에이전트에 적힌 표시로 알아본다 */
const APPS: readonly { pattern: RegExp; app: string }[] = [
  { pattern: /KAKAOTALK/i, app: "카카오톡" },
  { pattern: /\bLine\//, app: "라인" },
  { pattern: /NAVER\(inapp/i, app: "네이버 앱" },
  { pattern: /DaumApps/i, app: "다음 앱" },
  { pattern: /Instagram/i, app: "인스타그램" },
  { pattern: /FBAN|FBAV|FB_IAB/, app: "페이스북" },
  { pattern: /everytimeApp/i, app: "에브리타임" },
];

/**
 * 지금 브라우저가 앱 안의 브라우저이면 그 앱과 밖으로 여는 주소를, 아니면 null을 준다.
 * url은 기본 브라우저에서 열 https 주소다
 */
export function inAppBrowser(userAgent: string, url: string): InAppBrowser | null {
  const known = APPS.find((a) => a.pattern.test(userAgent));
  const android = /Android/i.test(userAgent);
  // Android의 웹뷰는 사용자 에이전트에 "; wv)"가 들어 있다
  const webview = android && /;\s*wv\)/.test(userAgent);
  if (!known && !webview) return null;

  const app = known?.app ?? "이 앱";
  if (app === "카카오톡") return { app, openUrl: `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` };
  if (app === "라인") return { app, openUrl: withParam(url, "openExternalBrowser", "1") };
  if (android) return { app, openUrl: chromeIntent(url) };
  return { app, openUrl: null };
}

function withParam(url: string, key: string, value: string): string {
  const u = new URL(url);
  u.searchParams.set(key, value);
  return u.toString();
}

/** Android에서 Chrome으로 여는 intent 주소. Chrome이 없으면 browser_fallback_url을 지금 자리에서 연다 */
function chromeIntent(url: string): string {
  const u = new URL(url);
  const rest = `${u.host}${u.pathname}${u.search}`;
  return `intent://${rest}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
