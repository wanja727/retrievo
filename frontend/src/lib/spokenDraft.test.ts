import { describe, expect, it } from "vitest";
import { EMPTY_DRAFT, insertionTarget, reduceSpoken, wordRanges, type SpokenAction, type SpokenDraft } from "./spokenDraft";

const run = (actions: SpokenAction[], from: SpokenDraft = EMPTY_DRAFT) => actions.reduce(reduceSpoken, from);
const say = (text: string): SpokenAction => ({ type: "spoken", text });
/** 글에서 그 낱말이 처음 나오는 자리 */
const word = (draft: SpokenDraft, w: string) => {
  const start = draft.text.indexOf(w);
  return { start, end: start + w.length };
};
const pick = (draft: SpokenDraft, w: string) => reduceSpoken(draft, { type: "select", range: word(draft, w) });

describe("wordRanges", () => {
  it("띄어쓰기와 줄바꿈으로 낱말을 나눈다", () => {
    expect(wordRanges("인덱스는  B 트리\n구조")).toEqual([
      { start: 0, end: 4 },
      { start: 6, end: 7 },
      { start: 8, end: 10 },
      { start: 11, end: 13 },
    ]);
  });
});

describe("말한 것을 이어 붙이기", () => {
  it("말한 것은 한 칸 띄우고 끝에 붙는다", () => {
    expect(run([say("인덱스는"), say("B 트리예요")]).text).toBe("인덱스는 B 트리예요");
  });

  it("손으로 적은 글 뒤에도 붙고, 줄바꿈 뒤에는 띄우지 않는다", () => {
    expect(run([{ type: "typed", text: "첫 줄\n" }, say("둘째 줄")]).text).toBe("첫 줄\n둘째 줄");
  });

  it("빈 말은 글을 바꾸지 않는다", () => {
    expect(run([say("인덱스"), say("  ")]).text).toBe("인덱스");
  });
});

describe("낱말을 골라 다시 말하기", () => {
  const base = run([say("인댁스는 B 트리 구조예요")]);

  it("고른 낱말이 다시 말한 것으로 바뀌고, 자리는 맨 끝으로 돌아간다", () => {
    const fixed = reduceSpoken(pick(base, "인댁스는"), say("인덱스는"));
    expect(fixed.text).toBe("인덱스는 B 트리 구조예요");
    expect(fixed.selection).toBeNull();
    expect(insertionTarget(fixed)).toEqual({ kind: "end" });
    expect(reduceSpoken(fixed, say("그래서 빨라요")).text).toBe("인덱스는 B 트리 구조예요 그래서 빨라요");
  });

  it("문장 가운데의 낱말도 바뀐다", () => {
    expect(reduceSpoken(pick(base, "트리"), say("플러스 트리")).text).toBe("인댁스는 B 플러스 트리 구조예요");
  });

  it("고른 낱말을 다시 누르면 풀린다", () => {
    expect(pick(pick(base, "트리"), "트리").selection).toBeNull();
  });

  it("낱말이 아닌 자리는 고르지 못한다", () => {
    expect(reduceSpoken(base, { type: "select", range: { start: 1, end: 3 } }).selection).toBeNull();
  });

  it("말하는 도중에 고른 낱말은 다음 말부터 바뀐다", () => {
    // 끝에 이어 말하기 시작한 뒤에 낱말을 골랐다
    const hearing = pick(reduceSpoken(base, { type: "hear" }), "트리");
    const first = reduceSpoken(hearing, say("그래서 빨라요"));
    expect(first.text).toBe("인댁스는 B 트리 구조예요 그래서 빨라요");
    expect(first.selection).toEqual(word(first, "트리"));
    expect(reduceSpoken(first, say("나무")).text).toBe("인댁스는 B 나무 구조예요 그래서 빨라요");
  });

  it("바꾸는 말이 들리는 동안 뒤의 낱말을 고르면, 길이가 달라져도 그 낱말을 따라간다", () => {
    const hearing = pick(reduceSpoken(pick(base, "인댁스는"), { type: "hear" }), "구조예요");
    const first = reduceSpoken(hearing, say("데이터베이스 인덱스는"));
    expect(first.text).toBe("데이터베이스 인덱스는 B 트리 구조예요");
    expect(first.selection).toEqual(word(first, "구조예요"));
  });

  it("듣던 말이 글이 되지 않고 끝나면 정해 둔 자리를 버린다", () => {
    const hearing = reduceSpoken(pick(base, "인댁스는"), { type: "hear" });
    const moved = pick(reduceSpoken(hearing, { type: "quiet" }), "트리");
    expect(reduceSpoken(moved, say("나무")).text).toBe("인댁스는 B 나무 구조예요");
  });
});

describe("고른 낱말 지우기", () => {
  const base = run([say("인덱스는 음 B 트리 구조예요")]);

  it("낱말을 지우고 띄어쓰기를 하나로 줄인다. 자리는 맨 끝이다", () => {
    const cut = reduceSpoken(pick(base, "음"), { type: "delete" });
    expect(cut.text).toBe("인덱스는 B 트리 구조예요");
    expect(insertionTarget(cut)).toEqual({ kind: "end" });
  });

  it("처음과 끝의 낱말을 지워도 띄어쓰기가 남지 않는다", () => {
    expect(reduceSpoken(pick(base, "인덱스는"), { type: "delete" }).text).toBe("음 B 트리 구조예요");
    expect(reduceSpoken(pick(base, "구조예요"), { type: "delete" }).text).toBe("인덱스는 음 B 트리");
  });

  it("고른 것이 없으면 아무것도 지우지 않는다", () => {
    expect(reduceSpoken(base, { type: "delete" })).toBe(base);
  });
});

describe("방금 말한 것 지우기", () => {
  it("나중에 말한 것부터 차례로 지운다", () => {
    const three = run([say("하나"), say("둘 셋"), say("넷")]);
    const two = reduceSpoken(three, { type: "undo" });
    expect(two.text).toBe("하나 둘 셋");
    expect(run([{ type: "undo" }, { type: "undo" }], two).text).toBe("");
  });

  it("손으로 적은 글은 지우지 않는다", () => {
    const draft = run([{ type: "typed", text: "적은 글" }, say("말한 글"), { type: "undo" }, { type: "undo" }]);
    expect(draft.text).toBe("적은 글");
  });

  it("바꿔 말한 것을 지우면 그 자리가 비고, 다음에 말한 것이 거기에 들어간 뒤 끝으로 돌아간다", () => {
    const base = run([say("인댁스는 B 트리 구조예요")]);
    const wrongAgain = reduceSpoken(pick(base, "인댁스는"), say("인텍스는"));
    const emptied = reduceSpoken(wrongAgain, { type: "undo" });
    expect(emptied.text).toBe("B 트리 구조예요");
    expect(insertionTarget(emptied)).toEqual({ kind: "caret", at: 0 });
    const fixed = reduceSpoken(emptied, say("인덱스는"));
    expect(fixed.text).toBe("인덱스는 B 트리 구조예요");
    expect(insertionTarget(fixed)).toEqual({ kind: "end" });
  });

  it("가운데 낱말을 바꿔 말한 것을 지우고 다시 말해도 띄어쓰기가 맞는다", () => {
    const base = run([say("인덱스는 B 추리 구조예요")]);
    const emptied = run([say("츄리"), { type: "undo" }], pick(base, "추리"));
    expect(emptied.text).toBe("인덱스는 B 구조예요");
    expect(reduceSpoken(emptied, say("트리")).text).toBe("인덱스는 B 트리 구조예요");
  });

  it("앞 문장의 낱말을 고치거나 지운 뒤에도 문장을 통째로 지운다", () => {
    const two = run([say("인댁스는 음 빨라요"), say("B 트리 구조예요")]);
    const fixed = reduceSpoken(pick(two, "인댁스는"), say("데이터베이스 인덱스는"));
    const cut = reduceSpoken(pick(fixed, "음"), { type: "delete" });
    expect(cut.text).toBe("데이터베이스 인덱스는 빨라요 B 트리 구조예요");
    // 고쳐 말한 것, 둘째 문장, 첫 문장의 순서로 지워진다
    const a = reduceSpoken(cut, { type: "undo" });
    expect(a.text).toBe("빨라요 B 트리 구조예요");
    const b = reduceSpoken(a, { type: "undo" });
    expect(b.text).toBe("빨라요");
    expect(reduceSpoken(b, { type: "undo" }).text).toBe("");
  });

  it("손으로 글을 고치면 말한 덩어리를 잊는다", () => {
    const draft = run([say("하나 둘"), { type: "typed", text: "하나 둘 셋" }, { type: "undo" }]);
    expect(draft.text).toBe("하나 둘 셋");
  });
});
