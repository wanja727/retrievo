import { BottomNav } from "@/components/ui/BottomNav";
import { AdminTabs } from "@/features/admin/AdminTabs";

/**
 * 관리자 화면의 틀. 넓은 화면에서는 앱의 다른 화면처럼 왼쪽에 주요 메뉴를 두고, 본문 자리에 관리자 화면을 그린다 (2026-12-18).
 * 전에는 앱의 메뉴와 떨어진 화면이라 앱과 오갈 때마다 "앱으로 돌아가기"를 거쳐야 했다.
 * 본문 위의 줄(AdminTabs)에서 지표, 의견, 콘텐츠, 테스트를 오간다. 좁은 화면에는 왼쪽 메뉴가 없다 (관리자 화면은 데스크톱에서 본다).
 * 관리자가 아니면 proxy가 여기까지 오기 전에 404로 바꾼다 (src/proxy.ts)
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="lg:pl-[232px]">
      <BottomNav active="관리자" wideOnly />
      <AdminTabs />
      {children}
    </div>
  );
}
