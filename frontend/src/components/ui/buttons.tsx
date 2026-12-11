"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { keyTarget, useKeydown } from "@/lib/shortcuts";

type Common = { children: ReactNode; className?: string };
/** enter: 주 버튼 대신 이 버튼이 Enter를 받는다 (BottomActions) */
type Text = { enter?: boolean };
type AsLink = Common & { href: string; onClick?: never; disabled?: never; type?: never };
type AsButton = Common & { href?: never; onClick?: () => void; disabled?: boolean; type?: "button" | "submit" };

const primary =
  "flex h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100";

/** 화면 아래의 테마 색 알약 버튼. 화면마다 하나만 둔다 */
export function PrimaryButton(props: AsLink | AsButton) {
  const tone = props.disabled ? "bg-line-strong text-soft" : "btn-primary text-white";
  const cls = `${primary} ${tone} ${props.className ?? ""}`;
  if (props.href !== undefined) {
    return (
      <Link href={props.href} className={cls} data-primary>
        {props.children}
      </Link>
    );
  }
  return (
    <button type={props.type ?? "button"} onClick={props.onClick} disabled={props.disabled} className={cls} data-primary>
      {props.children}
    </button>
  );
}

/** 알약 버튼 아래의 보조 텍스트 버튼 */
export function TextButton(props: (AsLink | AsButton) & Text) {
  const cls = `flex h-11 w-full items-center justify-center text-[15px] font-medium text-muted ${props.className ?? ""}`;
  if (props.href !== undefined) {
    return (
      <Link href={props.href} className={cls} data-enter={props.enter || undefined}>
        {props.children}
      </Link>
    );
  }
  return (
    <button
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled}
      className={cls}
      data-enter={props.enter || undefined}
    >
      {props.children}
    </button>
  );
}

/**
 * 화면 아래에 붙는 버튼 영역. 내용이 길어도 버튼은 늘 보인다.
 *
 * Enter를 누르면 이 영역의 주 버튼(data-primary)을 누른 것과 같다. 문제를 풀 때 제출과 다음이 Enter 하나로 이어진다.
 * - 주 버튼이 "다음"이 아닌 화면(놓친 질문의 결과: 주 버튼은 "이 부분 다시 읽기")은 다음으로 가는 TextButton에 enter를 준다.
 *   Enter는 늘 앞으로 가는 키여야 해서다
 * - 글을 적는 칸에서는 Enter가 줄바꿈이라 Ctrl+Enter(맥은 ⌘+Enter)일 때만 누른다
 * - 다른 버튼이나 링크에 초점이 있으면 Enter는 그 버튼의 것이다. 보기에 초점이 있을 때는 제출로 쓴다
 * - 결제처럼 실수로 눌리면 안 되는 주 버튼이 있는 화면은 enter={false}로 끈다
 */
export function BottomActions({ children, enter = true }: { children: ReactNode; enter?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useKeydown((e) => {
    if (!enter || (e.code !== "Enter" && e.code !== "NumpadEnter") || e.altKey || e.shiftKey) return;
    const where = keyTarget(e.target);
    const withCtrl = e.ctrlKey || e.metaKey;
    if (where === "control" || (where === "typing") !== withCtrl) return;
    const button =
      ref.current?.querySelector<HTMLElement>("[data-enter]:not(:disabled)") ??
      ref.current?.querySelector<HTMLElement>("[data-primary]:not(:disabled)");
    if (!button) return;
    e.preventDefault();
    button.click();
  });
  return (
    <div ref={ref} className="bottom-bar sticky bottom-0 mt-auto flex flex-col gap-1 px-6 pt-4 pb-6">
      {children}
    </div>
  );
}
