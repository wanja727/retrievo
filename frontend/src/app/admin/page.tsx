import type { Metadata } from "next";
import { AdminScreen } from "@/features/admin/AdminScreen";

// 운영자만 보는 화면. 검색엔진에 내보내지 않고 사이트맵에도 넣지 않는다.
// 관리자가 아니면 proxy가 화면을 그리기 전에 404로 바꾼다 (src/proxy.ts)
export const metadata: Metadata = {
  title: "운영 지표 | Retrievo",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminPage() {
  return <AdminScreen />;
}
