import Link from "next/link";
import { Fragment } from "react";
import { FeedbackTopButton } from "@/components/ui/Feedback";
import { CloseIcon } from "@/components/ui/icons";

/** 위쪽 줄: 닫기와 제목. 넘기는 동안에는 진행 막대를 함께 보인다. 장수가 많아도 되게 칸으로 나누지 않고 이어진 막대로 그린다 */
export function TopBar({ title, current, total }: { title: string; current?: number; total?: number }) {
  return (
    <header className="shrink-0">
      <div className="grid h-14 grid-cols-[44px_1fr_44px] items-center px-3">
        <Link href="/" aria-label="닫기" className="flex size-11 items-center justify-center">
          <CloseIcon />
        </Link>
        <div className="text-center text-[13px] font-medium text-muted">{title}</div>
        {/* 카드나 질문을 보는 동안에만 놓인다 (FeedbackScope) */}
        <FeedbackTopButton />
      </div>
      {current !== undefined && total !== undefined && (
        <div
          role="progressbar"
          aria-label="진행"
          aria-valuenow={current}
          aria-valuemin={0}
          aria-valuemax={total}
          className="mx-6 h-1 overflow-hidden rounded-full bg-line-strong"
        >
          <div
            className="bar-fill h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${(current / total) * 100}%` }}
          />
        </div>
      )}
    </header>
  );
}

/** 포인트와 모범 답의 글. `코드`로 적은 곳만 코드 글꼴로 보이고 나머지는 글자 그대로다 */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((piece, i) =>
        i % 2 === 1 ? (
          <code key={i} className="rounded-md bg-code px-1 py-0.5 font-mono text-[0.88em] [overflow-wrap:anywhere]">
            {piece}
          </code>
        ) : (
          <Fragment key={i}>{piece}</Fragment>
        ),
      )}
    </>
  );
}
