"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LessonBody } from "@/features/lesson-body/LessonBody";
import type { LessonPageData } from "@/lib/lessonData";
import { asLessonSection } from "@/lib/lessonProgress";

/** 받은 본문은 닫았다 다시 열어도 다시 받지 않는다 */
const cache = new Map<string, Promise<LessonPageData>>();

function loadPage(key: string): Promise<LessonPageData> {
  let p = cache.get(key);
  if (!p) {
    // 본문 자료는 빌드 때 public/lesson-pages/에 적힌다 (scripts/lessons.mjs)
    p = fetch(`/lesson-pages/${encodeURIComponent(key)}.json`).then((r) => {
      if (!r.ok) throw new Error(`레슨 본문을 받지 못했다: ${r.status}`);
      return r.json() as Promise<LessonPageData>;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/**
 * 복습하다가 레슨의 한 구간을 다시 읽는다. 복습 화면 위에 덮어 띄워서, 닫으면 하던 자리로 돌아온다.
 * 레슨 화면으로 옮겨 가면 복습의 진행이 사라지기 때문이다. 본문은 레슨 화면과 같은 컴포넌트로 그리고 그 질문의 구간에서 연다.
 * 본문 안의 다른 페이지 링크는 새 탭으로 연다. 이 창에서 열면 복습의 진행이 사라진다.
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ key: string; page: LessonPageData | null; failed: boolean }>({ key: "", page: null, failed: false });
  const page = state.key === lessonKey ? state.page : null;
  const failed = state.key === lessonKey && state.failed;

  useEffect(() => {
    let alive = true;
    loadPage(lessonKey).then(
      (p) => alive && setState({ key: lessonKey, page: p, failed: false }),
      () => alive && setState({ key: lessonKey, page: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [lessonKey]);

  // 본문이 그려지면 그 질문의 구간으로 간다
  useEffect(() => {
    if (!page) return;
    const at = asLessonSection(anchor);
    const target = at ? scrollRef.current?.querySelector<HTMLElement>(`#${at}`) : null;
    target?.scrollIntoView();
  }, [page, anchor]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const a = (e.target as Element).closest?.("a[href]");
    if (!(a instanceof HTMLAnchorElement)) return;
    const href = a.getAttribute("href") ?? "";
    if (href.startsWith("#")) {
      // 본문 안의 #링크: 복습 화면의 주소는 그대로 두고 이 창 안에서만 옮긴다
      e.preventDefault();
      scrollRef.current?.querySelector<HTMLElement>(`#${CSS.escape(decodeURIComponent(href.slice(1)))}`)?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    a.target = "_blank";
    a.rel = "noopener";
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${lessonTitle} 다시 읽기`}
      className="fade-up fixed inset-0 z-50 flex flex-col bg-white"
    >
      <div ref={scrollRef} onClick={onClick} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white">
        {page ? (
          <LessonBody slug={lessonKey} page={page} />
        ) : (
          <p className="px-6 pt-24 text-center text-[15px] text-muted" aria-live="polite">
            {failed ? "레슨 본문을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." : "레슨 본문을 불러오는 중이에요."}
          </p>
        )}
      </div>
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
