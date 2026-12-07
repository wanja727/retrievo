"use client";

import { useState } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import { LoadError } from "@/components/ui/LoadError";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { api, type QuestionCard } from "@/lib/api";
import { buildDeck, inUnit, unitsOf } from "@/lib/cards";
import { useRemote } from "@/lib/useRemote";
import { TopBar } from "../cards/parts";
import { ExplainFlow } from "../check/ExplainFlow";
import { LessonPeek } from "../check/LessonPeek";

const fetchCards = () => api.cards();

/** 한 번에 답할 질문 수. 말로 답하고 채점을 기다리는 데 질문 하나에 1~2분이 걸려서 카드 복습보다 훨씬 적다 */
const SIZES: readonly number[] = [3, 5, 10];

/**
 * 면접 대비 연습 (docs/roadmap.md "면접 대비", 2026-12-07). 배운 핵심 질문에 말이나 글로 답하고 모델이 포인트별로 채점한다.
 * 매일 복습의 확인이던 것을 떼어 왔다: 복습은 빈칸 채우기로 빠르게 확인하고, 문장으로 말해 보는 연습은 하고 싶을 때 여기서 한다.
 *
 * - 연습이다. 복습이 오늘 예정된 질문에 답해도 일정은 바뀌지 않는다 (practice로 보낸다)
 * - 질문은 카드 복습과 같은 목록(배운 질문)에서 고른다. 복습에서 놓친 적이 있는 질문이 먼저 들어간다
 * - 채점 횟수는 요금제의 하루 한도를 따른다. 다 쓰면 ExplainFlow가 스스로 체크하기로 넘긴다
 */
export function InterviewSession() {
  const [load, retry] = useRemote(fetchCards);
  const [deck, setDeck] = useState<QuestionCard[] | null>(null);
  const [index, setIndex] = useState(0);
  /** 질문마다 통과했는지. 아직 답하지 않은 자리는 비어 있다 */
  const [passed, setPassed] = useState<boolean[]>([]);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  if (load.status === "error") {
    return <LoadError what="질문을" message={load.message} onRetry={retry} />;
  }
  if (load.data.length === 0) {
    return <Empty />;
  }
  if (!deck) {
    return (
      <Setup
        cards={load.data}
        onStart={(cards) => {
          setDeck(cards);
          setIndex(0);
          setPassed([]);
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  if (index >= deck.length) {
    return <Done deck={deck} passed={passed} onRestart={() => setDeck(null)} />;
  }

  const card = deck[index];
  const last = index === deck.length - 1;
  return (
    <ExplainFlow
      key={index}
      item={card}
      practice
      context={`${card.unit}, ${card.lessonTitle}`}
      topBar={<TopBar title={`면접 대비 ${index + 1} / ${deck.length}`} current={index} total={deck.length} />}
      nextLabel={last ? "마치기" : "다음 질문"}
      onAnswered={(result) =>
        setPassed((all) => {
          const next = [...all];
          next[index] = result.passed;
          return next;
        })
      }
      onNext={() => {
        setIndex(index + 1);
        window.scrollTo(0, 0);
      }}
    />
  );
}

function Empty() {
  return (
    <main className="app-frame">
      <TopBar title="면접 대비" />
      <div className="px-6 pt-16">
        <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.6px]">아직 답해 볼 질문이 없어요</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          레슨을 배우면 그 레슨의 핵심 질문으로 연습할 수 있어요. 먼저 레슨을 하나 배워 보세요.
        </p>
      </div>
      <BottomActions>
        <PrimaryButton href="/lessons">레슨 고르기</PrimaryButton>
      </BottomActions>
    </main>
  );
}

const chip = (on: boolean) =>
  `inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] ${
    on ? "border-accent bg-accent/15 font-semibold text-accent-ink" : "tile font-medium"
  }`;

/** 시작 전: 과정과 질문 수를 고른다. 고르지 않아도 바로 시작할 수 있게 전체와 가장 적은 수가 골라져 있다 */
function Setup({ cards, onStart }: { cards: QuestionCard[]; onStart: (deck: QuestionCard[]) => void }) {
  const units = unitsOf(cards);
  const [unit, setUnit] = useState<string | null>(null);
  const [wanted, setWanted] = useState(SIZES[0]);

  const pool = inUnit(cards, unit);
  const sizes = SIZES.filter((n) => n <= pool.length);
  // 과정을 바꿔 질문이 줄면 고른 수가 맞지 않을 수 있다. 그때는 고를 수 있는 가장 큰 수, 그것도 없으면 전부다
  const count = sizes.includes(wanted) ? wanted : (sizes.at(-1) ?? pool.length);
  const weak = pool.filter((c) => c.weak).length;

  return (
    <main className="app-frame">
      <TopBar title="면접 대비" />
      <div className="fade-up px-6 pt-8 pb-6">
        <h1 className="text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">배운 질문에 면접처럼 답해 봐요</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          질문을 보고 말이나 글로 답하면, 답에 들어 있어야 하는 것을 말했는지 AI가 하나씩 짚어 줘요.
        </p>

        {units.length > 1 && (
          <section className="mt-8" aria-labelledby="interview-unit-title">
            <h2 id="interview-unit-title" className="text-[13px] font-medium text-soft">
              어떤 과정을 볼까요?
            </h2>
            <div role="radiogroup" aria-labelledby="interview-unit-title" className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" role="radio" aria-checked={unit === null} onClick={() => setUnit(null)} className={chip(unit === null)}>
                전체
                <span className="text-[13px] font-medium text-soft tabular-nums">{cards.length}</span>
              </button>
              {units.map((u) => (
                <button
                  key={u.unit}
                  type="button"
                  role="radio"
                  aria-checked={unit === u.unit}
                  onClick={() => setUnit(u.unit)}
                  className={chip(unit === u.unit)}
                >
                  {u.unit}
                  <span className="text-[13px] font-medium text-soft tabular-nums">{u.count}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {sizes.length > 1 && (
          <section className="mt-7" aria-labelledby="interview-size-title">
            <h2 id="interview-size-title" className="text-[13px] font-medium text-soft">
              몇 개 답해 볼까요?
            </h2>
            <div role="radiogroup" aria-labelledby="interview-size-title" className="mt-2.5 flex flex-wrap gap-2">
              {sizes.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={count === n} onClick={() => setWanted(n)} className={chip(count === n)}>
                  {n}개
                </button>
              ))}
            </div>
          </section>
        )}

        <p className="mt-7 text-[13px] leading-relaxed text-soft">
          {weak > 0 && `복습에서 놓친 적이 있는 질문 ${weak}개를 먼저 넣어요. `}
          면접 대비는 연습이에요. 다음 복습 날은 바뀌지 않아요. 오늘 쓸 수 있는 AI 채점을 다 쓰면 답을 보고 스스로 체크해요.
        </p>
      </div>
      <BottomActions>
        <PrimaryButton onClick={() => onStart(buildDeck(cards, unit, count))}>
          {count}개 시작하기
          <ArrowRightIcon />
        </PrimaryButton>
        <KeyHint>Enter로 시작해요.</KeyHint>
      </BottomActions>
    </main>
  );
}

/** 다 답한 뒤: 몇 개에 답했고 몇 개에서 빠진 것이 있었는지. 빠진 질문은 눌러서 레슨의 그 부분을 다시 읽을 수 있다 */
function Done({ deck, passed, onRestart }: { deck: QuestionCard[]; passed: boolean[]; onRestart: () => void }) {
  const [peek, setPeek] = useState<QuestionCard | null>(null);
  const missed = deck.filter((_, i) => passed[i] !== true);
  const good = deck.length - missed.length;

  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-16 pb-6">
        <div className="text-[13px] text-muted">답해 본 질문</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[88px] leading-[0.95] font-semibold tracking-[-5px]">{deck.length}</span>
          <span className="text-[17px] text-soft">
            개, {missed.length > 0 ? `${missed.length}개에서 빠진 것이 있었어요` : "모두 빠짐없이 답했어요"}
          </span>
        </div>
        <div role="img" aria-label={`${deck.length}개 가운데 ${good}개를 빠짐없이 답했어요`} className="mt-6 flex h-2 gap-[3px]">
          {good > 0 && <span className="bar-fill min-w-2 basis-0 rounded-full" style={{ flexGrow: good }} />}
          {missed.length > 0 && <span className="min-w-2 basis-0 rounded-full bg-line-strong" style={{ flexGrow: missed.length }} />}
        </div>

        {missed.length > 0 && (
          <section className="mt-8" aria-labelledby="interview-missed-title">
            <h2 id="interview-missed-title" className="px-1 text-[13px] font-medium text-soft">
              빠진 것이 있던 질문
            </h2>
            <ul className="mt-2 flex flex-col gap-2">
              {missed.map((c) => (
                <li key={c.coreQuestionId}>
                  <button type="button" onClick={() => setPeek(c)} className="card flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] leading-snug font-medium tracking-[-0.2px]">{c.text}</span>
                      <span className="mt-1 block text-[13px] text-soft">{c.lessonTitle}, 눌러서 다시 읽기</span>
                    </span>
                    <ArrowRightIcon size={16} className="shrink-0 text-faint" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-6 text-[15px] leading-relaxed text-muted">면접 대비는 연습으로만 남아요. 다음 복습 날은 그대로예요.</p>
      </div>
      <BottomActions>
        <PrimaryButton href="/">오늘로 돌아가기</PrimaryButton>
        <TextButton onClick={onRestart}>다른 질문 더 답해 보기</TextButton>
      </BottomActions>

      {peek && (
        <LessonPeek lessonKey={peek.lessonKey} lessonTitle={peek.lessonTitle} anchor={peek.anchor} onClose={() => setPeek(null)} />
      )}
    </main>
  );
}
