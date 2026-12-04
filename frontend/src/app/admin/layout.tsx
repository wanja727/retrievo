import { AdminTabs } from "@/features/admin/AdminTabs";

/** 관리자 화면의 틀: 윗줄에서 지표와 테스트를 오간다. 관리자가 아니면 proxy가 여기까지 오기 전에 404로 바꾼다 (src/proxy.ts) */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <AdminTabs />
      {children}
    </>
  );
}
