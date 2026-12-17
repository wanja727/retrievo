import { describe, expect, it } from "vitest";
import { verdictHeadline } from "./verdict";

const point = (included: boolean) => ({ point: "포인트", included, comment: "" });

describe("verdictHeadline", () => {
  it("빠진 포인트가 있으면 몇 개를 말했는지 알린다", () => {
    expect(verdictHeadline({ points: [point(true), point(false)] })).toBe("포인트 2개 가운데 1개를 말했어요");
    expect(verdictHeadline({ points: [point(false)] })).toBe("포인트 1개 가운데 0개를 말했어요");
  });

  it("모두 말했으면 그렇게 알린다", () => {
    expect(verdictHeadline({ points: [point(true), point(true)] })).toBe("포인트 2개를 모두 말했어요");
    expect(verdictHeadline({ points: [point(true)] })).toBe("포인트를 말했어요");
  });
});
