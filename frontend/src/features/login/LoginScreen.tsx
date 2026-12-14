"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { TextButton } from "@/components/ui/buttons";
import { LogoMark } from "@/components/ui/LogoMark";
import { track } from "@/lib/analytics";
import { apiMode } from "@/lib/api";
import { inAppBrowser, type InAppBrowser } from "@/lib/inAppBrowser";
import { type LoginProvider, loginProviderNames, loginProviders, loginUrl } from "@/lib/loginProviders";
import { memberHint } from "@/lib/memberHint";
import { useClientValue } from "@/lib/useRemote";

type Notice = "error" | "deleted" | null;

/** 받아 오는 것. Google은 닉네임이 없어서 이름을 받는다 */
const WHAT_WE_GET =
  loginProviders.length === 1
    ? loginProviders[0] === "google"
      ? "Google에서 이름만 받아 와요."
      : `${loginProviderNames()}에서 닉네임만 받아 와요.`
    : loginProviders.includes("google")
      ? "로그인한 곳에서 닉네임이나 이름만 받아 와요."
      : "로그인한 곳에서 닉네임만 받아 와요.";

/** 로그인에 실패했거나(?error) 계정을 지우고 돌아왔으면(?deleted) 그 안내를 보인다 */
function readNotice(): Notice {
  const params = new URLSearchParams(window.location.search);
  if (params.has("error")) return "error";
  if (params.has("deleted")) return "deleted";
  return null;
}

/**
 * 목 API에서 앱 안의 브라우저인 척할 때 쓰는 사용자 에이전트 (/login?inapp=kakaotalk, android, ios). 화면 점검에 쓴다:
 * 목 API의 로그인 화면은 버튼 대신 "둘러보기"를 보여서, 이 값이 있으면 Google 버튼을 대신 보인다
 */
const PRETEND_IN_APP: Record<string, string> = {
  kakaotalk: "Mozilla/5.0 (iPhone) Mobile/15E148 KAKAOTALK/11.2.0 (INAPP)",
  android: "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) Chrome/131.0.0.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone) Mobile/15E148 NAVER(inapp; search; 2000; 12.9.5; 15PRO)",
};

/** readInApp이 한 번 만든 답. useClientValue는 같은 값을 물을 때마다 같은 객체를 받아야 한다 (useSyncExternalStore) */
let inAppCache: { key: string; value: InAppBrowser | null } | null = null;

/** 앱 안의 브라우저인지. 로그인 화면의 주소를 기본 브라우저에서 열게 한다 (lib/inAppBrowser.ts) */
function readInApp(): InAppBrowser | null {
  const pretend = apiMode === "mock" ? new URLSearchParams(window.location.search).get("inapp") : null;
  const userAgent = pretend ? (PRETEND_IN_APP[pretend] ?? "") : window.navigator.userAgent;
  if (inAppCache?.key !== userAgent) {
    inAppCache = { key: userAgent, value: inAppBrowser(userAgent, `${window.location.origin}/login`) };
  }
  return inAppCache.value;
}

/**
 * 로그인. 카카오, Google, 네이버 가운데 켜 둔 것을 쓴다 (ADR-010). 비밀번호를 받지 않는다.
 * 버튼은 키를 넣은 곳의 것만 보인다 (lib/loginProviders.ts).
 * Google은 앱 안의 브라우저(카카오톡으로 받은 링크 등)에서 로그인을 막는다. 그때는 Google 버튼이 로그인으로 가지 않고
 * 이 화면을 기본 브라우저에서 다시 연다. 열지 못하는 앱에서는 여는 방법을 안내한다.
 * 로그인 버튼은 각 회사의 디자인 가이드(색, 심볼, 문구)를 따른다. 화면의 나머지는 파스텔 테마다 (ADR-023).
 */
export function LoginScreen() {
  const notice = useClientValue<Notice>(readNotice, null);
  const inApp = useClientValue<InAppBrowser | null>(readInApp, null);
  /** 기본 브라우저로 옮기려고 버튼을 눌렀는지. 옮겨지지 않은 사람에게 여는 방법을 보인다 */
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  // 목 API에서 앱 안의 브라우저인 척할 때는 Google 버튼을 보인다
  const pretending = apiMode === "mock" && inApp !== null;
  const providers: readonly LoginProvider[] = pretending ? ["google"] : loginProviders;
  /** Google 로그인이 막히는 자리인지 */
  const blocked = inApp !== null && providers.includes("google");

  const copyAddress = async () => {
    try {
      await window.navigator.clipboard.writeText(`${window.location.origin}/login`);
      setCopied(true);
    } catch {
      // 복사를 막는 앱도 있다. 안내 글의 주소를 직접 적으면 된다
    }
  };

  return (
    <main className="app-frame celebrate compact">
      <section className="flex flex-1 flex-col justify-center px-6">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          <LogoMark className="h-7 rounded-lg" />
          Retrievo
        </div>
        <h1 className="mt-5 text-[40px] leading-[1.25] font-semibold tracking-[-1.2px]">
          꺼낼수록
          <br />
          <span className="text-accent-ink">쌓이는 지식</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          답을 먼저 꺼내고, 며칠 간격으로 다시 물어서 오래 남게 해요.
        </p>
      </section>

      <div className="px-6 pb-8">
        {notice === "error" && (
          <p role="alert" className="mb-3 text-center text-[13px] text-wrong">
            로그인하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        {notice === "deleted" && (
          <p role="status" className="mb-3 text-center text-[13px] text-muted">
            계정과 학습 기록을 모두 지웠어요.
          </p>
        )}
        {blocked && inApp && (
          <div role="status" className="mb-3 rounded-2xl bg-accent-soft px-4 py-3 text-[13px] leading-relaxed text-ink-2">
            {leaving || !inApp.openUrl ? (
              <>
                <p>
                  {inApp.app} 안에서는 Google 로그인이 막혀 있어요. 화면의 메뉴에서 &quot;다른 브라우저로 열기&quot;를
                  누르거나, 주소를 복사해 Safari나 Chrome에 붙여 넣어 주세요.
                </p>
                <button
                  type="button"
                  onClick={copyAddress}
                  className="mt-1 -ml-1 flex min-h-11 items-center px-1 font-semibold text-accent-ink underline underline-offset-2"
                >
                  {copied ? "주소를 복사했어요" : "주소 복사하기"}
                </button>
              </>
            ) : (
              <p>{inApp.app} 안에서는 Google 로그인이 막혀 있어요. 버튼을 누르면 기본 브라우저에서 이어 가요.</p>
            )}
          </div>
        )}
        {apiMode === "mock" && !pretending ? (
          <Link
            href="/"
            className="btn-primary flex h-14 w-full items-center justify-center rounded-full text-[17px] font-semibold text-white"
          >
            목 API로 둘러보기
          </Link>
        ) : (
          <div className="space-y-2">
            {providers.map((provider) => (
              <a
                key={provider}
                href={loginUrl(provider)}
                onClick={(e) => {
                  if (provider === "google" && inApp) {
                    // 여기서 Google로 가면 오류 화면만 본다. 이 화면을 기본 브라우저에서 다시 연다
                    e.preventDefault();
                    setLeaving(true);
                    if (inApp.openUrl && apiMode !== "mock") window.location.href = inApp.openUrl;
                    return;
                  }
                  // 로그인하고 돌아오는 첫 화면에 소개 화면이 비치지 않게 미리 표시해 둔다. 로그인을 그만두고 돌아와도 서버의 답이 오면 지워진다
                  memberHint.set();
                  track("login_clicked", { provider }, true);
                }}
                className={`flex h-14 w-full items-center justify-center gap-2 rounded-xl text-[17px] font-semibold ${BUTTONS[provider].className}`}
              >
                {BUTTONS[provider].symbol}
                {BUTTONS[provider].label}
              </a>
            ))}
          </div>
        )}
        <p className="mt-3 text-center text-[13px] leading-relaxed text-soft">
          비밀번호는 받지 않아요. {WHAT_WE_GET}
          <br />
          로그인하면{" "}
          <Link href="/legal/terms" className="underline underline-offset-2">
            이용약관
          </Link>
          과{" "}
          <Link href="/legal/privacy" className="underline underline-offset-2">
            개인정보처리방침
          </Link>
          에 동의하는 것으로 봐요.
        </p>
        <TextButton href="/try" className="mt-2">
          로그인 없이 레슨 하나 풀어 보기
        </TextButton>
      </div>
    </main>
  );
}

/** Google "G" 로고. 색을 바꾸지 않는다 (Google 브랜드 가이드) */
function GoogleSymbol() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}

/** 네이버 "N" 심볼 */
function NaverSymbol() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path fill="#FFFFFF" d="M10.85 8.56 4.92 0H0v16h5.15V7.44L11.08 16H16V0h-5.15z" />
    </svg>
  );
}

/** 카카오 말풍선 심볼 */
function KakaoSymbol() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#000000"
        d="M12 3C6.48 3 2 6.58 2 11c0 2.85 1.86 5.35 4.66 6.77-.2.74-.74 2.7-.85 3.12-.13.52.19.51.4.37.17-.11 2.62-1.78 3.68-2.5.69.1 1.39.15 2.11.15 5.52 0 10-3.58 10-8S17.52 3 12 3z"
      />
    </svg>
  );
}

/** 버튼의 색, 심볼, 문구. 각 회사의 로그인 버튼 가이드를 따른다 */
const BUTTONS: Record<LoginProvider, { className: string; symbol: ReactNode; label: string }> = {
  kakao: { className: "bg-[#FEE500] text-black/85", symbol: <KakaoSymbol />, label: "카카오 로그인" },
  google: {
    className: "border border-[#747775] bg-white text-[#1F1F1F]",
    symbol: <GoogleSymbol />,
    label: "Google로 로그인",
  },
  naver: { className: "bg-[#03C75A] text-white", symbol: <NaverSymbol />, label: "네이버 로그인" },
};
