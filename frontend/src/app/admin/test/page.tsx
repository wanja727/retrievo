import type { Metadata } from "next";
import { TestScreen } from "@/features/admin/TestScreen";

// 운영자만 보는 화면. 관리자가 아니면 proxy가 404로 바꾼다 (src/proxy.ts)
export const metadata: Metadata = {
  title: "화면 테스트 | Retrievo",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminTestPage() {
  return <TestScreen />;
}
