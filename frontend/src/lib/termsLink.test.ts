import { describe, expect, it } from "vitest";
import { termsBack, termsHref } from "./termsLink";

describe("termsBack", () => {
  it("검색 칸이 있던 화면으로 돌아간다", () => {
    expect(termsBack(new URL(termsHref("today"), "https://x.test").search)).toBe("/");
    expect(termsBack("?q=persist&from=report")).toBe("/report");
  });

  it("어디서 왔는지 모르면 레슨 화면으로 간다", () => {
    expect(termsBack("")).toBe("/lessons");
    expect(termsBack("?from=https://example.com")).toBe("/lessons");
    expect(termsBack("?from=toString")).toBe("/lessons");
  });
});
