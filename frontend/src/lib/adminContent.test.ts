import { describe, expect, it } from "vitest";
import { contentHref, feedbackHref, findContent, matchesContent } from "./adminContent";
import type { AdminLesson } from "./api/types";

const lesson: AdminLesson = {
  id: 1,
  key: "dev/n-plus-1",
  slug: "n-plus-1",
  unit: "JPA",
  title: "N+1 문제",
  hasBody: true,
  concepts: ["N+1"],
  coreQuestions: [
    { id: 10, key: "dev/n-plus-1/q1", anchor: "q1", text: "N+1은 왜 생기나요?", answer: "답", points: ["포인트"], blanks: null, active: true },
  ],
  problems: [
    {
      questionVersionId: 100,
      conceptId: 1,
      type: "MULTIPLE_CHOICE",
      body: "SELECT는 몇 번 나갈까요?",
      code: null,
      choices: ["1번", "11번"],
      key: "dev/n-plus-1/lazy-count",
      coreQuestionKey: "dev/n-plus-1/q1",
      purpose: "JUDGMENT",
      status: "REVIEWED",
      lessonDay: true,
      concept: "N+1",
      difficulty: 1,
      versionNo: 1,
      answer: "2",
      explanation: "해설",
      sourceUrl: null,
      checklist: null,
    },
  ],
};

describe("findContent", () => {
  it("핵심 질문의 키로 질문을 찾는다", () => {
    const found = findContent([lesson], "dev/n-plus-1/q1");
    expect(found?.core?.id).toBe(10);
    expect(found?.problem).toBeNull();
  });

  it("문제의 키로 문제와 그 문제가 나온 질문을 찾는다", () => {
    const found = findContent([lesson], "dev/n-plus-1/lazy-count");
    expect(found?.problem?.questionVersionId).toBe(100);
    expect(found?.core?.id).toBe(10);
  });

  it("없는 키면 null이다", () => {
    expect(findContent([lesson], "dev/n-plus-1/gone")).toBeNull();
  });
});

describe("contentHref", () => {
  it("키와 여는 방식을 주소에 담는다", () => {
    expect(contentHref("dev/n-plus-1/q1", "blank")).toBe("/admin/content?open=dev%2Fn-plus-1%2Fq1&as=blank");
    expect(contentHref("dev/n-plus-1/q1")).toBe("/admin/content?open=dev%2Fn-plus-1%2Fq1");
    expect(contentHref("")).toBe("/admin/content");
  });
});

describe("matchesContent", () => {
  it("레슨, 질문, 문제의 글과 키에서 찾는다", () => {
    expect(matchesContent(lesson, "")).toBe(true);
    expect(matchesContent(lesson, "n+1")).toBe(true);
    expect(matchesContent(lesson, "LAZY-count")).toBe(true);
    expect(matchesContent(lesson, "select는")).toBe(true);
    expect(matchesContent(lesson, "트랜잭션")).toBe(false);
  });
});

describe("feedbackHref", () => {
  const row = { surface: "PROBLEM" as const, lessonKey: "dev/n-plus-1", section: "q1", questionKey: null, coreQuestionKey: null };

  it("문제에 남긴 의견은 그 문제를 풀어 보는 화면으로 간다", () => {
    expect(feedbackHref({ ...row, questionKey: "dev/n-plus-1/lazy-count", coreQuestionKey: "dev/n-plus-1/q1" })).toBe(
      contentHref("dev/n-plus-1/lazy-count", "problem"),
    );
  });

  it("핵심 질문에 남긴 의견은 남긴 화면과 같은 방식으로 연다", () => {
    const core = { ...row, coreQuestionKey: "dev/n-plus-1/q1" };
    expect(feedbackHref({ ...core, surface: "BLANKS" })).toBe(contentHref("dev/n-plus-1/q1", "blank"));
    expect(feedbackHref({ ...core, surface: "EXPLAIN" })).toBe(contentHref("dev/n-plus-1/q1", "explain"));
    expect(feedbackHref({ ...core, surface: "CARD" })).toBe(contentHref("dev/n-plus-1/q1", "card"));
  });

  it("레슨 본문에 남긴 의견은 레슨의 그 구역으로 간다", () => {
    expect(feedbackHref({ ...row, surface: "LESSON" })).toBe("/lessons/n-plus-1#q1");
    expect(feedbackHref({ ...row, surface: "LESSON", section: null })).toBe("/lessons/n-plus-1");
    expect(feedbackHref({ ...row, surface: "LESSON", lessonKey: "gone" })).toBeNull();
  });
});
