import { appIcon } from "./app-icon";

// iOS Safari의 "홈 화면에 추가"가 쓰는 아이콘. iOS는 manifest의 아이콘을 읽지 않는다
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return appIcon(size.width);
}
