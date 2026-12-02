import { describe, expect, it } from "vitest";
import { ANALYTICS_START, analyticsEnabled, isPrivatePath } from "./analytics";

describe("analyticsEnabled", () => {
  it("키가 없으면 수집하지 않는다", () => {
    expect(analyticsEnabled(ANALYTICS_START + 1, "")).toBe(false);
  });

  it("처리방침에 알린 시작일(2027-01-02 00:00 KST)부터 수집한다", () => {
    expect(analyticsEnabled(Date.parse("2027-01-01T23:59:59+09:00"), "phc_test")).toBe(false);
    expect(analyticsEnabled(Date.parse("2027-01-02T00:00:00+09:00"), "phc_test")).toBe(true);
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
