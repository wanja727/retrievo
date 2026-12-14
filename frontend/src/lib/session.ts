import { api, type Me } from "@/lib/api";
import { memberHint } from "@/lib/memberHint";

/*
 * 지금 로그인했는지. 메뉴가 있는 화면(오늘, 레슨, 기록, 나)이 로그인하지 않은 사람에게도 열리도록, 내 데이터를 부르기 전에 먼저 묻는다.
 * 내 데이터 API는 401이면 로그인 화면으로 보내 버리기 때문이다 (lib/api/http.ts).
 * - 화면을 옮겨 다닐 때마다 다시 묻지 않게 답을 기억한다. 로그인과 로그아웃은 페이지를 새로 불러오므로 그때 함께 지워진다
 * - 묻다가 실패하면 기억하지 않는다. "다시 불러오기"가 다시 묻는다
 * - 답을 브라우저에도 남긴다 (lib/memberHint.ts). 첫 화면이 다음에 열릴 때 소개 화면과 오늘 화면 가운데 무엇을 먼저 보일지 정한다
 */
let cached: Promise<Me | null> | null = null;

export function currentSession(): Promise<Me | null> {
  cached ??= api
    .session()
    .then((me) => {
      if (me) memberHint.set();
      else memberHint.clear();
      return me;
    })
    .catch((e: unknown) => {
      cached = null;
      throw e;
    });
  return cached;
}
