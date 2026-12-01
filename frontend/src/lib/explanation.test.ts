import { describe, expect, it } from "vitest";
import { parseExplanation, parseInline } from "./explanation";

describe("parseInline", () => {
  it("굵게와 인라인 코드를 나눈다", () => {
    expect(parseInline("**걸리지 않았어요.** 열 때 `Creating new transaction`을 남겨요")).toEqual([
      { kind: "text", text: "걸리지 않았어요.", strong: true },
      { kind: "text", text: " 열 때 " },
      { kind: "code", text: "Creating new transaction" },
      { kind: "text", text: "을 남겨요" },
    ]);
  });

  it("별 하나는 기울임으로 읽지 않는다", () => {
    expect(parseInline("Accept가 */*면 JSON이 나가요")).toEqual([{ kind: "text", text: "Accept가 */*면 JSON이 나가요" }]);
  });

  it("굵은 글 안의 코드는 굵은 코드다", () => {
    expect(parseInline("**`issue()`에는 걸리지 않아요.** 이유")).toEqual([
      { kind: "code", text: "issue()", strong: true },
      { kind: "text", text: "에는 걸리지 않아요.", strong: true },
      { kind: "text", text: " 이유" },
    ]);
  });

  it("짝이 없는 **는 글자로 둔다", () => {
    expect(parseInline("a ** b")).toEqual([{ kind: "text", text: "a ** b" }]);
  });

  it("코드 안의 별표는 굵게로 읽지 않는다", () => {
    expect(parseInline("`**kwargs`")).toEqual([{ kind: "code", text: "**kwargs" }]);
  });
});

describe("parseExplanation", () => {
  it("문단과 목록을 나눈다", () => {
    const blocks = parseExplanation("**결론.** 이유예요.\n\n- 하나\n- 둘");
    expect(blocks.map((b) => b.kind)).toEqual(["p", "ul"]);
    expect(blocks[1]).toEqual({
      kind: "ul",
      items: [[{ kind: "text", text: "하나" }], [{ kind: "text", text: "둘" }]],
    });
  });

  it("빈 줄 없이 이어진 목록도 문단과 나눈다", () => {
    expect(parseExplanation("결론이에요.\n- 하나\n뒤 이어짐").map((b) => b.kind)).toEqual(["p", "ul"]);
    expect(parseExplanation("결론이에요.\n- 하나\n뒤 이어짐")[1]).toEqual({
      kind: "ul",
      items: [[{ kind: "text", text: "하나 뒤 이어짐" }]],
    });
  });

  it("마크다운이 없는 해설은 문단 하나다", () => {
    expect(parseExplanation("팀 목록 1번, 합쳐서 11번이다.")).toEqual([
      { kind: "p", inlines: [{ kind: "text", text: "팀 목록 1번, 합쳐서 11번이다." }] },
    ]);
  });
});
