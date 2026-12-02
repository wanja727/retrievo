import { describe, expect, it } from "vitest";
import { analyticsEnabled, isPrivatePath, newReadDepths } from "./analytics";

describe("analyticsEnabled", () => {
  it("키가 있을 때만 수집한다", () => {
    expect(analyticsEnabled("")).toBe(false);
    expect(analyticsEnabled("phc_test")).toBe(true);
  });
});

describe("isPrivatePath", () => {
  it("관리자 화면만 막는다", () => {
    expect(isPrivatePath("/admin")).toBe(true);
    expect(isPrivatePath("/admin/anything")).toBe(true);
    expect(isPrivatePath("/administrator")).toBe(false);
    expect(isPrivatePath("/lessons/jpa-n-plus-1")).toBe(false);
  });
});

describe("newReadDepths", () => {
  it("새로 넘은 눈금만 고른다", () => {
    expect(newReadDepths(0, 1000, new Set())).toEqual([]);
    expect(newReadDepths(260, 1000, new Set())).toEqual([25]);
    expect(newReadDepths(800, 1000, new Set([25]))).toEqual([50, 75]);
    expect(newReadDepths(800, 1000, new Set([25, 50, 75]))).toEqual([]);
  });

  it("맨 아래 조금 앞에서도 끝까지 읽은 것으로 본다", () => {
    expect(newReadDepths(960, 1000, new Set([25, 50, 75]))).toEqual([]);
    expect(newReadDepths(975, 1000, new Set([25, 50, 75]))).toEqual([100]);
  });

  it("스크롤할 것이 없는 화면에서는 재지 않는다", () => {
    expect(newReadDepths(0, 0, new Set())).toEqual([]);
  });
});
