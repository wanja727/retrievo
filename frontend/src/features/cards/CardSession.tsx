"use client";

import { useState } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import { LoadError } from "@/components/ui/LoadError";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { api, type QuestionCard } from "@/lib/api";
import { recallLines } from "@/lib/blanks";
import {
  back,
  buildDeck,
  flip,
  hazyCards,
  inCollection,
  inUnit,
  isFinished,
  mark,
  recentLessons,
  sizeChoices,
  splitPoint,
  startRun,
  unitsOf,
  type CardRun,
  type Collection,
  type DeckSize,
  type Mark,
} from "@/lib/cards";
import { digitOf, keyTarget, plainKey, useKeydown, useShortcuts } from "@/lib/shortcuts";
import { useRemote } from "@/lib/useRemote";
import { LessonPeek } from "../check/LessonPeek";
import { Inline, TopBar } from "./parts";

const fetchCards = () => api.cards();

/**
 * 카드 복습 (docs/roadmap.md "카드 복습"). 배운 핵심 질문을 한 장씩 넘기며 짧은 시간에 다시 꺼내 본다.
 * 면접 전날이나 이동 중에, 채점을 기다리지 않고 훑는 용도다.
 *
 * - 앞면에는 질문만 있다. 답을 떠올린 뒤 눌러야 뒷면(포인트와 모범 답)이 보인다. 답을 먼저 보여 주면 읽기일 뿐 꺼내기가 아니다
 * - 뒷면을 본 뒤 "기억났어요"나 "가물가물해요"로 스스로 표시한다
 * - 모든 카드를 뒤집는 카드로 낸다 (2026-12-11). 빈칸 채우기는 매일 복습이 맡고, 카드는 단서 없이 앞면의 질문만 보고 답을 떠올리는 연습을 맡는다.
 *   뒷면에는 빈칸 문장(card.blanks)의 줄을 빈칸 없이 보인다. 빈칸 문장이 없는 질문은 채점용 포인트를 보인다
 * - 표시는 이 화면 안에서만 쓴다. 서버에 보내지 않고 복습 일정도 바꾸지 않는다: 스스로 매긴 표시는 채점보다 후하다
 * - 다 넘기면 몇 장을 봤고 몇 장이 가물가물했는지 보여 주고, 가물가물한 카드만 다시 볼 수 있다
 */
export function CardSession() {
  const [load, retry] = useRemote(fetchCards);
  /** 지금 넘기고 있는 묶음. 고르는 화면에서는 null */
  const [deck, setDeck] = useState<QuestionCard[] | null>(null);
  const [run, setRun] = useState<CardRun>(startRun);
  /** 가물가물한 카드만 다시 보는 바퀴인지 */
  const [again, setAgain] = useState(false);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  if (load.status === "error") {
    return <LoadError what="카드를" message={load.message} onRetry={retry} />;
  }

  const begin = (cards: QuestionCard[], isAgain: boolean) => {
    setDeck(cards);
    setRun(startRun());
    setAgain(isAgain);
    window.scrollTo(0, 0);
  };

  if (load.data.length === 0) {
    return <Empty />;
  }
  if (!deck) {
    return <Setup cards={load.data} onStart={(cards) => begin(cards, false)} />;
  }
  if (isFinished(run, deck.length)) {
    const hazy = hazyCards(deck, run);
    return (
      <Done
        total={deck.length}
        hazy={hazy}
        again={again}
        // 다시 볼 때는 방금 본 순서 그대로 두지 않고 섞는다
        onAgain={() => begin(buildDeck(hazy, null, null), true)}
        onRestart={() => setDeck(null)}
      />
    );
  }
  const card = deck[run.index];
  return (
    <Flip
      key={`${again}-${run.index}`}
      card={card}
      // 빈칸 문장을 적어 둔 질문은 뒷면에 그 줄을 보인다: 매일 복습의 빈칸과 답이 한 벌이다
      points={recallLines(card) ?? card.points}
      index={run.index}
      total={deck.length}
      flipped={run.flipped}
      again={again}
      onFlip={() => setRun(flip)}
      onMark={(value) => {
        setRun((r) => mark(r, value));
        window.scrollTo(0, 0);
      }}
      onBack={() => setRun(back)}
    />
  );
}

function Empty() {
  return (
    <main className="app-frame">
      <TopBar title="카드 복습" />
      <div className="px-6 pt-16">
        <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.6px]">아직 카드로 볼 질문이 없어요</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          레슨을 배우면 그 레슨의 핵심 질문이 카드가 돼요. 먼저 레슨을 하나 배워 보세요.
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

/** 주소로 모음을 골라 들어온 경우 (/cards?deck=missed). 오늘 화면의 "자주 놓치는 질문"이 이렇게 보낸다 */
function collectionFromUrl(): Collection {
  const deck = new URLSearchParams(window.location.search).get("deck");
  return deck === "missed" || deck === "recent" ? deck : "all";
}

/**
 * 시작 전: 모음, 과정, 장수를 고른다. 고르지 않아도 바로 시작할 수 있게 전체와 가장 적은 장수가 골라져 있다.
 * 모음(2026-12-13): "최근에 놓친 질문"과 "최근에 배운 레슨"은 한 번 눌러 고른다. 카드가 없는 모음은 보이지 않고,
 * 배운 레슨이 적어 "최근에 배운 레슨"이 전체와 같을 때도 보이지 않는다. 과정은 전체를 볼 때만 고른다
 */
function Setup({ cards, onStart }: { cards: QuestionCard[]; onStart: (deck: QuestionCard[]) => void }) {
  const units = unitsOf(cards);
  const missed = inCollection(cards, "missed");
  const recent = inCollection(cards, "recent");
  const collections: { key: Collection; label: string; count: number }[] = [
    { key: "all" as const, label: "배운 것 전체", count: cards.length },
    { key: "missed" as const, label: "최근에 놓친 질문", count: missed.length },
    { key: "recent" as const, label: "최근에 배운 레슨", count: recent.length },
  ].filter((c) => c.key === "all" || (c.count > 0 && (c.key !== "recent" || c.count < cards.length)));

  const [chosen, setChosen] = useState<Collection>(collectionFromUrl);
  const [unit, setUnit] = useState<string | null>(null);
  const [wanted, setWanted] = useState<DeckSize>(() => sizeChoices(cards.length)[0] ?? null);

  // 주소로 고른 모음에 카드가 없으면 전체다
  const collection = collections.some((c) => c.key === chosen) ? chosen : "all";
  const pool = collection === "all" ? inUnit(cards, unit) : inCollection(cards, collection);
  const sizes = sizeChoices(pool.length);
  // 과정을 바꿔 카드가 줄면 고른 장수가 맞지 않을 수 있다. 그때는 전부다
  const size = wanted !== null && sizes.includes(wanted) ? wanted : null;
  const count = size ?? pool.length;
  const weak = pool.filter((c) => c.weak).length;

  return (
    <main className="app-frame">
      <TopBar title="카드 복습" />
      <div className="fade-up px-6 pt-8 pb-6">
        <h1 className="text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">배운 질문을 카드로 빠르게 넘겨 봐요</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          질문을 보고 답을 먼저 떠올린 다음, 카드를 뒤집어 확인해요. 채점하지 않아서 금방 끝나요.
        </p>

        {collections.length > 1 && (
          <section className="mt-8" aria-labelledby="cards-collection-title">
            <h2 id="cards-collection-title" className="text-[13px] font-medium text-soft">
              무엇을 볼까요?
            </h2>
            <div role="radiogroup" aria-labelledby="cards-collection-title" className="mt-2.5 flex flex-wrap gap-2">
              {collections.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={collection === c.key}
                  onClick={() => setChosen(c.key)}
                  className={chip(collection === c.key)}
                >
                  {c.label}
                  <span className="text-[13px] font-medium text-soft tabular-nums">{c.count}</span>
                </button>
              ))}
            </div>
            {collection !== "all" && (
              <p className="mt-2.5 text-[13px] leading-relaxed text-muted" aria-live="polite">
                {collection === "missed"
                  ? "최근 30일의 복습에서 놓친 질문만 모았어요."
                  : `가장 최근에 배운 레슨이에요: ${recentLessons(cards)
                      .map((l) => l.lessonTitle)
                      .join(", ")}`}
              </p>
            )}
          </section>
        )}

        {collection === "all" && units.length > 1 && (
          <section className="mt-7" aria-labelledby="cards-unit-title">
            <h2 id="cards-unit-title" className="text-[13px] font-medium text-soft">
              어떤 과정을 볼까요?
            </h2>
            <div role="radiogroup" aria-labelledby="cards-unit-title" className="mt-2.5 flex flex-wrap gap-2">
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

        {sizes.length > 0 && (
          <section className="mt-7" aria-labelledby="cards-size-title">
            <h2 id="cards-size-title" className="text-[13px] font-medium text-soft">
              몇 장 볼까요?
            </h2>
            <div role="radiogroup" aria-labelledby="cards-size-title" className="mt-2.5 flex flex-wrap gap-2">
              {sizes.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={size === n} onClick={() => setWanted(n)} className={chip(size === n)}>
                  {n}장
                </button>
              ))}
              <button type="button" role="radio" aria-checked={size === null} onClick={() => setWanted(null)} className={chip(size === null)}>
                전부 {pool.length}장
              </button>
            </div>
          </section>
        )}

        <p className="mt-7 text-[13px] leading-relaxed text-soft">
          {collection !== "missed" && weak > 0 && `복습에서 놓친 적이 있는 질문 ${weak}개를 먼저 넣어요. `}
          카드 복습은 연습이에요. 다음 복습 날은 바뀌지 않아요.
        </p>
      </div>
      <BottomActions>
        <PrimaryButton onClick={() => onStart(buildDeck(pool, null, size))}>
          {count}장 시작하기
          <ArrowRightIcon />
        </PrimaryButton>
        <KeyHint>Enter로 시작해요.</KeyHint>
      </BottomActions>
    </main>
  );
}

/**
 * 카드 한 장. 앞면은 질문, 뒷면은 포인트와 모범 답이다.
 * 뒤집어도 질문은 같은 자리에 두고 그 아래에 답이 나타난다: 질문과 답을 한눈에 견줘야 무엇을 놓쳤는지 보인다.
 *
 * 키보드: Space나 Enter로 뒤집고, 왼쪽 화살표(가물가물해요)와 오른쪽 화살표(기억났어요)로 표시한다. 숫자 1, 2도 같다.
 * 뒷면에서는 Enter를 쓰지 않는다. 뒤집은 Enter를 한 번 더 누르는 것만으로 "기억났어요"가 되면 표시가 뜻을 잃는다
 */
function Flip({
  card,
  points,
  index,
  total,
  flipped,
  again,
  onFlip,
  onMark,
  onBack,
}: {
  card: QuestionCard;
  /** 뒷면에 보일 줄. 빈칸 문장이 있으면 그 줄, 없으면 채점용 포인트 */
  points: string[];
  index: number;
  total: number;
  flipped: boolean;
  again: boolean;
  onFlip: () => void;
  onMark: (value: Mark) => void;
  onBack: () => void;
}) {
  const [peeking, setPeeking] = useState(false);
  const shortcuts = useShortcuts();

  useKeydown((e) => {
    if (!plainKey(e) || e.shiftKey) return;
    const where = keyTarget(e.target);
    if (where === "typing") return;
    if (!flipped) {
      // 버튼에 초점이 있을 때의 Space는 그 버튼의 것이다
      if (e.code === "Space" && where === "page") {
        e.preventDefault();
        onFlip();
      }
      return;
    }
    const digit = shortcuts.on ? digitOf(e.code) : null;
    const value: Mark | null =
      e.code === "ArrowLeft" || digit === 1 ? "hazy" : e.code === "ArrowRight" || digit === 2 ? "known" : null;
    if (!value) return;
    e.preventDefault();
    onMark(value);
  });

  return (
    <main className="app-frame">
      <TopBar title={`${again ? "다시 보기 " : ""}${index + 1} / ${total}`} current={index + (flipped ? 1 : 0)} total={total} />
      <div className="flex flex-1 flex-col px-4 pt-6 pb-4">
        {/* 앞면에서는 카드 어디를 눌러도 뒤집힌다. 키보드와 화면 낭독기는 아래의 "답 확인하기" 버튼을 쓴다 */}
        <article
          onClick={flipped ? undefined : onFlip}
          className={`card fade-up flex flex-1 flex-col px-5 py-6 ${flipped ? "" : "cursor-pointer active:bg-surface"}`}
        >
          <div className="text-[13px] text-muted">
            {card.unit}, {card.lessonTitle}
          </div>
          <h1 className="mt-2.5 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">{card.text}</h1>

          {!flipped ? (
            <p className="mt-auto pt-10 text-center text-[13px] leading-relaxed text-soft">
              소리 내거나 머릿속으로 답해 본 다음 뒤집어요
            </p>
          ) : (
            <div className="fade-up mt-6 border-t border-line pt-5" aria-live="polite">
              <h2 className="text-[13px] font-medium text-soft">답에 들어 있어야 하는 것</h2>
              <ul className="mt-2.5 flex flex-col gap-3">
                {points.map((point) => {
                  const { main, aside } = splitPoint(point);
                  return (
                    <li key={point} className="flex gap-2.5 text-[15px] leading-relaxed">
                      <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                      <span>
                        <span className="font-semibold text-ink">
                          <Inline text={main} />
                        </span>
                        {aside && (
                          <span className="mt-0.5 block text-[13px] text-muted">
                            <Inline text={aside} />
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <section className="mt-5 rounded-2xl bg-accent-soft px-4 py-3.5" aria-labelledby="card-model-title">
                <h2 id="card-model-title" className="text-[13px] font-medium text-accent-ink">
                  모범 답
                </h2>
                <p className="mt-1.5 text-[15px] leading-[1.7] text-ink-2">
                  <Inline text={card.modelAnswer} />
                </p>
              </section>
              <button
                type="button"
                onClick={() => setPeeking(true)}
                className="mt-3 inline-flex h-11 items-center text-[13px] font-medium text-muted underline underline-offset-2"
              >
                레슨에서 이 부분 다시 읽기
              </button>
            </div>
          )}
        </article>
      </div>

      {!flipped ? (
        <BottomActions>
          <PrimaryButton onClick={onFlip}>답 확인하기</PrimaryButton>
          {index > 0 && <TextButton onClick={onBack}>앞 카드로 돌아가기</TextButton>}
          <KeyHint>Space나 Enter로 뒤집어요.</KeyHint>
        </BottomActions>
      ) : (
        <BottomActions enter={false}>
          <p className="pb-2 text-center text-[13px] text-soft">답을 보기 전에 떠올린 것과 견줘 보세요</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onMark("hazy")}
              className="tile flex h-14 items-center justify-center rounded-full text-[17px] font-semibold text-ink transition-[scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
            >
              가물가물해요
            </button>
            <PrimaryButton onClick={() => onMark("known")}>기억났어요</PrimaryButton>
          </div>
          <KeyHint letters off="왼쪽 화살표는 가물가물해요, 오른쪽 화살표는 기억났어요.">
            왼쪽 화살표나 1은 가물가물해요, 오른쪽 화살표나 2는 기억났어요.
          </KeyHint>
        </BottomActions>
      )}

      {peeking && (
        <LessonPeek lessonKey={card.lessonKey} lessonTitle={card.lessonTitle} anchor={card.anchor} onClose={() => setPeeking(false)} />
      )}
    </main>
  );
}

/** 다 넘긴 뒤: 몇 장을 봤고 몇 장이 가물가물했는지. 가물가물한 카드는 질문을 보여 주고, 눌러서 레슨의 그 부분을 다시 읽을 수 있다 */
function Done({
  total,
  hazy,
  again,
  onAgain,
  onRestart,
}: {
  total: number;
  hazy: QuestionCard[];
  again: boolean;
  onAgain: () => void;
  onRestart: () => void;
}) {
  const [peek, setPeek] = useState<QuestionCard | null>(null);
  const known = total - hazy.length;

  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-16 pb-6">
        <div className="text-[13px] text-muted">{again ? "다시 본 카드" : "넘겨 본 카드"}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[88px] leading-[0.95] font-semibold tracking-[-5px]">{total}</span>
          <span className="text-[17px] text-soft">
            장, {hazy.length > 0 ? `${hazy.length}장이 가물가물했어요` : "모두 기억났어요"}
          </span>
        </div>
        {/* 기억난 만큼 채운 막대. 판정이 아니라 스스로 매긴 표시라서 판정 색을 쓰지 않는다 */}
        <div
          role="img"
          aria-label={`${total}장 가운데 ${known}장이 기억났어요`}
          className="mt-6 flex h-2 gap-[3px]"
        >
          {known > 0 && <span className="bar-fill min-w-2 basis-0 rounded-full" style={{ flexGrow: known }} />}
          {hazy.length > 0 && <span className="min-w-2 basis-0 rounded-full bg-line-strong" style={{ flexGrow: hazy.length }} />}
        </div>

        {hazy.length > 0 && (
          <section className="mt-8" aria-labelledby="hazy-title">
            <h2 id="hazy-title" className="px-1 text-[13px] font-medium text-soft">
              가물가물했던 질문
            </h2>
            <ul className="mt-2 flex flex-col gap-2">
              {hazy.map((c) => (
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

        <p className="mt-6 text-[15px] leading-relaxed text-muted">
          카드 복습은 연습으로만 남아요. 다음 복습 날은 그대로이고, 그날에는 빈칸을 채워서 확인해요.
        </p>
      </div>
      <BottomActions>
        {hazy.length > 0 ? (
          <>
            <PrimaryButton onClick={onAgain}>가물가물한 {hazy.length}장 다시 보기</PrimaryButton>
            <TextButton href="/">오늘로 돌아가기</TextButton>
          </>
        ) : (
          <>
            <PrimaryButton href="/">오늘로 돌아가기</PrimaryButton>
            <TextButton onClick={onRestart}>다른 카드 더 보기</TextButton>
          </>
        )}
      </BottomActions>

      {peek && (
        <LessonPeek lessonKey={peek.lessonKey} lessonTitle={peek.lessonTitle} anchor={peek.anchor} onClose={() => setPeek(null)} />
      )}
    </main>
  );
}
