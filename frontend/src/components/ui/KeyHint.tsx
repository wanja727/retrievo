"use client";

import type { ReactNode } from "react";
import { useShortcuts } from "@/lib/shortcuts";

/**
 * 버튼 아래의 키보드 안내. 마우스와 키보드를 쓰는 넓은 화면에서만 보인다 (globals.css의 .kbd-hint).
 * letters: 글자 키 단축키를 쓰는 화면이면 준다. 그때는 단축키를 끄고 켜는 버튼이 함께 보인다 (WCAG 2.1.4).
 * children은 단축키가 켜져 있을 때의 안내, off는 껐을 때의 안내(Enter는 꺼지지 않는다)
 */
export function KeyHint({ children, letters = false, off }: { children: ReactNode; letters?: boolean; off?: ReactNode }) {
  const shortcuts = useShortcuts();
  return (
    <p className="kbd-hint pt-2 text-center text-[13px] text-soft">
      {letters && shortcuts.off ? off : children}
      {letters && (
        <button
          type="button"
          onClick={shortcuts.toggle}
          className="relative ml-2 font-medium text-muted underline underline-offset-2 before:absolute before:-inset-2"
        >
          {shortcuts.off ? "글자 키 켜기" : "글자 키 끄기"}
        </button>
      )}
    </p>
  );
}
