"use client";

import Link from "next/link";
import { useState } from "react";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "@/components/ui/icons";

export interface TryQuestion {
  /** 이 문제가 나온 레슨 */
  lesson: { title: string; href: string };
  title: string;
  /** 코드 위에 두는 상황 설명 */
  context: string;
  code: string;
  options: { value: string; label: string }[];
  answer: string;
  /** 해설. 레슨 자료의 글을 HTML로 바꾼 것이다 (lib/lessonText.ts의 inline) */
  explainHtml: string;
}

const LETTERS = "ABCDEFGH";

/**
 * 소개 화면 첫머리의 문제 하나. 서비스의 원칙(답을 내야 해설이 열린다)을 글로 설명하는 대신 그 자리에서 겪게 한다.
 * 문제와 해설은 레슨의 예측 문제를 그대로 쓴다 (app/page.tsx가 빌드 때 레슨 자료에서 꺼내 넘긴다).
 * 보기의 모양은 문제 풀이 화면(features/solve/ChooseStep.tsx)과 같다. 서버에 보내지 않고 기록도 남기지 않는다.
 */
export function TryCard({ question: q }: { question: TryQuestion }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const right = picked === q.answer;
  const answerLabel = q.options.find((o) => o.value === q.answer)?.label ?? q.answer;

  return (
    <section aria-labelledby="try-title" className="card px-5 pt-5 pb-5 sm:px-6 sm:pt-6 sm:pb-6">
      <p className="text-[13px] font-semibold text-accent-ink">{q.lesson.title}</p>
      <h2 id="try-title" className="mt-1.5 text-[18px] leading-normal font-semibold tracking-[-0.4px]">
        {q.title}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-sub">{q.context}</p>
      <div className="mt-4">
        <CodeBlock code={q.code} />
      </div>

      <div role="radiogroup" aria-label="보기" className="mt-3 grid grid-cols-2 gap-2">
        {q.options.map((o, i) => {
          const on = picked === o.value;
          const isAnswer = submitted && o.value === q.answer;
          const isMiss = submitted && on && !right;
          const tone = isAnswer
            ? "border-ok bg-ok-soft font-semibold text-ok-ink"
            : isMiss
              ? "border-wrong bg-wrong-soft font-semibold text-wrong-ink"
              : on
                ? "border-accent bg-accent/15 font-semibold text-accent-ink"
                : "tile font-medium";
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={submitted}
              onClick={() => setPicked(o.value)}
              className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 text-left text-[15px] transition-colors duration-150 ${tone}`}
            >
              <span className={`w-3.5 text-[13px] font-semibold ${on && !submitted ? "text-accent" : "text-faint"}`}>
                {isAnswer ? <CheckIcon className="text-ok" /> : isMiss ? <CloseIcon size={16} strokeWidth={2.4} className="text-wrong" /> : LETTERS[i]}
              </span>
              <span className="min-w-0 flex-1">{o.label}</span>
              {isAnswer && <span className="sr-only">정답</span>}
              {isMiss && <span className="sr-only">내가 고른 답</span>}
            </button>
          );
        })}
      </div>

      {submitted ? (
        <div role="status" className="fade-up mt-4">
          <div className={`rounded-2xl px-4 py-3.5 ${right ? "bg-ok-soft" : "bg-wrong-soft"}`}>
            <p className={`text-[15px] font-semibold ${right ? "text-ok-ink" : "text-wrong-ink"}`}>
              {right ? "맞았어요" : `정답은 ${answerLabel}이에요`}
            </p>
            <p
              className="mt-1.5 text-[15px] leading-relaxed text-ink-2 [&_code]:rounded-md [&_code]:bg-white/70 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px]"
              dangerouslySetInnerHTML={{ __html: q.explainHtml }}
            />
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-sub">
            {right ? "지금은 맞혔지만 며칠 뒤에도 떠오를지는 다른 문제예요. " : "틀린 예측이 더 오래 남으니 괜찮아요. "}
            Retrievo는 이 질문을 내일, 전과 다른 문제로 다시 물어요.
          </p>
          <Link
            href={q.lesson.href}
            className="btn-primary mt-4 flex h-12 w-full items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold text-white transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
          >
            레슨에서 이유 확인하기
            <ArrowRightIcon />
          </Link>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={picked === null}
            onClick={() => setSubmitted(true)}
            className={`mt-4 flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
              picked === null ? "bg-line-strong text-soft" : "btn-primary text-white"
            }`}
          >
            답 내기
          </button>
          <p className="mt-2.5 text-center text-[13px] text-soft">답을 내야 해설이 열려요. 모르면 감으로 골라도 돼요.</p>
        </>
      )}
    </section>
  );
}
