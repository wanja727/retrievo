/*
 * 로그인 화면에 보일 로그인 수단. 백엔드에는 셋 다 등록되어 있지만, 키를 넣지 않은 곳의 버튼을 누르면
 * 그 회사의 오류 화면으로 간다. 그래서 키를 넣은 것만 NEXT_PUBLIC_LOGIN_PROVIDERS에 적어 보인다 (docs/deploy.md)
 */

export type LoginProvider = "kakao" | "google" | "naver";

/** 버튼을 놓는 순서 */
const ORDER: readonly LoginProvider[] = ["kakao", "google", "naver"];

const NAMES: Record<LoginProvider, string> = { kakao: "카카오", google: "Google", naver: "네이버" };

/**
 * "kakao,google,naver" 같은 값에서 아는 이름만 고른다. 적은 순서와 상관없이 ORDER대로 놓는다.
 * 비었거나 아는 이름이 하나도 없으면 카카오만: 로그인 버튼이 하나도 없는 화면이 되지 않게 한다
 */
export function parseLoginProviders(value: string | undefined): LoginProvider[] {
  const wanted = new Set((value ?? "").split(",").map((name) => name.trim().toLowerCase()));
  const found = ORDER.filter((provider) => wanted.has(provider));
  return found.length > 0 ? found : ["kakao"];
}

export const loginProviders: LoginProvider[] = parseLoginProviders(process.env.NEXT_PUBLIC_LOGIN_PROVIDERS);

/** 백엔드(Spring)가 그 회사의 로그인 화면으로 보내는 주소. next.config의 rewrites가 넘긴다 */
export function loginUrl(provider: LoginProvider): string {
  return `/oauth2/authorization/${provider}`;
}

/** "카카오, Google, 네이버". 안내 문구에 쓴다. 어느 이름으로 끝나도 뒤에 "로"가 붙는다 */
export function loginProviderNames(providers: readonly LoginProvider[] = loginProviders): string {
  return providers.map((provider) => NAMES[provider]).join(", ");
}
