/*
 * 찾아보기(/terms)로 가는 검색 칸의 주소와, 찾아보기에서 뒤로 갈 곳.
 * 검색 칸은 여러 화면에 있다: 넓은 화면은 왼쪽 메뉴, 좁은 화면은 오늘과 레슨 화면 (2026-12-19).
 * 어디서 왔는지를 주소의 from에 남겨서, 결과를 보고 레슨에 다녀와도 처음 화면으로 돌아간다.
 */
const BACK = { today: "/", lessons: "/lessons", report: "/report", me: "/me", admin: "/admin" } as const;

export type TermsFrom = keyof typeof BACK;

/** focus=1은 찾아보기가 열릴 때 입력 칸에 커서를 두라는 뜻이다 */
export function termsHref(from: TermsFrom): string {
  return `/terms?focus=1&from=${from}`;
}

/** 주소의 from에 따라 뒤로 갈 곳. 없거나 모르는 값이면 레슨 화면이다 */
export function termsBack(search: string): string {
  const from = new URLSearchParams(search).get("from");
  return from !== null && Object.hasOwn(BACK, from) ? BACK[from as TermsFrom] : BACK.lessons;
}
