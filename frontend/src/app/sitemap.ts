import type { MetadataRoute } from "next";
import { lessonIndex } from "@/lib/lessonContent";
import { lessonPath } from "@/lib/lessonText";
import { SITE_URL } from "@/lib/site";

/** 검색엔진에 알리는 공개 페이지: 레슨 본문과 로그인, 약관. 로그인 뒤의 화면은 넣지 않는다 (layout의 noindex) */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/login`, changeFrequency: "monthly", priority: 0.5 },
    ...lessonIndex().map((l) => ({
      url: `${SITE_URL}${lessonPath(l.slug)}`,
      lastModified: l.updated,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/legal/terms`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${SITE_URL}/legal/privacy`, changeFrequency: "yearly", priority: 0.1 },
  ];
}
