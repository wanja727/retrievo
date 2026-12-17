import type { Metadata } from "next";
import { FeedbackScreen } from "@/features/admin/FeedbackScreen";

// 운영자만 보는 화면. 관리자가 아니면 proxy가 404로 바꾼다 (src/proxy.ts)
export const metadata: Metadata = {
  title: "학습자 의견 | Retrievo",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminFeedbackPage() {
  return <FeedbackScreen />;
}
