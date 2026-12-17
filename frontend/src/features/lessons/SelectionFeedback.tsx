"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FeedbackForm } from "@/components/ui/Feedback";
import { FeedbackIcon } from "@/components/ui/icons";
import { quoteOf } from "@/lib/feedback";

/** 고르는 손이 멈춘 뒤에 버튼을 띄운다. 끄는 동안 버튼이 따라다니지 않게 한다 */
const SETTLE_MS = 250;
/** 버튼의 대략의 너비. 화면 밖으로 나가지 않게 자리를 잡을 때 쓴다 */
const BUTTON_WIDTH = 132;

interface Picked {
  quote: string;
  /** 고른 글이 든 구역의 id (예: q2). 머리말처럼 구역 밖이면 없다 */
  section?: string;
  /** 구역의 이름. 그 구역의 제목 */
  sectionName?: string;
  /** 문서 기준의 자리 (스크롤해도 고른 글 아래에 붙어 있다) */
  top: number;
  left: number;
}

function read(): Picked | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  const common =
    range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  // 본문 안에서 고른 글만 받는다. 적는 칸에서 고른 글은 의견이 아니다
  if (!start || !common?.closest(".lesson-doc") || start.closest("input, textarea")) return null;
  const quote = quoteOf(selection.toString());
  if (!quote) return null;
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  const section = start.closest("section[id]");
  const center = rect.left + rect.width / 2;
  return {
    quote,
    section: section?.id,
    sectionName: section?.querySelector("h2")?.textContent?.trim() || undefined,
    top: rect.bottom + window.scrollY + 10,
    left: Math.min(Math.max(center - BUTTON_WIDTH / 2, 8), document.documentElement.clientWidth - BUTTON_WIDTH - 8) + window.scrollX,
  };
}

/** 폰에서 키보드가 올라오면 화면 아래에 붙인 패널이 키보드에 가린다. 보이는 영역의 아래 끝까지 올릴 높이를 잰다 */
function useKeyboardInset(on: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    const update = () => setInset(Math.max(0, window.innerHeight - view.height - view.offsetTop));
    update();
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, [on]);
  return on ? inset : 0;
}

/**
 * 레슨 본문에서 글을 끌어서 고르면 고른 글 아래에 "의견 보내기"가 뜬다 (2026-12-17).
 * 구역 아래의 버튼은 어느 문장인지를 글로 적어야 했다. 여기서는 고른 글이 의견에 인용으로 붙어서("고른 글"),
 * 작업을 받는 쪽이 콘텐츠 저장소에서 그 문장을 검색해 바로 찾는다.
 *
 * - 버튼은 고른 글의 아래에 둔다. 폰에서는 복사 메뉴가 고른 글의 위에 뜨기 때문이다
 * - 버튼을 누르는 순간 폰은 고른 것을 풀어 버린다. 그래서 띄울 때 고른 글을 적어 두고, 누르는 동안에는 풀린 것을 무시한다
 * - 적는 칸은 화면 아래에 붙는 낮은 패널이다. 뒤를 흐리게 하지 않아서 고른 문장을 보면서 적는다.
 *   구역의 버튼처럼 그 자리에서 펼치지 않는 이유: 문장 사이에 칸을 끼우면 본문이 밀려 읽던 자리를 잃는다
 * - 패널이 열린 동안 다른 글을 고르면 인용이 그 글로 바뀐다. 적던 글은 그대로다
 * - 로그인한 사람의 레슨 화면에만 둔다 (LessonScreen). 복습 중에 다시 읽는 본문에는 두지 않는다
 */
export function SelectionFeedback({ slug }: { slug: string }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  /** 패널에 인용한 글. 있으면 패널이 열려 있다 */
  const [quoted, setQuoted] = useState<Picked | null>(null);
  const pressing = useRef(false);
  const open = quoted !== null;
  const inset = useKeyboardInset(open);

  useEffect(() => {
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (pressing.current) return;
        const now = read();
        // 패널이 열려 있으면 새로 고른 글로 인용만 바꾼다. 고른 것이 풀렸다고 인용을 지우지 않는다 (적는 칸을 누르면 풀린다)
        if (open) {
          if (now) setQuoted(now);
        } else {
          setPicked(now);
        }
      }, SETTLE_MS);
    };
    document.addEventListener("selectionchange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", update);
    };
  }, [open]);

  // 보낸 뒤에는 고맙다는 말을 잠깐 보이고 닫는다
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => {
      setQuoted(null);
      setSent(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [sent]);

  if (quoted) {
    const close = () => {
      setQuoted(null);
      setSent(false);
      setPicked(null);
    };
    return createPortal(
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]"
        style={{ transform: inset ? `translateY(-${inset}px)` : undefined }}
      >
        <section
          aria-label="고른 글에 의견 보내기"
          className="fade-up pointer-events-auto w-full max-w-[560px] rounded-3xl border border-line-strong bg-white p-4 shadow-[0_8px_30px_rgba(43,39,64,0.18)]"
        >
          {!sent && (
            <div className="mb-3 flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-accent-ink">고른 글에 의견 보내기</div>
                <div className="mt-1 line-clamp-2 border-l-2 border-accent-line pl-2.5 text-[13px] leading-relaxed text-muted">
                  {quoted.quote}
                </div>
              </div>
            </div>
          )}
          <FeedbackForm
            target={{
              surface: "LESSON",
              lessonKey: slug,
              section: quoted.section,
              about: quoted.quote,
              context: { ...(quoted.sectionName ? { 구역: quoted.sectionName } : {}), "고른 글": quoted.quote },
            }}
            onClose={close}
            onSent={() => setSent(true)}
          />
        </section>
      </div>,
      document.body,
    );
  }
  if (!picked) return null;

  return createPortal(
    <button
      type="button"
      // 누르는 동안 고른 것이 풀려도 버튼을 거두지 않는다. 마우스에서는 고른 것이 풀리지 않게 한다
      onPointerDown={(e) => {
        pressing.current = true;
        if (e.pointerType === "mouse") e.preventDefault();
      }}
      onPointerCancel={() => {
        pressing.current = false;
      }}
      onClick={() => {
        pressing.current = false;
        setQuoted(picked);
        setPicked(null);
      }}
      style={{ top: picked.top, left: picked.left }}
      className="fade-up absolute z-20 flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 text-[13px] font-semibold whitespace-nowrap text-accent-ink shadow-[0_4px_14px_rgba(43,39,64,0.16)] active:bg-accent-soft"
    >
      <FeedbackIcon size={15} />
      의견 보내기
    </button>,
    document.body,
  );
}
