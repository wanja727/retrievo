import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LessonBody } from "@/features/lesson-body/LessonBody";
import { LegacyLessonRedirect } from "@/features/lessons/LegacyLessonRedirect";
import { LessonCheck, LessonScreen } from "@/features/lessons/LessonSession";
import { lessonIndex, lessonMeta, lessonPage } from "@/lib/lessonContent";
import { sectionMarks } from "@/lib/lessonData";
import { lessonPath } from "@/lib/lessonText";

/*
 * 레슨 하나. 본문은 빌드 때 정적 HTML로 만든다(레슨 자료는 dev-lessons, scripts/lessons.mjs).
 * 로그인하지 않아도 읽을 수 있고 검색엔진에 내보낸다. 문제 풀기는 LessonScreen이 브라우저에서 맡는다.
 */

export function generateStaticParams() {
  return lessonIndex().map((l) => ({ slug: l.slug }));
}

/** 예전 주소(/lessons/12)는 숫자 id였다. 그런 주소로 오면 레슨을 찾아 새 주소로 옮긴다 */
const LEGACY_ID = /^\d+$/;

export async function generateMetadata({ params }: PageProps<"/lessons/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const meta = lessonMeta(slug);
  const page = meta ? lessonPage(slug) : null;
  if (!meta || !page) return { title: "레슨 | Retrievo", robots: { index: false } };
  // 검색에서 찾는 말: "N+1 문제 면접 질문". 제목 앞쪽에 레슨 제목과 그 말을 둔다
  const title = `${meta.title} 면접 질문 정리`;
  const description = `면접 질문 "${page.interview.question}" ${meta.summary}`;
  return {
    title: `${title} | Retrievo`,
    description,
    alternates: { canonical: lessonPath(slug) },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      title,
      description,
      url: lessonPath(slug),
      siteName: "Retrievo",
      locale: "ko_KR",
      modifiedTime: meta.updated,
    },
  };
}

/**
 * params를 기다리는 부분은 Suspense 안에 둔다 (cacheComponents). 빌드 때 만든 레슨은 slug를 미리 알아서
 * 정적 HTML에 본문이 그대로 들어간다. 대체 화면은 예전 주소처럼 미리 만들지 않은 주소에만 잠깐 보인다
 */
export default function LessonPage({ params }: PageProps<"/lessons/[slug]">) {
  return (
    <Suspense fallback={<main className="app-frame" aria-busy="true" />}>
      <Lesson params={params} />
    </Suspense>
  );
}

async function Lesson({ params }: { params: PageProps<"/lessons/[slug]">["params"] }) {
  const { slug } = await params;
  if (LEGACY_ID.test(slug)) return <LegacyLessonRedirect lessonId={Number(slug)} />;
  const page = lessonPage(slug);
  if (!page) notFound();
  return (
    <LessonScreen slug={slug} marks={sectionMarks(page)}>
      <LessonBody slug={slug} page={page} after={<LessonCheck />} />
    </LessonScreen>
  );
}
