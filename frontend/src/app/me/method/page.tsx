import type { Metadata } from "next";
import { MethodScreen } from "@/features/me/MethodScreen";

export const metadata: Metadata = {
  title: "기억을 관리하는 방법: 인출 연습과 간격 반복 | Retrievo",
  description:
    "Retrievo가 무엇을 언제 다시 묻는지와 그 근거. 배우기 전에 먼저 꺼내기, 답을 고른 뒤에만 해설, 1일 3일 7일 18일 간격 복습을 학습 연구와 함께 설명해요.",
  // 로그인하지 않아도 보이는 글이라 검색엔진에 내보낸다 (나머지 화면은 layout의 noindex)
  robots: { index: true, follow: true },
  alternates: { canonical: "/me/method" },
};

export default function MethodPage() {
  return <MethodScreen />;
}
