import { describe, expect, it } from "vitest";
import { formatPrice, manageSubscriptionsUrl } from "./playBilling";

describe("formatPrice", () => {
  it("원은 천 단위 쉼표와 '원'", () => {
    expect(formatPrice({ currency: "KRW", value: "4900" })).toBe("4,900원");
    expect(formatPrice({ currency: "KRW", value: "39000" })).toBe("39,000원");
  });

  it("다른 통화는 통화 기호로", () => {
    expect(formatPrice({ currency: "USD", value: "3.99" })).toContain("3.99");
  });
});

describe("manageSubscriptionsUrl", () => {
  it("앱 패키지의 구독 관리 화면", () => {
    expect(manageSubscriptionsUrl("app.retrievo.twa")).toBe(
      "https://play.google.com/store/account/subscriptions?package=app.retrievo.twa",
    );
  });
});
