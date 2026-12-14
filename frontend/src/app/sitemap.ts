import type { MetadataRoute } from "next";
import { lessonIndex } from "@/lib/lessonContent";
import { lessonPath } from "@/lib/lessonText";
import { SITE_URL } from "@/lib/site";

/** 검색엔진에 알리는 공개 페이지: 서비스 소개(첫 화면), 레슨 본문, 기억을 관리하는 방법, 로그인, 약관. 로그인 뒤의 화면은 넣지 않는다 (layout의 noindex) */
export default function sitemap(): MetadataRoute.Sitemap {
  const lessons = lessonIndex();
  // 첫 화면의 레슨 목록과 숫자는 레슨 자료에서 온다. 가장 최근에 고친 레슨의 날짜를 첫 화면의 날짜로 쓴다
  const latest = lessons.map((l) => l.updated).sort().at(-1);
  return [
    { url: SITE_URL, lastModified: latest, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/me/method`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/login`, changeFrequency: "monthly", priority: 0.5 },
    ...lessons.map((l) => ({
      url: `${SITE_URL}${lessonPath(l.slug)}`,
      lastModified: l.updated,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/legal/terms`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${SITE_URL}/legal/privacy`, changeFrequency: "yearly", priority: 0.1 },
  ];
}
