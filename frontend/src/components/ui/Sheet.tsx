"use client";

import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * 화면 아래에서 올라오는 시트. 넓은 화면에서는 가운데의 카드다. 첫 사용 안내와 하루 학습량 고르기가 쓴다.
 * 열리면 시트로 포커스를 옮기고, Tab은 시트 안에서만 돌고, Esc나 바깥을 누르면 닫는다. 닫으면 연 버튼으로 포커스를 돌려준다
 */
export function Sheet({
  labelledBy,
  onClose,
  children,
}: {
  /** 시트의 제목 요소 id */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === dialog.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !dialog.current.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  });

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-20 mx-auto flex max-w-[430px] flex-col justify-end lg:max-w-none lg:items-center lg:justify-center">
      <div className="absolute inset-0 bg-[#2b2740]/25" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="fade-up relative rounded-t-3xl bg-white px-6 pt-3 pb-7 outline-none lg:w-[480px] lg:rounded-3xl lg:pt-7"
      >
        <div className="mx-auto mb-5 h-1 w-9 rounded-full bg-line-strong lg:hidden" />
        {children}
      </div>
    </div>
  );
}
