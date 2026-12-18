"use client";

import { CodeBlock, type LineMark } from "@/components/ui/CodeBlock";
import { CheckIcon } from "@/components/ui/icons";
import type { QuestionView } from "@/lib/api";
import { formatLines, parseLines } from "@/lib/grading";

export interface Reviewed {
  /** 정답 (보기 번호, O/X, 줄 번호들) */
  answer: string;
  correct: boolean;
}

/** 다시 보는 보기 하나의 표시: 정답은 민트, 내가 고른 틀린 답은 산호. 색만으로 가르지 않게 글도 붙인다 */
function ReviewTag({ answer, mine }: { answer: boolean; mine: boolean }) {
  if (!answer && !mine) return null;
  return (
    <span className={`shrink-0 text-[13px] font-semibold ${answer ? "text-ok-ink" : "text-wrong-ink"}`}>
      {answer ? (mine ? "정답, 내 답" : "정답") : "내 답"}
    </span>
  );
}

function reviewTone(answer: boolean, mine: boolean): string {
  return answer ? "border-ok bg-ok-soft" : mine ? "border-wrong bg-wrong-soft" : "border-line";
}

/** 문제 위에 보이는 핵심 질문. 무엇을 떠올려서 푸는 문제인지 알린다 */
function CoreQuestionLine({ text }: { text: string }) {
  return (
    <p className="mx-6 mt-2 text-[15px] leading-relaxed text-sub">
      <span className="mr-2 text-[13px] font-medium text-accent-ink">핵심 질문</span>
      {text}
    </p>
  );
}

/**
 * 해설 화면에서 돌아와 다시 보는 문제 (2026-12-17). 푸는 화면과 같은 자리에 같은 순서로 보인다.
 * 다시 고를 수는 없다: 이미 채점한 답이다
 */
function Review({
  question: q,
  context,
  coreQuestion,
  order,
  mine,
  reviewed,
}: {
  question: QuestionView;
  context: string;
  coreQuestion?: string;
  order: number[];
  mine: string;
  reviewed: Reviewed;
}) {
  const choices = q.choices ?? [];
  return (
    <div className="fade-up pb-4">
      <div className="px-6 pt-8 text-[13px] text-muted">{context}</div>
      {coreQuestion && <CoreQuestionLine text={coreQuestion} />}
      <h1 className="mx-6 mt-2.5 text-[17px] leading-normal font-semibold tracking-[-0.4px]">{q.body}</h1>

      {q.type === "LINE_PICK" && q.code ? (
        <div className="mx-6 mt-5">
          <CodeBlock
            code={q.code}
            marks={{
              ...Object.fromEntries(parseLines(mine).map((n) => [n, "wrong" as LineMark])),
              ...Object.fromEntries(parseLines(reviewed.answer).map((n) => [n, "answer" as LineMark])),
            }}
          />
          <div className="mt-2 flex gap-4 text-[13px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 bg-ok" />
              정답 줄
            </span>
            {!reviewed.correct && (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-0.5 bg-wrong" />내가 고른 줄
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          {q.code && q.type !== "OX" && (
            <div className="mx-6 mt-5">
              <CodeBlock code={q.code} />
            </div>
          )}
          {q.type === "OX" ? (
            <ul aria-label="O 또는 X" className="mx-6 mt-6 grid grid-cols-2 gap-2">
              {(["O", "X"] as const).map((value) => {
                const isAnswer = reviewed.answer.toUpperCase() === value;
                const isMine = mine.toUpperCase() === value;
                return (
                  <li
                    key={value}
                    className={`flex h-28 flex-col items-center justify-center gap-1 rounded-2xl border ${reviewTone(isAnswer, isMine)}`}
                  >
                    <span className="text-5xl font-semibold">{value}</span>
                    <ReviewTag answer={isAnswer} mine={isMine} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul aria-label="보기" className="mx-6 mt-4 flex flex-col gap-2">
              {order.map((original, i) => {
                const value = String(original + 1);
                const isAnswer = reviewed.answer === value;
                const isMine = mine === value;
                return (
                  <li
                    key={value}
                    className={`flex min-h-[58px] items-center gap-3.5 rounded-2xl border px-4 py-3 text-[15px] font-medium ${reviewTone(isAnswer, isMine)}`}
                  >
                    <span className="w-3.5 text-[13px] font-semibold text-faint">{i + 1}</span>
                    <span className="flex-1">{choices[original]}</span>
                    <ReviewTag answer={isAnswer} mine={isMine} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export function ChooseStep({
  question: q,
  context,
  coreQuestion,
  order,
  selected,
  onSelect,
  reviewed,
}: {
  question: QuestionView;
  /** 보기를 보여 줄 순서 (원래 자리의 번호). 문제를 열 때 한 번 정한다 */
  order: number[];
  /** 질문 위에 작게 보이는 맥락. 예: "JPA N+1 문제, 틀렸던 문제 다시" */
  context: string;
  /** 이 문제가 나온 핵심 질문. 복습의 적용 문제만 보인다 */
  coreQuestion?: string;
  selected: string | null;
  onSelect: (selected: string | null) => void;
  /** 답을 낸 뒤에 다시 보는 중. 보기는 누를 수 없고, 정답과 내 답을 표시한다 */
  reviewed?: Reviewed;
}) {
  if (reviewed) return <Review question={q} context={context} coreQuestion={coreQuestion} order={order} mine={selected ?? ""} reviewed={reviewed} />;
  return (
    <div className="pb-4">
      <div className="px-6 pt-8 text-[13px] text-muted">{context}</div>
      {coreQuestion && <CoreQuestionLine text={coreQuestion} />}
      <h1 className="mx-6 mt-2.5 text-[17px] leading-normal font-semibold tracking-[-0.4px]">{q.body}</h1>

      {q.type === "LINE_PICK" && q.code ? (
        <LinePick code={q.code} selected={selected} onSelect={onSelect} />
      ) : (
        <>
          {q.code && q.type !== "OX" && (
            <div className="mx-6 mt-5">
              <CodeBlock code={q.code} />
            </div>
          )}
          {q.type === "OX" ? (
            <OxChoice selected={selected} onSelect={onSelect} />
          ) : (
            <Choices choices={q.choices ?? []} order={order} selected={selected} onSelect={onSelect} />
          )}
        </>
      )}

    </div>
  );
}

function Choices({
  choices,
  order,
  selected,
  onSelect,
}: {
  choices: string[];
  order: number[];
  selected: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label="보기" className="mx-6 mt-4 flex flex-col gap-2">
      {order.map((original, i) => {
        // 숫자(1, 2, ...)는 보이는 자리에 붙인다. 누르는 키와 같다. 고른 값은 원래 번호로 보낸다
        const choice = choices[original];
        const value = String(original + 1);
        const on = selected === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onSelect(value)}
            className={`flex min-h-[58px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left text-[15px] ${
              on ? "border-accent bg-accent/15 font-semibold text-accent-ink" : "tile font-medium"
            }`}
          >
            <span className={`w-3.5 text-[13px] font-semibold ${on ? "text-accent" : "text-faint"}`}>{i + 1}</span>
            <span className="flex-1">{choice}</span>
            {on && <CheckIcon size={18} />}
          </button>
        );
      })}
    </div>
  );
}

function OxChoice({ selected, onSelect }: { selected: string | null; onSelect: (value: string) => void }) {
  return (
    <div role="radiogroup" aria-label="O 또는 X" className="mx-6 mt-6 grid grid-cols-2 gap-2">
      {(["O", "X"] as const).map((value) => {
        const on = selected === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={value === "O" ? "O, 맞다" : "X, 틀리다"}
            onClick={() => onSelect(value)}
            className={`h-28 rounded-2xl border text-5xl font-semibold ${
              on ? "border-accent bg-accent/15 text-accent-ink" : "tile"
            }`}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
}

function LinePick({
  code,
  selected,
  onSelect,
}: {
  code: string;
  selected: string | null;
  onSelect: (value: string | null) => void;
}) {
  const picked = parseLines(selected ?? "");
  const marks: Record<number, LineMark> = Object.fromEntries(picked.map((n) => [n, "picked" as const]));
  const toggle = (line: number) => {
    const set = new Set(picked);
    if (set.has(line)) set.delete(line);
    else set.add(line);
    onSelect(set.size ? formatLines(set) : null);
  };

  return (
    <div className="mx-6 mt-5">
      <CodeBlock code={code} marks={marks} onPickLine={toggle} />
      <div className="mt-2.5 flex justify-between text-[13px] text-muted">
        <span>줄을 눌러서 골라요. 여러 줄도 돼요</span>
        {picked.length > 0 && (
          <span>
            <b className="text-ink">{picked.join(", ")}번째 줄</b> 선택됨
          </span>
        )}
      </div>
    </div>
  );
}
