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
  /** 귀만 다른 색으로 칠할 때. 없으면 soft를 쓴다 */
  ear?: string;
}

/** 그림의 가운데. 귀의 왼쪽 끝에서 카드의 오른쪽 끝까지를 잰 값이다 */
const CENTER_X = 51;
const CENTER_Y = 49.5;

/**
 * 로고 그림. svg의 viewBox가 0 0 100 100일 때 가운데에 놓인다.
 * scale은 칸에서 그림이 차지하는 크기다. small이면 카드의 글 줄을 둘로 줄이고 굵게 한다: 24px에서는 가는 줄 셋이 뭉개진다.
 * headOnly이면 카드를 빼고 머리만 그리고 코를 키운다. 브라우저 탭 아이콘이 쓴다 (app/app-icon.tsx에 이유를 적었다).
 * 컴포넌트가 아니라 함수로 부른다: ImageResponse(next/og)는 svg 안에 기본 요소만 받는다
 */
export function logoArt({
  colors,
  scale,
  small = false,
  headOnly = false,
}: {
  colors: LogoColors;
  scale: number;
  small?: boolean;
  headOnly?: boolean;
}) {
  return (
    <g transform={`translate(50 50) scale(${scale}) translate(${-CENTER_X} ${-CENTER_Y})`}>
      <g transform="translate(-12 0)">
        {headOnly ? null : (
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
        )}
        <path
          d="M28 44C28 28 42 20 56 23C65 25 70 31 72 38L85 44C90 47 89 56 83 58L68 61C64 72 53 78 42 75C33 72 28 60 28 44Z"
          fill="#ffffff"
        />
        <path d="M40 27C27 26 19 40 21 57C22 68 34 71 39 61C43 51 44 38 40 27Z" fill={colors.ear ?? colors.soft} />
        <circle cx="59" cy="39" r={small ? 4.4 : 3.2} fill={colors.ink} />
        <ellipse cx="84.5" cy="47.5" rx={headOnly ? 5.6 : 4} ry={headOnly ? 5.9 : 4.2} fill={colors.ink} />
      </g>
    </g>
  );
}

/** 작은 로고의 칸. 그림(가로 86, 세로 55쯤)에 둘레 여백을 더한 크기다 */
const MARK_WIDTH = 104;
const MARK_HEIGHT = 71;

/**
 * 서비스 이름 앞에 놓는 작은 로고. 라벤더 면 위에 그린다. 높이와 모서리는 className으로 준다 (h-7 rounded-lg 같은 것).
 * 면은 정사각형이 아니라 그림에 맞춘 가로로 긴 칸이다 (2026-12-12). 그림이 가로로 길어서 정사각형 안에서는
 * 높이의 절반만 차지했고, 24px에서 무슨 그림인지 알아볼 수 없었다. 칸을 그림에 맞추면 같은 높이에서 개가 두 배쯤 커진다.
 * 개를 라벤더로 칠하고 칸을 없애는 방법은 개가 생물로 보이지 않아 쓰지 않았다.
 * 옆의 "Retrievo" 글자가 이름을 말하므로 화면 낭독기에는 숨긴다
 */
export function LogoMark({ className }: { className: string }) {
  return (
    <span
      className={`block shrink-0 overflow-hidden bg-accent ${className}`}
      style={{ aspectRatio: `${MARK_WIDTH} / ${MARK_HEIGHT}` }}
      aria-hidden="true"
    >
      <svg
        viewBox={`${CENTER_X - MARK_WIDTH / 2} ${CENTER_Y - MARK_HEIGHT / 2} ${MARK_WIDTH} ${MARK_HEIGHT}`}
        className="block size-full"
      >
        {logoArt({
          colors: { soft: "var(--color-memory-1)", ink: "var(--color-ink)", ground: "var(--color-accent)" },
          scale: 1,
          small: true,
        })}
      </svg>
    </span>
  );
}
