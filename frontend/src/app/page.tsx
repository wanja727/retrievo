import type { Metadata } from "next";
import { faqs, type LandingFacts } from "@/features/landing/content";
import { HomeSwitch } from "@/features/landing/HomeSwitch";
import { Landing, type LandingUnit } from "@/features/landing/Landing";
import type { TryQuestion } from "@/features/landing/TryCard";
import { lessonIndex, lessonPage, lessonTerms } from "@/lib/lessonContent";
import { inline, lessonPath } from "@/lib/lessonText";
import { loginProviderNames } from "@/lib/loginProviders";
import { SITE_URL } from "@/lib/site";

/*
 * 첫 화면. 로그인하지 않은 사람에게는 서비스 소개를, 로그인한 사람에게는 오늘 화면을 보인다 (features/landing/HomeSwitch.tsx).
 * HTML에는 늘 소개 화면이 들어 있고 검색엔진에 내보낸다 (2026-12-14, docs/roadmap.md "검색 노출").
 * 소개 화면의 숫자, 레슨 목록, 첫머리의 문제는 빌드 때 레슨 자료(.lessons)에서 꺼낸다.
 */

/** 첫머리에서 바로 풀어 보는 문제를 가져올 레슨. /try(next.config.ts)가 보내는 레슨과 같다 */
const TRY_LESSON = "jpa-n-plus-1";
/** 그 문제의 상황 설명. 레슨의 예측 문제에 딸린 글은 "답은 다음 장에 나와요"처럼 레슨 안에서만 맞는 말이 섞여 있어 따로 적는다 */
const TRY_CONTEXT = "팀이 10개 있고 팀마다 멤버가 여러 명 있어요. 팀 목록을 가져온 뒤 팀마다 멤버 수를 출력해요.";

function landingData() {
  const index = lessonIndex();
  const units: LandingUnit[] = [];
  for (const l of index) {
    const question = lessonPage(l.slug)?.interview.question ?? "";
    const lesson = { slug: l.slug, title: l.title, question };
    const unit = units.find((u) => u.unit === l.unit);
    if (unit) unit.lessons.push(lesson);
    else units.push({ unit: l.unit, lessons: [lesson] });
  }
  const minutes = index.map((l) => l.minutes);
  const facts: LandingFacts = {
    lessonCount: index.length,
    units: units.map((u) => u.unit),
    minutes: { min: Math.min(...minutes), max: Math.max(...minutes) },
    loginNames: loginProviderNames(),
  };
  return { facts, units, termCount: lessonTerms().cards.length };
}

function tryQuestion(): TryQuestion | null {
  const page = lessonPage(TRY_LESSON);
  const predict = page?.predict;
  const code = predict?.code ? page?.codes[predict.code] : undefined;
  if (!page || !predict || !code || !predict.explain) return null;
  return {
    lesson: { title: page.title, href: lessonPath(TRY_LESSON) },
    title: predict.title,
    context: TRY_CONTEXT,
    code,
    options: predict.options,
    answer: predict.answer,
    explainHtml: inline(predict.explain, page.links),
  };
}

const TITLE = "Retrievo(리트리보) | 꺼낼수록 쌓이는 자바 스프링 백엔드 면접 대비";

export function generateMetadata(): Metadata {
  const { facts } = landingData();
  const description = `답을 먼저 떠올리고 1일, 3일, 7일, 18일 뒤에 다시 꺼내 보는 개발자 면접 학습 앱. 자바, 스프링, JPA, DB, 네트워크, 운영체제 면접 질문 레슨 ${facts.lessonCount}개를 무료로 읽고 문제로 확인해요.`;
  return {
    title: TITLE,
    description,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      title: TITLE,
      description,
      url: "/",
      siteName: "Retrievo",
      locale: "ko_KR",
    },
  };
}

/** 검색엔진에 알리는 구조화 데이터: 사이트, 앱, 자주 묻는 질문. 글자 "<"는 스크립트를 닫지 못하게 바꿔 둔다 */
function jsonLd(facts: LandingFacts, questions: { q: string; a: string }[]): string {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: "Retrievo",
        alternateName: ["리트리보", "레트리보"],
        inLanguage: "ko",
        description: "꺼낼수록 지식이 쌓이는 인출 효과 기반 학습 서비스",
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: "Retrievo",
        url: SITE_URL,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        inLanguage: "ko",
        description: `인출 연습과 간격 반복으로 자바와 스프링 백엔드 면접 개념을 오래 기억하게 돕는 학습 앱. 레슨 ${facts.lessonCount}개.`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: questions.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default function HomePage() {
  const { facts, units, termCount } = landingData();
  const questions = faqs(facts);
  return (
    <HomeSwitch>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(facts, questions) }} />
      <Landing facts={facts} units={units} termCount={termCount} faqs={questions} tryQuestion={tryQuestion()} />
    </HomeSwitch>
  );
}
