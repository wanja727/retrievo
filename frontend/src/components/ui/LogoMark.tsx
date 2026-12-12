/*
 * 로고: 글이 적힌 카드를 물고 온 리트리버의 옆모습 (2026-12-12, 후보 그림에서 고름).
 * 서비스 이름이 retrieve(되찾아 오다)에서 왔고, 리트리버는 던진 것을 물어다 주는 개다. 물고 있는 것이 공이 아니라
 * 카드인 것은 반려견 서비스로 보이지 않게 하려는 것이다: 물어 오는 것이 배운 내용이다.
 * 캐릭터가 아니라 상징으로 쓴다. 표정을 넣지 않고, 색은 흰색과 라벤더 계열만 쓰고, 화면마다 등장시키지 않는다.
 *
 * 그림은 100x100 칸에 그렸다. 주둥이의 윤곽은 건드리지 않고 카드를 주둥이 뒤에 겹쳐서 물고 있는 것으로 보이게 한다.
 * 앱 아이콘(app/app-icon.tsx)과 화면의 작은 표시(LogoMark)가 같은 그림을 쓴다.
 */

interface LogoColors {
  /** 귀와 카드 */
  soft: string;
  /** 눈과 코 */
  ink: string;
  /** 카드의 글 줄. 로고가 놓인 면의 색과 같게 한다 */
  ground: string;
}

/** 그림의 가운데. 귀의 왼쪽 끝에서 카드의 오른쪽 끝까지를 잰 값이다 */
const CENTER_X = 51;
const CENTER_Y = 49.5;

/**
 * 로고 그림. svg의 viewBox가 0 0 100 100일 때 가운데에 놓인다.
 * scale은 칸에서 그림이 차지하는 크기다. small이면 카드의 글 줄을 둘로 줄이고 굵게 한다: 24px에서는 가는 줄 셋이 뭉개진다.
 * 컴포넌트가 아니라 함수로 부른다: ImageResponse(next/og)는 svg 안에 기본 요소만 받는다
 */
export function logoArt({ colors, scale, small = false }: { colors: LogoColors; scale: number; small?: boolean }) {
  return (
    <g transform={`translate(50 50) scale(${scale}) translate(${-CENTER_X} ${-CENTER_Y})`}>
      <g transform="translate(-12 0)">
        <g transform="rotate(10 93 57)">
          <rect x="82" y="41" width="22" height="30" rx="4.5" fill={colors.soft} />
          <path
            d={small ? "M91 51H99M91 60H97" : "M91 50H99M91 57H99M91 64H96"}
            fill="none"
            stroke={colors.ground}
            strokeWidth={small ? 3.6 : 2.4}
            strokeLinecap="round"
          />
        </g>
        <path
          d="M28 44C28 28 42 20 56 23C65 25 70 31 72 38L85 44C90 47 89 56 83 58L68 61C64 72 53 78 42 75C33 72 28 60 28 44Z"
          fill="#ffffff"
        />
        <path d="M40 27C27 26 19 40 21 57C22 68 34 71 39 61C43 51 44 38 40 27Z" fill={colors.soft} />
        <circle cx="59" cy="39" r={small ? 3.8 : 3.2} fill={colors.ink} />
        <ellipse cx="84.5" cy="47.5" rx="4" ry="4.2" fill={colors.ink} />
      </g>
    </g>
  );
}

/**
 * 서비스 이름 앞에 놓는 작은 로고. 라벤더 면 위에 그린다. 크기와 모서리는 className으로 준다 (size-6 rounded-md 같은 것).
 * 옆의 "Retrievo" 글자가 이름을 말하므로 화면 낭독기에는 숨긴다
 */
export function LogoMark({ className }: { className: string }) {
  return (
    <span className={`block shrink-0 overflow-hidden bg-accent ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" className="block size-full">
        {logoArt({
          colors: { soft: "var(--color-memory-1)", ink: "var(--color-ink)", ground: "var(--color-accent)" },
          scale: 0.94,
          small: true,
        })}
      </svg>
    </span>
  );
}
