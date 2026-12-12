import { readFileSync } from "node:fs";
import path from "node:path";
import type { LessonMeta, LessonPageData, TermsData } from "./lessonData";

/*
 * 서버에서만 쓴다. scripts/lessons.mjs가 빌드 전에 적어 둔 .lessons/를 읽는다.
 * 페이지는 빌드 때 만들어지지만, 메타데이터를 head에 받아야 하는 봇(카카오톡 미리보기 같은 것)에는 요청 때 다시 그린다.
 * 그래서 이 파일들은 서버 함수에도 함께 실린다 (next.config의 outputFileTracingIncludes)
 */
const root = path.join(process.cwd(), ".lessons");

let index: LessonMeta[] | null = null;

export function lessonIndex(): LessonMeta[] {
  index ??= JSON.parse(readFileSync(path.join(root, "index.json"), "utf8")) as LessonMeta[];
  return index;
}

export function lessonMeta(slug: string): LessonMeta | null {
  return lessonIndex().find((l) => l.slug === slug) ?? null;
}

export function lessonPage(slug: string): LessonPageData | null {
  if (!lessonMeta(slug)) return null;
  return JSON.parse(readFileSync(path.join(root, "pages", `${slug}.json`), "utf8")) as LessonPageData;
}

/** 레슨 key(slug)마다 읽는 시간(분). 학습량 막대에서 레슨의 크기를 정할 때 쓴다 (lib/activity.ts) */
export function lessonReadMinutes(): Record<string, number> {
  return Object.fromEntries(lessonIndex().map((l) => [l.slug, l.minutes]));
}

/** 찾아보기 카드 */
export function lessonTerms(): TermsData {
  return JSON.parse(readFileSync(path.join(root, "terms.json"), "utf8")) as TermsData;
}
