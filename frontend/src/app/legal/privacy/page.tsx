import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, CONTACT_EMAIL, FactCard, LegalPage, OPERATOR, Section } from "@/features/legal/LegalPage";

export const metadata: Metadata = {
  title: "개인정보처리방침 | Retrievo",
  // 공개 페이지라 검색엔진에 내보낸다 (나머지 화면은 layout의 noindex)
  robots: { index: true, follow: true },
  alternates: { canonical: "/legal/privacy" },
};

/**
 * 개인정보처리방침 (개인정보 보호법 제30조). 코드가 실제로 수집 · 저장 · 전송하는 것만 적는다.
 * 수집 항목이나 위탁처가 바뀌면(결제, 푸시 알림, 분석 도구 등) 이 문서와 시행일을 함께 고친다
 */
export default function PrivacyPage() {
  return (
    <LegalPage
      title="개인정보처리방침"
      effective="2026년 12월 2일"
      intro={
        <>
          {OPERATOR}(이하 &quot;운영자&quot;)는 Retrievo를 운영하면서 필요한 최소한의 개인정보만 처리해요. 이 방침은
          무엇을 왜 받고, 어디에 맡기며, 언제 지우는지 알려 드려요.
        </>
      }
    >
      <Section title="1. 처리 목적">
        <Bullets
          items={[
            "회원 식별과 로그인 유지",
            "레슨 문제 풀이 기록과 간격 복습 일정 관리",
            "핵심 질문에 직접 설명한 답의 채점과 결과 보관",
            "채점 판정을 바로잡은 기록으로 채점 기준 문장을 고치는 등 서비스 품질 개선",
            "유료 요금제의 결제 확인, 구독 갱신 · 해지 · 환불 반영",
            "부정 이용 방지와 장애 대응",
          ]}
        />
      </Section>

      <Section title="2. 처리하는 개인정보 항목">
        <p>
          <b className="font-semibold">카카오 로그인 때 받는 정보 (필수)</b>
        </p>
        <Bullets items={["카카오 회원번호", "닉네임 (동의하지 않으면 '학습자'로 만들어요)"]} />
        <p>비밀번호, 이메일, 전화번호, 프로필 사진은 받지 않아요.</p>
        <p>
          <b className="font-semibold">서비스를 쓰면서 생기는 정보</b>
        </p>
        <Bullets
          items={[
            "푼 문제와 고른 답, 맞고 틀림, 푼 날짜",
            "핵심 질문별 복습 단계와 다음 복습 날짜",
            "핵심 질문에 직접 설명한 답의 글, 포인트별 채점 결과, 바로잡은 기록",
          ]}
        />
        <p>
          <b className="font-semibold">유료 요금제를 결제할 때</b>
        </p>
        <Bullets
          items={[
            "Google Play의 구매 토큰, 주문번호, 상품, 이용 기간",
            "카드 번호 등 결제 수단 정보는 Google이 처리하고 운영자는 받지 않아요",
          ]}
        />
        <p>
          <b className="font-semibold">자동으로 생기는 정보</b>
        </p>
        <Bullets
          items={[
            "로그인 상태를 유지하는 쿠키(SESSION)와 요청 위조를 막는 쿠키(XSRF-TOKEN)",
            "접속 IP 주소, 브라우저 정보, 요청 시각 등 서버 접속 기록",
          ]}
        />
        <p className="text-[13.5px] text-muted">
          로그인 없이 둘러보기에서 푼 답은 채점만 하고 저장하지 않아요.
        </p>
      </Section>

      <Section title="3. 보유 기간과 파기">
        <Bullets
          items={[
            "회원 정보와 학습 기록: 탈퇴(계정 삭제)할 때까지. 삭제를 확인하는 즉시 지워요",
            "결제 기록(구매 토큰, 주문번호, 상품, 이용 기간): 전자상거래법에 따라 5년. 계정을 지우면 회원과의 연결을 끊고 결제 기록만 따로 보관해요",
            "로그인 세션: 마지막으로 쓴 뒤 30일이 지나거나 로그아웃 · 계정 삭제 때 지워요",
            "서버 접속 기록: 장애 대응을 위해 최대 30일 보관한 뒤 지워요",
          ]}
        />
        <p>전자적 파일은 복구할 수 없는 방법으로 지워요.</p>
      </Section>

      <Section title="4. 제3자 제공">
        <p>개인정보를 다른 사람이나 회사에 제공하지 않아요. 법령에 따른 요청이 있을 때만 예외로 해요.</p>
      </Section>

      <Section title="5. 처리 위탁과 국외 이전">
        <p>서비스 운영을 위해 아래 업체에 처리를 맡겨요. 맡긴 업무 밖으로 쓰지 못하게 각 업체의 약관과 데이터 처리 조건을 따르고 있어요.</p>
        <div className="space-y-2">
          <FactCard
            title="Anthropic, PBC"
            rows={[
              ["맡기는 일", "직접 설명한 답의 AI 채점"],
              ["이전되는 정보", "질문, 채점 포인트, 이용자가 쓴 답의 글 (닉네임 등 회원을 알아볼 정보는 보내지 않아요)"],
              ["이전 국가", "미국"],
              ["이전 시기 · 방법", "채점을 요청할 때마다 암호화된 네트워크로 전송"],
              ["보유 기간", "Anthropic의 데이터 보관 정책에 따른 기간. Anthropic은 API로 받은 정보를 모델 학습에 쓰지 않아요"],
              ["거부 방법", "답할 때 '스스로 체크'를 고르면 AI 채점을 하지 않고 답도 보내지 않아요"],
            ]}
          />
          <FactCard
            title="Google LLC (Google Cloud)"
            rows={[
              ["맡기는 일", "서버 운영, 접속 기록 보관"],
              ["저장 위치", "대한민국 (서울 리전)"],
            ]}
          />
          <FactCard
            title="Supabase, Inc."
            rows={[
              ["맡기는 일", "데이터베이스 운영 (회원 정보와 학습 기록 저장)"],
              ["저장 위치", "대한민국 (서울 리전)"],
            ]}
          />
          <FactCard
            title="Google LLC (Google Play)"
            rows={[
              ["맡기는 일", "유료 요금제의 결제 처리, 결제 확인과 구독 상태 알림"],
              ["이전되는 정보", "구매 토큰, 상품, 결제 상태 (Google Play가 결제를 처리하며 생긴 정보)"],
              ["이전 국가", "미국 등 Google이 운영하는 지역"],
              ["보유 기간", "Google의 정책에 따른 기간"],
            ]}
          />
          <FactCard
            title="Vercel Inc."
            rows={[
              ["맡기는 일", "웹 화면 전송, 접속 기록 보관"],
              ["이전되는 정보", "접속 IP 주소, 브라우저 정보, 요청 주소와 시각"],
              ["이전 국가", "미국 등 Vercel이 운영하는 지역"],
              ["이전 시기 · 방법", "화면을 열 때마다 암호화된 네트워크로 전송"],
              ["보유 기간", "Vercel의 로그 보관 정책에 따른 기간"],
            ]}
          />
        </div>
      </Section>

      <Section title="6. 외부 서비스가 직접 받는 정보">
        <Bullets
          items={[
            "카카오: 로그인할 때 카카오의 화면과 정책에 따라 처리해요.",
            "레슨 본문: 앱 안에 보이는 레슨 본문은 GitHub Pages에서 불러와요. 이때 브라우저가 GitHub에 접속 IP 등을 보내요.",
            "음성 입력: 말로 답할 때는 사용하는 브라우저의 음성 인식 기능(예: Chrome은 Google)이 음성을 처리해요. Retrievo 서버는 음성을 받지 않고 글로 바뀐 답만 받아요.",
          ]}
        />
      </Section>

      <Section title="7. 이용자의 권리">
        <p>
          언제든 자기 개인정보의 열람, 정정, 삭제, 처리 정지를 요구할 수 있어요. 계정과 학습 기록은 앱의 &quot;나&quot;
          화면에서 바로 지울 수 있어요 (<Link href="/account-deletion" className="underline">계정 삭제 안내</Link>).
          그 밖의 요청은 아래 이메일로 보내 주시면 10일 안에 처리하고 결과를 알려 드려요.
        </p>
      </Section>

      <Section title="8. 만 14세 미만">
        <p>Retrievo는 만 14세 이상을 대상으로 해요. 만 14세 미만인 것을 알게 되면 그 계정의 정보를 지워요.</p>
      </Section>

      <Section title="9. 쿠키">
        <p>
          로그인 유지(SESSION)와 요청 위조 방지(XSRF-TOKEN)에 꼭 필요한 쿠키만 써요. 광고나 방문 분석 쿠키는 쓰지
          않아요. 브라우저 설정에서 쿠키를 막을 수 있지만, 그러면 로그인할 수 없어요.
        </p>
      </Section>

      <Section title="10. 안전성 확보 조치">
        <Bullets
          items={[
            "모든 통신을 HTTPS로 암호화해요",
            "비밀번호를 받지 않고 카카오 로그인만 써요",
            "서버 열쇠와 비밀값은 별도의 비밀 저장소에 두고, 데이터베이스 접근 권한을 운영자로 한정해요",
            "AI 채점에는 회원을 알아볼 정보를 보내지 않고, 답 안의 지시문을 따르지 않게 해요",
          ]}
        />
      </Section>

      <Section title="11. 개인정보 보호책임자">
        <p>
          {OPERATOR} · 이메일 <span className="select-all">{CONTACT_EMAIL}</span>
        </p>
        <p>개인정보에 관한 문의, 불만, 피해 구제 요청은 이 이메일로 보내 주세요.</p>
      </Section>

      <Section title="12. 권익 침해 구제">
        <p>개인정보 침해에 대한 상담이나 분쟁 해결은 아래 기관에 문의할 수 있어요.</p>
        <Bullets
          items={[
            "개인정보분쟁조정위원회: 1833-6972 (kopico.go.kr)",
            "개인정보침해신고센터: 118 (privacy.kisa.or.kr)",
            "대검찰청: 1301 (spo.go.kr)",
            "경찰청: 182 (ecrm.police.go.kr)",
          ]}
        />
      </Section>

      <Section title="13. 방침의 변경">
        <p>
          이 방침을 바꾸면 시행 7일 전부터 앱과 이 페이지에 알려요. 수집 항목이 늘거나 위탁처가 바뀌는 등 이용자에게
          중요한 변경은 30일 전부터 알려요.
        </p>
      </Section>
    </LegalPage>
  );
}
