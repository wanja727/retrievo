import type { Metadata, Viewport } from "next";
import { Inter_Tight, JetBrains_Mono, Noto_Sans_KR } from "next/font/google";
import { Analytics } from "@/components/Analytics";
import { GuestResume } from "@/components/GuestResume";
import { PushSync } from "@/components/PushSync";
import { StudyTimer } from "@/components/StudyTimer";
import { apiMode } from "@/lib/api";
import { RESUME_KEY } from "@/lib/guestResume";
import { MEMBER_KEY } from "@/lib/memberHint";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

// 숫자·영문은 Inter Tight, 한글은 Noto Sans KR, 코드는 JetBrains Mono (ADR-018)
const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Retrievo",
  description: "꺼낼수록 지식이 쌓이는 인출 효과 기반 학습 서비스",
  // 로그인 뒤의 앱 화면은 사람마다 다르고 검색에 나올 것이 없다. 기본은 검색엔진에 내보내지 않고,
  // 공개 페이지(첫 화면의 서비스 소개, 레슨 본문, 로그인, 약관과 개인정보처리방침)만 각자 index로 연다
  robots: { index: false, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

/*
 * 백엔드 미리 깨우기. 백엔드(Cloud Run)는 요청이 없으면 0대로 내려가서, 다시 켜질 때 첫 요청이 10초쯤 걸린다.
 * 화면의 JS가 내려받아져 실행되기를 기다리지 않고, HTML이 도착하자마자 가벼운 요청을 하나 보내 켜지기 시작하게 한다.
 * 응답은 쓰지 않는다. 로그인 화면처럼 API를 부르지 않는 화면에서도 깨워 둔다. 목 API로 개발할 때는 보내지 않는다.
 */
const WAKE_BACKEND = `fetch("/api/me",{credentials:"same-origin",headers:{Accept:"application/json"}}).catch(function(){})`;

/*
 * 로그인하지 않고 읽던 레슨이 있으면(lib/guestResume.ts) 첫 화면을 그리기 전에 가린다 (globals.css의 data-resuming).
 * 로그인하고 돌아온 사람은 곧 그 레슨으로 넘어가므로 첫 화면이 잠깐 비치지 않게 한다. 가림은 GuestResume이 걷는다.
 * 화면을 그리기 전에 붙여야 해서 인라인 스크립트로 둔다. html에 속성을 더하므로 suppressHydrationWarning이 필요하다
 */
const COVER_RESUME = `try{if(location.pathname==="/"&&sessionStorage.getItem(${JSON.stringify(RESUME_KEY)}))document.documentElement.dataset.resuming="1"}catch(e){}`;

/*
 * 첫 화면(/)의 HTML에는 누구에게나 서비스 소개가 들어 있다 (app/page.tsx). 이 브라우저에서 로그인한 적이 있으면(lib/memberHint.ts)
 * 화면을 그리기 전에 소개 화면을 가려서, 로그인한 사람에게 소개 화면이 잠깐 비치지 않게 한다 (globals.css의 data-member).
 * 로그인하지 않은 것으로 확인되면 HomeSwitch가 가림을 걷는다
 */
const COVER_LANDING = `try{if(location.pathname==="/"&&localStorage.getItem(${JSON.stringify(MEMBER_KEY)}))document.documentElement.dataset.member="1"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      suppressHydrationWarning
      className={`${interTight.variable} ${notoSansKr.variable} ${jetbrainsMono.variable} antialiased`}
    >
      <head>
        {/* next/script의 beforeInteractive는 인라인 코드를 Next 런타임이 받아진 뒤에 실행해서, 그냥 script를 쓴다 */}
        <script id="cover-resume" dangerouslySetInnerHTML={{ __html: COVER_RESUME }} />
        <script id="cover-landing" dangerouslySetInnerHTML={{ __html: COVER_LANDING }} />
        {apiMode === "http" && <script id="wake-backend" dangerouslySetInnerHTML={{ __html: WAKE_BACKEND }} />}
      </head>
      <body className="font-sans">
        {children}
        <Analytics />
        <PushSync />
        <StudyTimer />
        <GuestResume />
      </body>
    </html>
  );
}
