import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** API와 로그인 처리 주소는 긁지 않게 한다. 로그인 뒤의 화면은 페이지마다 noindex로 막는다 (layout) */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/oauth2/", "/login/oauth2/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
