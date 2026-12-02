import type { NextConfig } from "next";

/** 백엔드(Spring) 주소. /api 요청을 여기로 보낸다. 같은 도메인으로 보이게 해서 세션 쿠키를 단순하게 둔다 (ADR-010) */
const apiOrigin = process.env.RETRIEVO_API_ORIGIN ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // "나" 화면의 버전. pnpm 스크립트로 실행하면 package.json의 version이 들어온다
  env: { NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version ?? "" },
  partialPrefetching: true,
  // 레슨 본문 자료(scripts/lessons.mjs가 빌드 전에 적는다). 페이지는 빌드 때 만들지만, 메타데이터를 head에 받아야 하는
  // 봇(카카오톡 미리보기 같은 것)에는 요청 때 다시 그려서 서버 함수에도 실어 둔다
  outputFileTracingIncludes: {
    "/lessons/*": ["./.lessons/**/*"],
    "/sitemap.xml": ["./.lessons/index.json"],
    "/terms": ["./.lessons/terms.json"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    // 복습 알림의 service worker(public/sw.js). 브라우저와 CDN이 옛 파일을 들고 있지 않게 하고, 받은 파일을 스크립트로만 읽게 한다
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  async redirects() {
    // 로그인 없이 둘러보기: 레슨 하나를 읽고 본문 끝의 "문제로 확인하기"로 푼다. 어느 레슨에서나 같은 흐름이다.
    // 로그인 화면과 스토어 심사 안내가 /try를 가리킨다
    return [{ source: "/try", destination: "/lessons/jpa-n-plus-1", permanent: false }];
  },
  async rewrites() {
    // 카카오 로그인도 백엔드가 처리한다. 브라우저에는 이 도메인 하나로 보여서 세션 쿠키가 단순하다
    return [
      { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
      { source: "/oauth2/:path*", destination: `${apiOrigin}/oauth2/:path*` },
      { source: "/login/oauth2/:path*", destination: `${apiOrigin}/login/oauth2/:path*` },
    ];
  },
};

export default nextConfig;
