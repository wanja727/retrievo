import { NextResponse, type NextRequest } from "next/server";

/*
 * 운영 지표 화면(/admin)의 문지기. 화면을 그리기 전에 백엔드에 관리자인지 묻고, 아니면 없는 주소와 같은 404를 준다.
 * 지표 데이터는 백엔드 API가 따로 막는다 (admin/AdminAccess.java). 여기는 화면이 있다는 것을 드러내지 않는 일만 한다.
 * - 로그인 세션 쿠키(SESSION)만 백엔드로 넘긴다
 * - 백엔드에 닿지 못하면 404다 (닫힌 쪽으로 실패한다)
 * - 목 API로 개발할 때는 백엔드가 없으므로 그냥 연다
 */

const apiOrigin = process.env.RETRIEVO_API_ORIGIN ?? "http://localhost:8080";
const mock = process.env.NEXT_PUBLIC_API_MODE !== "http";
const devUserId = process.env.NEXT_PUBLIC_DEV_USER_ID;

/** 백엔드가 0대에서 켜지는 동안(10초 안팎)은 기다린다 */
const TIMEOUT_MS = 15_000;

export async function proxy(request: NextRequest) {
  if (mock) return hidden(NextResponse.next());
  if (await isAdmin(request)) return hidden(NextResponse.next());
  // 없는 경로로 바꿔 Next의 404 화면과 404 상태를 그대로 쓴다. 주소창은 /admin 그대로다.
  // 헤더도 더하지 않는다. 다른 404와 헤더가 다르면 이 주소가 특별하다는 것이 드러난다
  return NextResponse.rewrite(new URL("/_not-found-admin", request.url));
}

async function isAdmin(request: NextRequest): Promise<boolean> {
  const session = request.cookies.get("SESSION")?.value;
  const headers = new Headers({ Accept: "application/json" });
  if (session) headers.set("Cookie", `SESSION=${session}`);
  else if (devUserId) headers.set("X-Dev-User-Id", devUserId);
  else return false;
  try {
    const response = await fetch(`${apiOrigin}/api/admin/access`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

/** 관리자 화면의 응답은 캐시하지 않고 검색엔진에 내보내지 않는다 */
function hidden(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
