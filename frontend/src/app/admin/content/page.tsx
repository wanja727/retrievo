import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentScreen } from "@/features/admin/ContentScreen";

// 운영자만 보는 화면. 관리자가 아니면 proxy가 404로 바꾼다 (src/proxy.ts)
export const metadata: Metadata = {
  title: "콘텐츠 둘러보기 | Retrievo",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminContentPage() {
  // 주소의 open과 as를 읽는다 (useSearchParams는 Suspense 안에 있어야 미리 그릴 수 있다)
  return (
    <Suspense>
      <ContentScreen />
    </Suspense>
  );
}
