import { appIcon } from "./app-icon";

// 32는 브라우저 탭, 192와 512는 홈 화면 앱 설치용이다. Chrome은 manifest에 192와 512가 있어야 앱으로 설치해 준다
const SIZES = [32, 192, 512];

export function generateImageMetadata() {
  return SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return appIcon(Number(await id));
}
