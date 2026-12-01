import { ImageResponse } from "next/og";

/*
 * 앱 아이콘 그림. icon.tsx(탭, 홈 화면 앱), apple-icon.tsx(iOS 홈 화면)가 크기만 바꿔 쓴다.
 * 로고가 정해지기 전까지 쓰는 임시 아이콘이다. 주 버튼과 같은 accent-solid 면에 흰 R을 얹는다 (흰 글자 대비 4.7:1).
 * 면을 가장자리까지 채워서 Android가 원·둥근 사각형으로 잘라도(maskable) 빈 곳이 생기지 않는다.
 * 글자는 가운데 80%(maskable의 안전 영역) 안에 들어간다.
 * ImageResponse는 CSS 변수를 읽지 못해서 globals.css의 값을 그대로 옮겨 적는다.
 */
const ACCENT_SOLID = "#7064d4";

export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ACCENT_SOLID,
          color: "#ffffff",
          fontSize: size * 0.56,
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        R
      </div>
    ),
    { width: size, height: size },
  );
}
