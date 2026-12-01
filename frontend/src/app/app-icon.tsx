import { ImageResponse } from "next/og";

/*
 * 앱 아이콘 그림. icon.tsx(탭, 홈 화면 앱), apple-icon.tsx(iOS 홈 화면)가 크기만 바꿔 쓴다.
 * 로고가 정해지기 전까지 쓰는 임시 아이콘이다. 주 버튼과 같은 accent-solid 면에 흰 R을 얹는다 (흰 글자 대비 4.7:1).
 * 면을 가장자리까지 채워서 Android가 원·둥근 사각형으로 잘라도(maskable) 빈 곳이 생기지 않는다.
 * R은 가운데 지름 80% 원(maskable의 안전 영역) 안에 들어간다.
 * ImageResponse는 CSS 변수를 읽지 못해서 globals.css의 값을 그대로 옮겨 적는다.
 *
 * R은 글자가 아니라 도형으로 그린다. next/og에는 보통 굵기 글꼴만 들어 있어서 fontWeight로는 굵어지지 않는다.
 * 100x100 칸 기준: 세로 기둥, 위쪽 고리, 오른쪽 아래로 뻗는 다리.
 */
const ACCENT_SOLID = "#7064d4";
const STROKE = 13;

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
        }}
      >
        <svg width={size} height={size} viewBox="0 0 100 100">
          <g transform="translate(-1.75 -1)" fill="none" stroke="#ffffff" strokeWidth={STROKE}>
            <path d="M34 24V78" />
            <path d="M34 30.5H51A13.5 13.5 0 0 1 51 57.5H34" strokeLinejoin="round" />
            <path d="M47 51H60.5L76 78H62Z" fill="#ffffff" stroke="none" />
          </g>
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
