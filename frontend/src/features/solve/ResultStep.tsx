import { Fragment } from "react";
import { CodeBlock, type LineMark } from "@/components/ui/CodeBlock";
import { RecordUp } from "@/components/ui/Record";
import type { QuestionView, SubmissionResult } from "@/lib/api";
import { type Inline, parseExplanation } from "@/lib/explanation";
import { describeAnswer, parseLines } from "@/lib/grading";

function Inlines({ inlines }: { inlines: Inline[] }) {
  return inlines.map((t, i) => {
    const node =
      t.kind === "code" ? (
        <code className="rounded-md bg-code px-1.5 py-0.5 font-mono text-[13px] text-ink [overflow-wrap:anywhere]">
          {t.text}
        </code>
      ) : (
        t.text
      );
    return t.strong ? (
      <strong key={i} className="font-semibold text-ink">
        {node}
      </strong>
    ) : (
      <Fragment key={i}>{node}</Fragment>
    );
  });
}

function Explanation({ source }: { source: string }) {
  return (
    <div className="mt-2 space-y-3 text-[15px] leading-[1.7] text-ink-2">
      {parseExplanation(source).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>
            <Inlines inlines={b.inlines} />
          </p>
        ) : (
          <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-faint">
            {b.items.map((item, j) => (
              <li key={j}>
                <Inlines inlines={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

export function ResultStep({
  question: q,
  result,
  onReview,
}: {
  question: QuestionView;
  result: SubmissionResult;
  /** 문제의 글과 보기를 다시 본다. 이 화면에는 정답과 해설만 있다 */
  onReview: () => void;
}) {
  const answer = describeAnswer(q.type, result.answer, q.choices);
  const mine = describeAnswer(q.type, result.selected, q.choices);
  const big = answer.length <= 4;

  const marks: Record<number, LineMark> = {};
  if (q.type === "LINE_PICK") {
    for (const n of parseLines(result.selected)) marks[n] = "wrong";
    for (const n of parseLines(result.answer)) marks[n] = "answer";
  }

  return (
    <div className="fade-up pb-4">
      <div className="px-6 pt-7">
        <div className="flex items-center justify-between gap-3">
          <div
            className={`inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold ${
              result.correct ? "bg-ok-soft text-ok-ink" : "bg-wrong-soft text-wrong-ink"
            }`}
          >
            {result.correct ? "맞았어요" : "틀렸어요"}
          </div>
          <button
            type="button"
            onClick={onReview}
            className="-my-2 -mr-1 flex min-h-11 items-center px-1 text-[13px] font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-accent-ink active:text-accent-ink"
          >
            문제 다시 보기
          </button>
        </div>
        <div className="mt-4 text-[13px] text-muted">정답</div>
        <div className={`mt-1.5 flex gap-4 ${big ? "items-end" : "flex-col"}`}>
          <h1
            className={
              big
                ? "text-[88px] leading-[0.95] font-semibold tracking-[-5px]"
                : "text-[28px] leading-snug font-semibold tracking-[-0.8px]"
            }
          >
            {answer}
          </h1>
          <div className={`text-[15px] leading-relaxed text-muted ${big ? "pb-2" : ""}`}>
            내 답 {result.correct ? mine : <s className="text-faint">{mine}</s>}
            {/* 둘러보기는 답을 기록하지 않아 retrievals가 0이다. 그때는 세지 않는다 */}
            {result.retrievals > 0 && (
              <span className="mt-0.5 block text-soft">{result.retrievals.toLocaleString("ko-KR")}번째로 꺼낸 답</span>
            )}
          </div>
        </div>
      </div>

      {result.record && (
        <div className="mx-6 mt-6">
          <RecordUp before={result.record.before} after={result.record.after} />
        </div>
      )}

      <section className="mx-6 mt-7" aria-labelledby="explanation-title">
        <h2 id="explanation-title" className="text-[13px] font-medium text-soft">
          해설
        </h2>
        <Explanation source={result.explanation} />
        {q.type === "LINE_PICK" && q.code && (
          <div className="mt-5">
            <CodeBlock code={q.code} marks={marks} />
            <div className="mt-2 flex gap-4 text-[13px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-0.5 bg-ok" />
                정답 줄
              </span>
              {!result.correct && (
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-0.5 bg-wrong" />내가 고른 줄
                </span>
              )}
            </div>
          </div>
        )}
        {result.sourceUrl && (
          <a
            href={result.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-block text-[13px] font-medium text-soft underline underline-offset-2"
          >
            근거 보기
          </a>
        )}
      </section>
    </div>
  );
}
