import type { Metadata } from "next";
import Link from "next/link";
import { loginProviderNames } from "@/lib/loginProviders";

export const metadata: Metadata = {
  title: "계정 삭제 | Retrievo",
};

/**
 * 계정 삭제 안내. 앱을 지운 사람도 웹에서 삭제 방법을 찾을 수 있게 로그인 없이 연다 (Google Play의 계정 삭제 요건).
 * 삭제 자체는 로그인한 뒤 "나" 화면에서 한다 (DELETE /api/me)
 */
export default function AccountDeletionPage() {
  return (
    <main className="app-frame">
      <article className="px-6 pt-10 pb-10">
        <div className="text-[13px] font-semibold text-accent-ink">Retrievo</div>
        <h1 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.6px]">계정 삭제</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Retrievo 계정과 학습 기록은 앱이나 웹에서 바로 지울 수 있어요. 지우면 되돌릴 수 없어요.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold">지우는 방법</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] leading-relaxed text-ink">
          <li>앱이나 이 사이트에서 가입할 때 쓴 계정({loginProviderNames()})으로 로그인해요.</li>
          <li>아래 메뉴의 &quot;나&quot;로 가요.</li>
          <li>맨 아래 &quot;계정 삭제&quot;를 누르고 &quot;모두 지우기&quot;로 확인해요.</li>
        </ol>

        <h2 className="mt-8 text-[15px] font-semibold">지워지는 것</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink">
          로그인할 때 받은 닉네임과 로그인 연결, 푼 문제와 답, 복습 일정, 설명한 답과 채점 결과, 채점을 바로잡은 기록,
          모든 기기의 로그인 상태. 확인을 누르는 즉시 지우고 따로 보관하지 않아요.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-soft">
          같은 계정으로 다시 로그인하면 새 계정으로 처음부터 시작해요. 로그인에 쓴 {loginProviderNames()} 계정 자체는 그대로 남아요.
        </p>

        <Link
          href="/me#delete"
          className="btn-primary mt-8 flex h-14 w-full items-center justify-center rounded-full text-[17px] font-semibold text-white"
        >
          로그인하고 계정 지우기
        </Link>
      </article>
    </main>
  );
}
