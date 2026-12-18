import type { AdminCoreQuestion, AdminLesson, AdminProblem, FeedbackRow } from "./api/types";

/*
 * 관리자의 콘텐츠 둘러보기(/admin/content)가 쓰는 것: 키로 콘텐츠 찾기, 주소 만들기, 찾는 말로 거르기.
 * 주소의 open은 문제 키(주제/레슨/문제)나 핵심 질문 키(주제/레슨/q1), as는 여는 방식이다.
 */

/** problem: 문제 풀이. blank: 빈칸 채우기. explain: 말로 답하기. card: 카드 */
export type PreviewKind = "problem" | "blank" | "explain" | "card";

export interface ContentFound {
  lesson: AdminLesson;
  /** 핵심 질문의 키였으면 그 질문, 문제의 키였으면 그 문제가 나온 질문(없으면 null) */
  core: AdminCoreQuestion | null;
  problem: AdminProblem | null;
}

export function findContent(lessons: readonly AdminLesson[], key: string): ContentFound | null {
  for (const lesson of lessons) {
    const core = lesson.coreQuestions.find((c) => c.key === key);
    if (core) return { lesson, core, problem: null };
    const problem = lesson.problems.find((p) => p.key === key);
    if (problem) {
      return { lesson, core: lesson.coreQuestions.find((c) => c.key === problem.coreQuestionKey) ?? null, problem };
    }
  }
  return null;
}

/** as가 없으면 목록에서 그 자리를 펼쳐 보인다 */
export function contentHref(key: string, as?: PreviewKind): string {
  const params = new URLSearchParams();
  if (key) params.set("open", key);
  if (as) params.set("as", as);
  const query = params.toString();
  return query ? `/admin/content?${query}` : "/admin/content";
}

/** 레슨에 찾는 말이 들어 있는가: 레슨의 제목과 키, 질문과 문제의 글과 키. 대소문자를 가리지 않는다 */
export function matchesContent(lesson: AdminLesson, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const texts = [
    lesson.title,
    lesson.key,
    ...lesson.coreQuestions.flatMap((c) => [c.key, c.text]),
    ...lesson.problems.flatMap((p) => [p.key, p.body]),
  ];
  return texts.some((t) => t.toLowerCase().includes(q));
}

/**
 * 의견이 가리키는 콘텐츠를 여는 주소. 학습자가 의견을 남긴 화면과 같은 방식으로 연다.
 * 레슨 본문에 남긴 의견은 레슨 화면의 그 구역으로 간다. 레슨 키만 있고 주제가 없으면(앱에 없는 레슨) null이다. 레슨과 상관없는 의견도 null이다
 */
export function feedbackHref(row: Pick<FeedbackRow, "surface" | "lessonKey" | "section" | "questionKey" | "coreQuestionKey">): string | null {
  if (row.questionKey) return contentHref(row.questionKey, "problem");
  if (row.coreQuestionKey) {
    return contentHref(row.coreQuestionKey, row.surface === "BLANKS" ? "blank" : row.surface === "EXPLAIN" ? "explain" : row.surface === "CARD" ? "card" : undefined);
  }
  if (!row.lessonKey) return null;
  const slash = row.lessonKey.indexOf("/");
  if (slash < 0) return null;
  return `/lessons/${row.lessonKey.slice(slash + 1)}${row.section ? `#${row.section}` : ""}`;
}
