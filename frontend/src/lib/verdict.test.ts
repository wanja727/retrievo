import { describe, expect, it } from "vitest";
import { pointVerdicts, verdictHeadline } from "./verdict";

const point = (included: boolean) => ({ point: "포인트", included, comment: "" });

describe("pointVerdicts", () => {
  it("채점한 판정과 내가 인정한 포인트를 나눈다", () => {
    const result = { points: [point(true), point(false), point(false)], accepted: [2] };
    expect(pointVerdicts(result)).toEqual(["said", "missing", "accepted"]);
  });

  it("인정 목록이 없는 응답(백엔드가 아직 옛 버전)은 인정한 것이 없는 것으로 본다", () => {
    const old = { points: [point(true), point(false)] } as unknown as Parameters<typeof pointVerdicts>[0];
    expect(pointVerdicts(old)).toEqual(["said", "missing"]);
  });

  it("들어 있다고 판정된 포인트는 인정 목록에 있어도 말한 것이다", () => {
    expect(pointVerdicts({ points: [point(true)], accepted: [0] })).toEqual(["said"]);
  });
});

describe("verdictHeadline", () => {
  it("빠진 포인트가 있으면 몇 개를 말했는지 센다", () => {
    expect(verdictHeadline({ points: [point(true), point(false)], accepted: [] })).toBe(
      "포인트 2개 가운데 1개를 말했어요",
    );
  });

  it("인정한 포인트도 말한 것으로 센다", () => {
    expect(verdictHeadline({ points: [point(true), point(false), point(false)], accepted: [1] })).toBe(
      "포인트 3개 가운데 2개를 말했어요",
    );
    expect(verdictHeadline({ points: [point(true), point(false)], accepted: [1] })).toBe("포인트 2개를 모두 말했어요");
  });

  it("포인트가 하나면 개수를 말하지 않는다", () => {
    expect(verdictHeadline({ points: [point(false)], accepted: [0] })).toBe("포인트를 말했어요");
    expect(verdictHeadline({ points: [point(false)], accepted: [] })).toBe("포인트 1개 가운데 0개를 말했어요");
  });
});
