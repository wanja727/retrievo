import type { MetadataRoute } from "next";

/*
 * 홈 화면에 앱으로 설치하기 위한 Web App Manifest.
 * 이 파일이 없으면 모바일 Chrome은 "앱 설치" 대신 브라우저 바로가기만 만든다.
 * display: standalone이라 설치하면 주소창 없이 앱처럼 열린다.
 * 아이콘 주소는 icon.tsx의 generateImageMetadata가 만드는 /icon/{id}다.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Retrievo",
    short_name: "Retrievo",
    description: "꺼낼수록 지식이 쌓이는 인출 효과 기반 학습 서비스",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
