import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** proxy는 불러올 때 환경 변수를 읽는다. 시험마다 실제 백엔드 모드로 다시 불러온다 */
async function loadProxy() {
  vi.resetModules();
  return (await import("./proxy")).proxy;
}

function request(cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest("https://retrievo.kr/admin", { headers });
}

/** 404 화면으로 바꿨는지. Next는 rewrite를 이 헤더로 알린다 */
function rewritten(response: Response) {
  return response.headers.get("x-middleware-rewrite");
}

describe("proxy (/admin)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
    vi.stubEnv("NEXT_PUBLIC_DEV_USER_ID", "");
    vi.stubEnv("RETRIEVO_API_ORIGIN", "https://api.example");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("세션 쿠키가 없으면 백엔드에 묻지 않고 404 화면으로 바꾼다", async () => {
    const proxy = await loadProxy();
    const response = await proxy(request());
    expect(rewritten(response)).toContain("/_not-found-admin");
    expect(fetchMock).not.toHaveBeenCalled();
    // 다른 404와 헤더가 같아야 한다
    expect(response.headers.get("x-robots-tag")).toBeNull();
    expect(response.headers.get("cache-control")).toBeNull();
  });

  it("관리자면 연다. 세션 쿠키만 백엔드로 넘긴다", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const proxy = await loadProxy();
    const response = await proxy(request("SESSION=abc; other=1"));
    expect(rewritten(response)).toBeNull();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.example/api/admin/access");
    expect(new Headers(init.headers).get("cookie")).toBe("SESSION=abc");
  });

  it("백엔드가 404를 주거나 닿지 않으면 404 화면이다", async () => {
    const proxy = await loadProxy();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(rewritten(await proxy(request("SESSION=abc")))).toContain("/_not-found-admin");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(rewritten(await proxy(request("SESSION=abc")))).toContain("/_not-found-admin");
  });
});
