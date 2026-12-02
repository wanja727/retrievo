import type { Metadata } from "next";
import { LoginScreen } from "@/features/login/LoginScreen";

export const metadata: Metadata = {
  title: "로그인 | Retrievo",
  // 공개 페이지라 검색엔진에 내보낸다 (나머지 화면은 layout의 noindex)
  robots: { index: true, follow: true },
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return <LoginScreen />;
}
