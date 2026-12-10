import { describe, expect, it } from "vitest";
import { loginProviderNames, loginUrl, parseLoginProviders } from "./loginProviders";

describe("parseLoginProviders", () => {
  it("값이 없으면 카카오만 보인다", () => {
    expect(parseLoginProviders(undefined)).toEqual(["kakao"]);
    expect(parseLoginProviders("")).toEqual(["kakao"]);
  });

  it("적은 순서와 상관없이 카카오, Google, 네이버 순서로 놓는다", () => {
    expect(parseLoginProviders("naver, Google ,kakao")).toEqual(["kakao", "google", "naver"]);
  });

  it("모르는 이름은 버리고, 남는 것이 없으면 카카오만 보인다", () => {
    expect(parseLoginProviders("google,github")).toEqual(["google"]);
    expect(parseLoginProviders("github")).toEqual(["kakao"]);
  });
});

describe("loginUrl", () => {
  it("백엔드의 OAuth2 시작 주소를 만든다", () => {
    expect(loginUrl("naver")).toBe("/oauth2/authorization/naver");
  });
});

describe("loginProviderNames", () => {
  it("이름을 쉼표로 잇는다", () => {
    expect(loginProviderNames(["kakao"])).toBe("카카오");
    expect(loginProviderNames(["kakao", "google", "naver"])).toBe("카카오, Google, 네이버");
  });
});
