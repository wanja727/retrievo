import { ImageResponse } from "next/og";
import { logoArt } from "@/components/ui/LogoMark";

/*
 * 앱 아이콘 그림. icon.tsx(탭, 홈 화면 앱), apple-icon.tsx(iOS 홈 화면)가 크기만 바꿔 쓴다.
 * 로고는 카드를 물고 온 리트리버의 옆모습이다 (components/ui/LogoMark.tsx). 주 버튼과 같은 accent-solid 면에 얹는다.
 * 면을 가장자리까지 채워서 Android가 원·둥근 사각형으로 잘라도(maskable) 빈 곳이 생기지 않는다.
 * 그림은 가운데 지름 80% 원(maskable의 안전 영역) 안에 들어가게 줄인다.
 * ImageResponse는 CSS 변수를 읽지 못해서 globals.css의 값을 그대로 옮겨 적는다.
 * 브라우저 탭(32px, 화면에는 16px로도 보인다)에서는 그림 전체를 넣으면 무슨 그림인지 알아볼 수 없다.
 * 그래서 카드를 빼고 머리만 칸에 가득 그린다. 귀는 다 보이게 하고 면과 구별되게 한 단계 진하게 칠한다.
 * 귀를 자르고 얼굴과 카드를 확대한 그림은 써 봤는데 새로 보였다: 둥근 머리와 뾰족한 주둥이만 남으면 부리로 읽힌다.
 * 늘어진 귀가 개라는 것을 알려 준다. 카드는 이 크기에서 옅은 네모로만 보여서 뺐다.
 * 탭 아이콘은 Android가 자르지 않으므로 안전 영역을 지키지 않아도 된다.
 */
const ACCENT_SOLID = "#7064d4";
const MEMORY_1 = "#ddd7fb";
const MEMORY_2 = "#b9aff6";
const INK = "#3b3944";
/** 귀의 끝과 카드의 모서리가 안전 영역의 원을 넘지 않는 크기 */
const SCALE = 0.8;
const SMALL_BELOW = 64;
/** 작은 아이콘이 보여 주는 범위(viewBox). 귀의 왼쪽 끝부터 코끝까지, 머리가 가운데에 온다 */
const SMALL_VIEW = "4 11.5 76 76";

export function appIcon(size: number) {
  const small = size < SMALL_BELOW;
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
        <svg width={size} height={size} viewBox={small ? SMALL_VIEW : "0 0 100 100"}>
          {logoArt({
            colors: { soft: MEMORY_1, ink: INK, ground: ACCENT_SOLID, ear: small ? MEMORY_2 : undefined },
            scale: small ? 1 : SCALE,
            small,
            headOnly: small,
          })}
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
