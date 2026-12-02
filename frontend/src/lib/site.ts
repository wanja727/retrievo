/** 서비스의 공개 주소. canonical, 사이트맵, Open Graph가 쓴다. 미리보기 배포에서 바꿀 때만 NEXT_PUBLIC_SITE_URL을 준다 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://retrievo.kr").replace(/\/$/, "");
