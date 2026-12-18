import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, strokeWidth = 1.8, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...rest,
  };
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...base({ size: 16, strokeWidth: 2, ...props })}>
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg {...base({ size: 16, strokeWidth: 2, ...props })}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...base({ size: 16, strokeWidth: 2.6, ...props })}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <svg {...base({ size: 15, ...props })}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}

/** 새 탭에서 열기 */
export function ExternalIcon(props: IconProps) {
  return (
    <svg {...base({ size: 18, ...props })}>
      <path d="M14 5h5v5" />
      <path d="M19 5l-8 8" />
      <path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

/** 찾아보기 */
export function SearchIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

/** 카드 복습: 겹쳐 놓은 카드 두 장 */
export function CardsIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="8" width="13" height="12" rx="2.5" />
      <path d="M8 4.5h9.5A2.5 2.5 0 0 1 20 7v9" />
    </svg>
  );
}

/** 다시 볼 카드 표시: 책갈피. on이면 속을 채운다 */
export function BookmarkIcon({ on = false, ...props }: IconProps & { on?: boolean }) {
  return (
    <svg {...base(props)} fill={on ? "currentColor" : "none"}>
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
    </svg>
  );
}

/** 의견 보내기: 글줄이 든 말풍선 */
export function FeedbackIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-7.5L7 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z" />
      <path d="M8 9.5h8" />
      <path d="M8 12.8h5" />
    </svg>
  );
}
