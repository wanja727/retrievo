import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, LegalPage, OPERATOR, Section } from "@/features/legal/LegalPage";
import { loginProviderNames, loginProviders } from "@/lib/loginProviders";

export const metadata: Metadata = {
  title: "이용약관 | Retrievo",
  // 공개 페이지라 검색엔진에 내보낸다 (나머지 화면은 layout의 noindex)
  robots: { index: true, follow: true },
  alternates: { canonical: "/legal/terms" },
};

/**
 * 이용약관. 모든 기능이 무료라서 유료 요금제의 조항을 두지 않는다 (2026-12-15, docs/roadmap.md "요금제").
 * 결제 코드는 남아 있다 (plan/PlayPurchases.java). 유료 요금제를 열 때는 그 전에 "유료 요금제와 결제", "청약 철회와 환불" 조항을
 * 다시 넣고(이 파일의 2026-12-10 판에 있다) 제3조에 따라 미리 알린다.
 * 로그인 수단의 이름은 켜 둔 것을 따라 적힌다 (lib/loginProviders.ts). 수단을 바꾸면 시행일도 함께 고친다
 */
const LOGINS = loginProviderNames();

export default function TermsOfServicePage() {
  return (
    <LegalPage
      title="이용약관"
      effective="2026년 12월 15일"
      intro={
        <>
          Retrievo를 쓰기 전에 읽어 주세요. {LOGINS}로 로그인하면 이 약관과{" "}
          <Link href="/legal/privacy" className="underline">
            개인정보처리방침
          </Link>
          에 동의한 것으로 봐요.
        </>
      }
    >
      <Section title="제1조 목적">
        <p>
          이 약관은 {OPERATOR}(이하 &quot;운영자&quot;)가 제공하는 학습 서비스 Retrievo(이하 &quot;서비스&quot;)를
          이용하는 조건과 절차, 운영자와 이용자의 권리와 의무를 정해요.
        </p>
      </Section>

      <Section title="제2조 용어">
        <Bullets
          items={[
            "이용자: 이 약관에 따라 서비스를 쓰는 사람. 로그인한 회원과 로그인 없이 둘러보는 사람을 모두 말해요",
            `회원: ${LOGINS} 로그인으로 계정을 만든 이용자`,
            "콘텐츠: 서비스가 제공하는 레슨, 문제, 해설, 핵심 질문, 모범 답, 채점 포인트",
          ]}
        />
      </Section>

      <Section title="제3조 약관의 효력과 변경">
        <p>
          운영자는 관련 법령을 어기지 않는 범위에서 약관을 바꿀 수 있어요. 바꿀 때는 시행 7일 전부터, 회원에게 불리한
          변경은 30일 전부터 앱과 이 페이지에 알려요. 바뀐 약관에 동의하지 않으면 계정을 지우고 이용을 그만둘 수
          있어요.
        </p>
      </Section>

      <Section title="제4조 회원 가입">
        <Bullets
          items={[
            `${LOGINS} 로그인으로 가입하고, 처음 로그인하는 때에 이용 계약이 맺어져요${
              loginProviders.length > 1 ? ". 로그인한 곳마다 계정이 따로 만들어져요" : ""
            }`,
            "만 14세 이상만 가입할 수 있어요",
            "다른 사람의 계정으로 가입하면 안 돼요",
          ]}
        />
      </Section>

      <Section title="제5조 서비스 내용">
        <Bullets
          items={[
            "개발 면접 개념의 레슨과 문제 풀이",
            "배운 질문을 1일, 3일, 7일, 18일 뒤에 다시 묻는 간격 복습",
            "핵심 질문에 직접 설명한 답의 AI 채점과 스스로 체크",
            "학습 기록",
          ]}
        />
        <p>서비스의 모든 기능은 무료예요.</p>
      </Section>

      <Section title="제6조 AI 채점">
        <Bullets
          items={[
            "AI 채점은 학습을 돕는 참고 결과예요. 틀리게 판정할 수 있어요",
            "빠졌다고 판정된 포인트를 실제로 말했다면 '맞게 말했어요'로 바로잡을 수 있고, 그 기록은 채점 기준을 고치는 데 써요",
            "채점 결과는 면접 합격이나 실력을 보증하지 않아요",
            "채점에는 하루 횟수 한도가 있고, 채점할 수 없을 때는 스스로 체크로 넘어가요",
          ]}
        />
      </Section>

      <Section title="제7조 서비스의 변경과 중단">
        <p>
          운영자는 콘텐츠와 기능을 고치거나 바꿀 수 있어요. 설비 점검, 장애, 외부 서비스(로그인, 클라우드, AI 채점)의
          문제가 있으면 서비스를 잠시 멈출 수 있어요. 서비스를 끝내야 할 때는 30일 전부터 알리고, 회원이 자기 학습
          기록을 확인할 수 있게 할게요.
        </p>
      </Section>

      <Section title="제8조 이용자가 하지 말아야 할 일">
        <Bullets
          items={[
            "프로그램으로 대량의 요청을 보내 서비스에 부담을 주는 일",
            "채점 시스템을 속이거나 지시문을 넣어 판정을 조작하려는 일",
            "콘텐츠를 운영자의 허락 없이 복제해 판매하거나 다른 서비스에 쓰는 일",
            "다른 사람의 계정을 쓰거나 서비스의 보안을 해치는 일",
          ]}
        />
        <p>이런 일이 확인되면 운영자는 이용을 제한하거나 계정을 정지할 수 있어요.</p>
      </Section>

      <Section title="제9조 콘텐츠와 답의 권리">
        <Bullets
          items={[
            "콘텐츠의 권리는 운영자에게 있어요. 개인 학습을 위해 보고 풀 수 있어요",
            "이용자가 쓴 답의 권리는 이용자에게 있어요. 운영자는 채점, 기록 보관, 채점 기준 개선에 필요한 범위에서만 써요",
          ]}
        />
      </Section>

      <Section title="제10조 계정 삭제">
        <p>
          회원은 언제든 앱의 &quot;나&quot; 화면에서 계정을 지울 수 있어요. 지우면 학습 기록까지 모두 지워지고 되돌릴 수
          없어요 (<Link href="/account-deletion" className="underline">계정 삭제 안내</Link>).
        </p>
      </Section>

      <Section title="제11조 책임의 제한">
        <p>
          운영자는 천재지변, 외부 서비스의 장애, 이용자의 잘못으로 생긴 손해에 대해서는 책임지지 않아요. 다만 운영자의
          고의나 중대한 과실로 생긴 손해는 관련 법령에 따라 책임져요. 무료로 제공하는 기능의 이용으로 생긴 손해는 법령이
          허용하는 범위에서 책임을 지지 않아요.
        </p>
      </Section>

      <Section title="제12조 분쟁 해결">
        <p>
          서비스에 관한 분쟁은 대한민국 법을 따르고, 소송은 민사소송법에 따른 관할 법원에서 해요. 분쟁이 생기면 먼저
          아래 이메일로 알려 주세요.
        </p>
      </Section>
    </LegalPage>
  );
}
