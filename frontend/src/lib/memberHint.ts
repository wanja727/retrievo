/*
 * 이 브라우저에서 로그인한 적이 있다는 표시. 첫 화면(/)이 소개 화면과 오늘 화면 가운데 무엇을 먼저 보일지 정할 때만 쓴다.
 *
 * 첫 화면의 HTML은 누구에게나 같다: 검색엔진이 읽을 소개 화면이 들어 있다 (app/page.tsx).
 * 로그인했는지는 서버에 물어봐야 알 수 있는데, 그동안 로그인한 사람에게 소개 화면이 잠깐 비치면 안 된다.
 * 그래서 로그인한 것으로 확인된 브라우저에 이 표시를 남기고, 다음에 열 때는 답을 기다리는 동안 소개 화면을 가린다
 * (layout.tsx의 인라인 스크립트, globals.css의 data-member).
 *
 * 권한이 아니다. 표시가 남아 있어도 서버가 로그인하지 않았다고 하면 소개 화면을 보인다 (features/landing/HomeSwitch.tsx).
 * 값은 "1" 하나뿐이고 사람을 알아볼 것은 담지 않는다.
 */
export const MEMBER_KEY = "retrievo.member";

export const memberHint = {
  read(): boolean {
    try {
      return window.localStorage.getItem(MEMBER_KEY) !== null;
    } catch {
      return false;
    }
  },
  set(): void {
    try {
      window.localStorage.setItem(MEMBER_KEY, "1");
    } catch {
      // 남기지 못하면 다음에 열 때 소개 화면이 잠깐 보일 뿐이다
    }
  },
  clear(): void {
    try {
      window.localStorage.removeItem(MEMBER_KEY);
    } catch {
      // 지우지 못해도 서버의 답이 오면 소개 화면으로 바뀐다
    }
    // 이 페이지를 열 때 가려 둔 소개 화면도 걷는다: 로그아웃한 뒤 첫 화면으로 가면 바로 보여야 한다
    if (typeof document !== "undefined") delete document.documentElement.dataset.member;
  },
};
