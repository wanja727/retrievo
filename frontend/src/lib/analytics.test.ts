import { describe, expect, it } from "vitest";
import { analyticsEnabled, isPrivatePath } from "./analytics";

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
