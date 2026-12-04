import type { ReactNode } from "react";

/*
 * 과정마다 붙는 작은 그림. 과정 격자에서 이름보다 먼저 눈에 들어와 과정을 빨리 찾게 한다.
 * 기술의 공식 로고는 쓰지 않는다: 고치거나 다시 그려 쓰는 것을 로고의 주인이 막고, 공식 로고가 있는 과정은 둘뿐이다.
 * 대신 그 기술에서 떠오르는 소재(자바의 커피잔, 스프링의 새싹)를 다른 아이콘과 같은 선으로 직접 그린다.
 * 과정을 색으로 나누지 않는다 (docs/design.md). 모양만 다르고 색은 놓인 자리의 글자색을 따른다.
 */

const cup = (
  <>
    <path d="M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
    <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
    <path d="M9 4c0 1.2 1 1.4 1 2.6" />
    <path d="M12.5 4c0 1.2 1 1.4 1 2.6" />
  </>
);

const sprout = (
  <>
    <path d="M12 20v-9" />
    <path d="M12 15c-4 0-6-2-6-6 4 0 6 2 6 6z" />
    <path d="M12 11c0-3.5 2-5.5 6-5.5 0 3.5-2 5.5-6 5.5z" />
  </>
);

/** 객체와 테이블을 잇는다 */
const mapping = (
  <>
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
    <path d="M13 16.5h7" />
    <path d="M11 7.5h3.5a2 2 0 0 1 2 2V13" />
  </>
);

const cylinder = (
  <>
    <ellipse cx="12" cy="6" rx="7" ry="3" />
    <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
    <path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
  </>
);

/** 서로 다른 모양의 부품 */
const shapes = (
  <>
    <path d="M12 4l4 6.5H8z" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <circle cx="17" cy="16.75" r="3.25" />
  </>
);

const globe = (
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M4 12h16" />
    <path d="M12 4c2.7 2.4 2.7 13.6 0 16" />
    <path d="M12 4c-2.7 2.4-2.7 13.6 0 16" />
  </>
);

const chip = (
  <>
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3" />
  </>
);

const tree = (
  <>
    <circle cx="12" cy="5.5" r="2" />
    <circle cx="6" cy="18.5" r="2" />
    <circle cx="18" cy="18.5" r="2" />
    <path d="M12 7.5V12M6 16.5V12h12v4.5" />
  </>
);

const layers = (
  <>
    <path d="M12 4l8 4-8 4-8-4z" />
    <path d="M4 12l8 4 8-4" />
    <path d="M4 16l8 4 8-4" />
  </>
);

const shield = (
  <>
    <path d="M12 4l7 2.5V12c0 4-3 7-7 8-4-1-7-4-7-8V6.5z" />
    <path d="M9 12l2.2 2.2L15 10.5" />
  </>
);

const book = (
  <>
    <path d="M12 7v13" />
    <path d="M12 7c-1.5-1.5-4-2-7-2v13c3 0 5.5.5 7 2" />
    <path d="M12 7c1.5-1.5 4-2 7-2v13c-3 0-5.5.5-7 2" />
  </>
);

/** 과정 이름에 든 말로 그림을 고른다. 위에서부터 먼저 맞는 것을 쓴다 ("객체지향 설계와 패턴"이 "설계"보다 먼저 걸리게) */
const BY_WORD: [RegExp, ReactNode][] = [
  [/자바|java/i, cup],
  [/스프링|spring/i, sprout],
  [/jpa/i, mapping],
  [/db|데이터베이스/i, cylinder],
  [/객체지향/, shapes],
  [/네트워크/, globe],
  [/운영체제/, chip],
  [/자료구조|알고리즘/, tree],
  [/설계|아키텍처/, layers],
  [/테스트/, shield],
];

export function UnitIcon({ unit, size = 18 }: { unit: string; size?: number }) {
  const shape = BY_WORD.find(([word]) => word.test(unit))?.[1] ?? book;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shape}
    </svg>
  );
}
