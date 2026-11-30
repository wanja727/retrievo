"use client";

import { useEffect, useRef } from "react";
import { asLessonSection, lessonPageUrl } from "@/lib/lessonProgress";
import { useIframeResync } from "@/lib/useIframeResync";

/**
 * 복습하다가 레슨의 한 구간을 다시 읽는다. 복습 화면 위에 덮어 띄워서, 닫으면 하던 자리로 돌아온다.
 * 레슨 화면으로 옮겨 가면 복습의 진행이 사라지기 때문이다. 본문은 레슨 사이트의 페이지를 그 질문의 구간에서 연다.
 */
export function LessonPeek({
  lessonKey,
  lessonTitle,
  anchor,
  onClose,
}: {
  lessonKey: string;
  lessonTitle: string;
  /** 레슨 페이지에서 그 질문의 구간 id (예: q2) */
  anchor: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  useIframeResync(frameRef);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${lessonTitle} 다시 읽기`}
      className="fade-up fixed inset-0 z-50 flex flex-col bg-white"
    >
      <iframe
        ref={frameRef}
        src={lessonPageUrl(lessonKey, true, asLessonSection(anchor))}
        title={`${lessonTitle} 레슨 본문`}
        className="min-h-0 w-full flex-1 border-0 bg-white"
      />
      <div className="bottom-bar shrink-0 px-6 pt-3 pb-5">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="btn-primary mx-auto flex h-14 w-full max-w-[382px] items-center justify-center rounded-full text-[17px] font-semibold text-white transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
        >
          복습으로 돌아가기
        </button>
      </div>
    </div>
  );
}
