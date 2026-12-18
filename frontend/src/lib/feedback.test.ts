import { describe, expect, it } from "vitest";
import type { FeedbackRow } from "./api/types";
import { APP_CATEGORIES, categoriesFor, fixPlace, groupFeedback, groupTitle, MAX_QUOTE_LENGTH, quoteOf, workRequest } from "./feedback";

const row = (over: Partial<FeedbackRow>): FeedbackRow => ({
  id: 1,
  createdAt: "2026-12-02T00:40:00Z",
  surface: "LESSON",
  category: "OTHER",
  lessonKey: "dev/n-plus-1",
  lessonTitle: "N+1 문제",
  section: null,
  questionKey: null,
  coreQuestionKey: null,
  targetText: "N+1 문제",
  message: "의견",
  context: {},
  status: "OPEN",
  resolvedAt: null,
  reply: null,
  ...over,
});

const problem = (id: number, message: string) =>
  row({
    id,
    surface: "PROBLEM",
    category: "WRONG",
    section: "q1",
    questionKey: "dev/n-plus-1/lazy-loop-count",
    coreQuestionKey: "dev/n-plus-1/q1",
    targetText: "SELECT는 모두 몇 번일까?",
    message,
  });

describe("categoriesFor", () => {
  it("채점이 이상하다는 갈래는 적은 답을 채점하는 자리에만 있다", () => {
    expect(categoriesFor("BLANKS")).toContain("GRADING");
    expect(categoriesFor("EXPLAIN")).toContain("GRADING");
    for (const surface of ["LESSON", "LESSON_QUIZ", "PROBLEM", "CARD"] as const) {
      expect(categoriesFor(surface)).not.toContain("GRADING");
    }
  });
});

describe("레슨과 상관없는 의견", () => {
  const app = (id: number, category: FeedbackRow["category"], message = "의견") =>
    row({ id, surface: "APP", category, lessonKey: null, lessonTitle: null, targetText: null, message });

  it("그 화면의 갈래만 고르게 하고, 레슨과 문제에서는 고를 수 없다", () => {
    expect(categoriesFor("APP")).toEqual(APP_CATEGORIES);
    for (const c of APP_CATEGORIES) expect(categoriesFor("LESSON")).not.toContain(c);
  });

  it("갈래마다 묶고, 요청은 바로 만들지 않게 적는다", () => {
    const rows = [app(3, "LESSON_REQUEST", "Kafka 레슨"), app(2, "SERVICE"), app(1, "LESSON_REQUEST")];
    const groups = groupFeedback(rows);
    expect(groups.map((g) => [g.kind, g.key, g.rows.map((r) => r.id)])).toEqual([
      ["app", "LESSON_REQUEST", [3, 1]],
      ["app", "SERVICE", [2]],
    ]);
    expect(groupTitle(groups[0])).toBe("레슨 추가 요청");
    const text = workRequest(rows);
    expect(text).toContain("## 1. 레슨 추가 요청 (의견 2건)");
    expect(text).toContain("레슨을 바로 만들지 않아요");
    expect(text).toContain("> Kafka 레슨");
    expect(text).not.toContain("그때의 글");
    expect(text).not.toContain("null");
  });
});

describe("groupFeedback", () => {
  it("같은 곳을 가리키는 의견을 한 묶음으로, 처음 나온 순서대로 둔다", () => {
    const groups = groupFeedback([
      problem(4, "가"),
      row({ id: 3, section: "q2" }),
      problem(2, "나"),
      row({ id: 1, surface: "EXPLAIN", coreQuestionKey: "dev/n-plus-1/q1", section: "q1" }),
    ]);
    expect(groups.map((g) => [g.kind, g.key, g.rows.map((r) => r.id)])).toEqual([
      ["question", "dev/n-plus-1/lazy-loop-count", [4, 2]],
      ["lesson", "dev/n-plus-1#q2", [3]],
      ["coreQuestion", "dev/n-plus-1/q1", [1]],
    ]);
  });

  it("문제에 남긴 의견은 그 문제의 핵심 질문에 남긴 의견과 따로 묶는다", () => {
    const groups = groupFeedback([problem(2, "가"), row({ id: 1, coreQuestionKey: "dev/n-plus-1/q1" })]);
    expect(groups).toHaveLength(2);
  });
});

describe("groupTitle, fixPlace", () => {
  it("문제는 레슨과 문제 키로 가리킨다", () => {
    const [group] = groupFeedback([problem(1, "가")]);
    expect(groupTitle(group)).toBe("N+1 문제의 문제 lazy-loop-count");
    expect(fixPlace(group)).toContain("레슨 `n-plus-1`의 문제 파일, questions의 key가 `lazy-loop-count`인 문제");
  });

  it("핵심 질문은 고칠 수 있는 항목을 함께 적는다", () => {
    const [group] = groupFeedback([row({ surface: "BLANKS", coreQuestionKey: "dev/n-plus-1/q2", section: "q2" })]);
    expect(groupTitle(group)).toBe("N+1 문제의 핵심 질문 q2");
    expect(fixPlace(group)).toContain("coreQuestions의 key가 `q2`인 질문의 text, answer, points, blanks");
  });

  it("레슨 본문은 구역으로 가리키고, 앱에 없는 레슨은 키를 이름으로 쓴다", () => {
    const [known] = groupFeedback([row({ section: "predict" })]);
    expect(groupTitle(known)).toBe("N+1 문제 본문의 predict 구역");
    expect(fixPlace(known)).toBe("콘텐츠 저장소 dev-lessons에서 레슨 `n-plus-1` 본문의 `predict` 구역");
    const [unknown] = groupFeedback([row({ lessonKey: "new-lesson", lessonTitle: null })]);
    expect(groupTitle(unknown)).toBe("new-lesson 본문");
    expect(fixPlace(unknown)).toBe("콘텐츠 저장소 dev-lessons에서 레슨 `new-lesson`의 본문");
  });
});

describe("workRequest", () => {
  it("고칠 곳마다 묶고, 의견 번호와 그때의 상황을 적는다", () => {
    const text = workRequest([
      { ...problem(4, "배치 사이즈를 켜면 달라요.\n기본 설정이라고 적어 주세요."), context: { "고른 답": "2번", 정답: "11번" } },
      problem(3, "해설이 짧아요"),
      row({ id: 2, surface: "BLANKS", category: "GRADING", coreQuestionKey: "dev/jpa-basics/q2", lessonKey: "dev/jpa-basics", lessonTitle: "영속성 컨텍스트", section: "q2", targetText: "변경 감지는 어떻게 동작하나요?", message: "같은 뜻인데 틀렸대요", context: { "적은 답": "1번 줄: 처음 상태\n2번 줄: 플러시" } }),
    ]);
    expect(text).toContain("의견 3건이에요. 고칠 곳 2곳으로 묶었어요.");
    expect(text).toContain("## 1. N+1 문제의 문제 lazy-loop-count (의견 2건)");
    expect(text).toContain("- 그때의 글: SELECT는 모두 몇 번일까?");
    expect(text).toContain("- 근거가 되는 레슨 본문의 구역: `q1`");
    // 한국 시간의 날짜다: 12-02 00:40 UTC는 12-02 09:40 KST
    expect(text).toContain("### 의견 #4 (내용이 틀렸어요, 2026-12-02, 개념 확인 문제)");
    expect(text).toContain("> 배치 사이즈를 켜면 달라요.\n> 기본 설정이라고 적어 주세요.");
    expect(text).toContain("- 고른 답: 2번\n- 정답: 11번");
    expect(text).toContain("## 2. 영속성 컨텍스트의 핵심 질문 q2 (의견 1건)");
    expect(text).toContain("- 적은 답:\n  1번 줄: 처음 상태\n  2번 줄: 플러시");
    expect(text).toContain("참고: 빈칸이 받아 줄 답은 blanks의 {답|다른 답}에 더한다");
  });

  it("레슨 본문의 묶음에는 그때의 글을 적지 않는다", () => {
    const text = workRequest([row({ section: "q2", message: "표가 있으면 좋겠어요" })]);
    expect(text).not.toContain("그때의 글");
    expect(text).not.toContain("그때의 상황");
    expect(text.endsWith("> 표가 있으면 좋겠어요\n")).toBe(true);
  });

  it("날짜는 한국 시간으로 넘어간 날을 적는다", () => {
    expect(workRequest([row({ createdAt: "2026-12-01T16:00:00Z" })])).toContain("2026-12-02");
  });
});

describe("quoteOf", () => {
  it("줄바꿈과 겹친 빈칸을 한 칸으로 줄인다", () => {
    expect(quoteOf("  지연 로딩은\n\n  연관을   처음 쓸 때 ")).toBe("지연 로딩은 연관을 처음 쓸 때");
  });

  it("고른 것이 없거나 한 글자면 인용하지 않는다", () => {
    expect(quoteOf("")).toBeNull();
    expect(quoteOf(" \n ")).toBeNull();
    expect(quoteOf("가")).toBeNull();
  });

  it("길면 앞부분만 남기고 줄임표를 붙인다", () => {
    const quote = quoteOf("가".repeat(MAX_QUOTE_LENGTH + 50));
    expect(quote).toBe(`${"가".repeat(MAX_QUOTE_LENGTH)}…`);
    expect(quoteOf("가".repeat(MAX_QUOTE_LENGTH))).toBe("가".repeat(MAX_QUOTE_LENGTH));
  });
});
