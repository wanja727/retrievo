"use client";

import { useRef, useState } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { FeedbackInline } from "@/components/ui/Feedback";
import { ArrowRightIcon, BookmarkIcon, CheckIcon } from "@/components/ui/icons";
import { KeyHint } from "@/components/ui/KeyHint";
import { LoadError } from "@/components/ui/LoadError";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { api, type QuestionCard } from "@/lib/api";
import { recallLines } from "@/lib/blanks";
import {
  buildDeck,
  flip,
  inCollection,
  inUnit,
  isFinished,
  isMarked,
  markedCards,
  recentLessons,
  setMark,
  sizeChoices,
  splitPoint,
  startRun,
  step,
  unitsOf,
  type CardRun,
  type Collection,
  type DeckSize,
} from "@/lib/cards";
import { keyTarget, plainKey, useKeydown } from "@/lib/shortcuts";
import { useRemote } from "@/lib/useRemote";
import { LessonPeek } from "../check/LessonPeek";
import { Inline, TopBar } from "./parts";
import "./deck.css";

const fetchCards = () => api.cards();

/**
 * 카드 복습 (docs/roadmap.md "카드 복습"). 배운 핵심 질문을 한 장씩 넘기며 짧은 시간에 다시 꺼내 본다.
 * 면접 전날이나 이동 중에, 채점을 기다리지 않고 훑는 용도다.
 *
 * - 앞면에는 질문만 있다. 답을 떠올린 뒤 뒤집어야 뒷면(포인트와 모범 답)이 보인다. 답을 먼저 보여 주면 읽기일 뿐 꺼내기가 아니다
 * - 실물 카드 더미처럼 앞뒤로 자유롭게 넘긴다 (2026-12-13). 카드마다 "기억났어요"나 "가물가물해요"를 누르던 것을 없애고,
 *   다시 보고 싶은 카드에만 표시를 켠다
 * - 모든 카드를 뒤집는 카드로 낸다 (2026-12-11). 빈칸 채우기는 매일 복습이 맡고, 카드는 단서 없이 앞면의 질문만 보고 답을 떠올리는 연습을 맡는다.
 *   뒷면에는 빈칸 문장(card.blanks)의 줄을 빈칸 없이 보인다. 빈칸 문장이 없는 질문은 채점용 포인트를 보인다
 * - 다시 볼 카드 표시는 서버에 저장한다 (2026-12-13). 다음에 들어와도, 다른 기기에서도 "다시 볼 카드" 모음으로 모인다.
 *   복습 일정은 바꾸지 않는다: 스스로 매긴 표시는 채점보다 후하다
 * - 다 넘기면 다시 볼 카드로 표시한 것을 보여 주고, 그 카드만 다시 넘겨 볼 수 있다
 */
export function CardSession() {
  const [load, retry] = useRemote(fetchCards);
  /** 지금 넘기고 있는 묶음. 고르는 화면에서는 null */
  const [deck, setDeck] = useState<QuestionCard[] | null>(null);
  const [run, setRun] = useState<CardRun>(startRun);
  /** 다시 볼 카드만 넘겨 보는 바퀴인지 */
  const [again, setAgain] = useState(false);
  /** 이 화면에서 바꾼 표시 (질문 id → 표시 여부). 받아 온 카드의 marked 위에 덮는다 */
  const [changed, setChanged] = useState<Record<number, boolean>>({});
  /** 표시를 저장하지 못했는지. 다음에 저장되면 지운다 */
  const [saveFailed, setSaveFailed] = useState(false);

  if (load.status === "loading") {
    return <SessionSkeleton />;
  }
  if (load.status === "error") {
    return <LoadError what="카드를" message={load.message} onRetry={retry} />;
  }

  const isOn = (card: QuestionCard) => changed[card.coreQuestionId] ?? card.marked === true;
  const cards = load.data.map((c) => ({ ...c, marked: isOn(c) }));

  const begin = (picked: QuestionCard[], isAgain: boolean) => {
    setDeck(picked);
    // 전에 표시해 둔 카드는 표시한 채로 나온다. 이제 아는 카드의 표시를 끄면 된다
    setRun(startRun(picked.flatMap((c, i) => (isOn(c) ? [i] : []))));
    setAgain(isAgain);
    window.scrollTo(0, 0);
  };

  /** 지금 카드의 표시를 켜거나 끄고 서버에 저장한다. 화면은 먼저 바꾸고, 저장하지 못하면 되돌린다 */
  const toggle = (card: QuestionCard, index: number) => {
    const on = !run.marked.includes(index);
    const apply = (value: boolean) => {
      setRun((r) => setMark(r, index, value));
      setChanged((c) => ({ ...c, [card.coreQuestionId]: value }));
    };
    apply(on);
    api.markCard(card.coreQuestionId, on).then(
      () => setSaveFailed(false),
      () => {
        apply(!on);
        setSaveFailed(true);
      },
    );
  };

  if (load.data.length === 0) {
    return <Empty />;
  }
  if (!deck) {
    return <Setup cards={cards} onStart={(picked) => begin(picked, false)} />;
  }
  if (isFinished(run, deck.length)) {
    const marked = markedCards(deck, run);
    return (
      <Done
        total={deck.length}
        marked={marked}
        again={again}
        // 다시 볼 때는 방금 본 순서 그대로 두지 않고 섞는다
        onAgain={() => begin(buildDeck(marked, null, null), true)}
        // 같은 묶음을 같은 순서로 처음부터. 표시는 그대로 둔다
        onRestart={() => begin(deck, again)}
        onEnd={() => setDeck(null)}
      />
    );
  }
  const card = deck[run.index];
  return (
    <Flip
      // 바퀴가 바뀌면 넘기는 움직임의 상태를 버린다
      key={String(again)}
      card={card}
      // 빈칸 문장을 적어 둔 질문은 뒷면에 그 줄을 보인다: 매일 복습의 빈칸과 답이 한 벌이다
      points={recallLines(card) ?? card.points}
      index={run.index}
      total={deck.length}
      flipped={run.flipped}
      marked={isMarked(run)}
      again={again}
      onFlip={() => setRun(flip)}
      onStep={(by) => setRun((r) => step(r, by, deck.length))}
      onMark={() => toggle(card, run.index)}
      saveFailed={saveFailed}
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
  return deck === "missed" || deck === "recent" || deck === "marked" ? deck : "all";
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
    { key: "marked" as const, label: "다시 볼 카드", count: inCollection(cards, "marked").length },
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
                  : collection === "marked"
                    ? "카드를 넘기다 다시 볼 카드로 표시해 둔 질문이에요. 이제 아는 카드는 표시를 끄면 빠져요."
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

/** 카드 한 장의 앞뒤. 넘어가는 카드의 잔상(Flip의 ghost)도 이것으로 그린다 */
function Faces({
  card,
  points,
  flipped,
  marked,
  onPeek,
}: {
  card: QuestionCard;
  points: string[];
  flipped: boolean;
  marked: boolean;
  /** 없으면 잔상이다: 누를 것을 그리지 않는다 */
  onPeek?: () => void;
}) {
  const ribbon = marked && <span className="deck-ribbon" aria-hidden="true" />;
  return (
    <div className="deck-flip" data-flipped={flipped}>
      <div className="deck-face flex flex-col px-5 py-6" inert={flipped} aria-hidden={flipped}>
        {ribbon}
        <div className="pr-8 text-[13px] text-muted">
          {card.unit}, {card.lessonTitle}
        </div>
        <h1 className="my-auto py-6 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">{card.text}</h1>
        <p className="text-center text-[13px] leading-relaxed text-soft">답을 떠올려 본 다음 카드를 눌러 뒤집어요</p>
      </div>

      <div className="deck-face deck-face-back overflow-y-auto px-5 py-6" inert={!flipped} aria-hidden={!flipped}>
        {ribbon}
        {/* 뒷면에도 질문을 둔다: 질문과 답을 한눈에 견줘야 무엇을 놓쳤는지 보인다 */}
        {/* 글자는 넓은 화면에서 한 단계 키운다 (2026-12-13 사용자 의견). 좁은 화면에서 넘치면 카드 안에서 스크롤한다 */}
        <p className="pr-8 text-[17px] leading-snug font-semibold tracking-[-0.3px] text-ink-2 lg:text-[19px]">{card.text}</p>
        <div className="mt-4 border-t border-line pt-4">
          <ul className="flex flex-col gap-3">
            {points.map((point) => {
              const { main, aside } = splitPoint(point);
              return (
                <li key={point} className="flex gap-2.5 text-[16px] leading-relaxed lg:text-[17px]">
                  <span className="mt-[10px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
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
          <section className="mt-5 rounded-2xl bg-accent-soft px-4 py-3.5">
            <h2 className="text-[13px] font-medium text-accent-ink">모범 답</h2>
            <p className="mt-1.5 text-[15px] leading-[1.7] text-ink-2 lg:text-[16px]">
              <Inline text={card.modelAnswer} />
            </p>
          </section>
          {onPeek && (
            <button
              type="button"
              onClick={(e) => {
                // 카드를 누른 것으로 치지 않는다 (뒤집히지 않게)
                e.stopPropagation();
                onPeek();
              }}
              className="mt-3 inline-flex h-11 items-center text-[13px] font-medium text-muted underline underline-offset-2"
            >
              레슨에서 이 부분 다시 읽기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** 이만큼 옆으로 밀면 카드를 넘긴 것으로 본다 (px) */
const SWIPE = 48;

/**
 * 카드 더미 (2026-12-13, 사용자가 시안 셋 가운데 고름). 실물 카드처럼 그린다: 뒤에 남은 카드가 겹쳐 보이고,
 * 다음으로 넘기면 보던 카드가 왼쪽으로 날아가며 아래 카드가 올라온다. 앞으로 가면 날아갔던 카드가 돌아온다.
 * 떠 있는 카드라서 그림자를 쓴다 (docs/design.md "면과 선").
 *
 * - 넘기기: 왼쪽, 오른쪽 화살표나 좌우로 밀기, 아래의 화살표 버튼. 화살표를 누르고 있으면 이어서 넘어간다.
 *   마지막 카드에서는 누르고 있는 것만으로 끝나지 않는다 (한 번 더 눌러야 마친다)
 * - 뒤집기: 위 화살표, Space, Enter, 카드 누르기. 뒷면에서 누르면 앞면으로 돌아온다
 * - 다시 볼 카드 표시: 아래 화살표나 가운데 버튼. 켜고 끈다. 표시한 카드는 귀퉁이에 책갈피가 붙는다
 */
function Flip({
  card,
  points,
  index,
  total,
  flipped,
  marked,
  again,
  onFlip,
  onStep,
  onMark,
  saveFailed,
}: {
  card: QuestionCard;
  /** 뒷면에 보일 줄. 빈칸 문장이 있으면 그 줄, 없으면 채점용 포인트 */
  points: string[];
  index: number;
  total: number;
  flipped: boolean;
  marked: boolean;
  again: boolean;
  onFlip: () => void;
  onStep: (by: 1 | -1) => void;
  onMark: () => void;
  /** 표시를 저장하지 못했는지 */
  saveFailed: boolean;
}) {
  const [peeking, setPeeking] = useState(false);
  /** 방금 넘긴 방향과, 날아가는 카드의 잔상. n은 넘길 때마다 올라서 같은 움직임을 다시 튼다 */
  const [motion, setMotion] = useState<{
    n: number;
    by: 1 | -1;
    ghost: { card: QuestionCard; points: string[]; flipped: boolean; marked: boolean } | null;
  }>({ n: 0, by: 1, ghost: null });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const last = index === total - 1;

  const go = (by: 1 | -1, held = false) => {
    if (by === -1 && index === 0) return;
    if (by === 1 && last && held) return;
    setMotion((m) => ({ n: m.n + 1, by, ghost: by === 1 && !last ? { card, points, flipped, marked } : null }));
    onStep(by);
  };

  useKeydown(
    (e) => {
      if (!plainKey(e) || e.shiftKey) return;
      const where = keyTarget(e.target);
      if (where === "typing") return;
      if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        e.preventDefault();
        go(e.code === "ArrowRight" ? 1 : -1, e.repeat);
        return;
      }
      if (e.repeat) return;
      // 버튼에 초점이 있을 때의 Space와 Enter는 그 버튼의 것이다
      if (e.code === "ArrowUp" || ((e.code === "Space" || e.code === "Enter") && where === "page")) {
        e.preventDefault();
        onFlip();
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        onMark();
      }
    },
    { repeat: true },
  );

  const under = Math.min(2, total - 1 - index);

  return (
    <main className="app-frame">
      <TopBar title={`${again ? "다시 볼 카드 " : ""}${index + 1} / ${total}`} current={index + 1} total={total} />
      <p className="sr-only" aria-live="polite">
        {index + 1}번째 카드, {flipped ? "뒷면" : "앞면"}
        {marked ? ", 다시 볼 카드로 표시함" : ""}
      </p>
      <div className="flex flex-1 flex-col overflow-x-clip px-4 pt-6 pb-8">
        <div className="relative min-h-[420px] flex-1">
          {under > 1 && <span className="deck-under inset-x-6 top-6 -bottom-5" aria-hidden="true" />}
          {under > 0 && <span className="deck-under inset-x-3 top-3 -bottom-2.5" aria-hidden="true" />}

          {/* 카드 어디를 눌러도 뒤집힌다. 키보드와 화면 낭독기는 아래의 "카드 뒤집기" 버튼을 쓴다 */}
          <article
            key={`card-${index}`}
            className={`deck-card cursor-pointer ${motion.n === 0 ? "fade-up" : motion.by === 1 ? "deck-rise" : "deck-return"}`}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const from = drag.current;
              drag.current = null;
              if (!from) return;
              const dx = e.clientX - from.x;
              const dy = e.clientY - from.y;
              if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
              // 민 뒤에 따라오는 click으로 뒤집히지 않게 한다
              swiped.current = true;
              go(dx < 0 ? 1 : -1);
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onClick={() => {
              if (swiped.current) {
                swiped.current = false;
                return;
              }
              // 뒷면의 글을 끌어서 고른 것은 누른 것이 아니다
              if (window.getSelection()?.toString()) return;
              onFlip();
            }}
          >
            <Faces card={card} points={points} flipped={flipped} marked={marked} onPeek={() => setPeeking(true)} />
          </article>

          {motion.ghost && (
            <div
              key={`ghost-${motion.n}`}
              className="deck-card deck-fly"
              aria-hidden="true"
              inert
              onAnimationEnd={() => setMotion((m) => ({ ...m, ghost: null }))}
            >
              <Faces {...motion.ghost} />
            </div>
          )}
        </div>
      </div>

      {/* 카드가 바뀌면 적던 칸을 접는다: 의견은 그 카드의 것이다 */}
      <FeedbackInline
        key={card.coreQuestionId}
        target={{
          surface: "CARD",
          coreQuestionId: card.coreQuestionId,
          about: card.text,
          context: { 화면: `카드 복습, ${card.unit}, ${card.lessonTitle}`, "보고 있던 면": flipped ? "뒷면 (답)" : "앞면 (질문)" },
        }}
        label="이 카드에 의견 보내기"
        className="mx-6 mb-4"
      />
      <BottomActions enter={false}>
        {saveFailed && (
          <p role="status" className="pb-2 text-center text-[13px] text-soft">
            표시를 저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요
          </p>
        )}
        <div className="grid grid-cols-[56px_1fr_56px] items-center gap-2">
          <button
            type="button"
            aria-label="앞 카드"
            disabled={index === 0}
            onClick={() => go(-1)}
            className="tile flex size-14 items-center justify-center rounded-full text-ink transition-[scale] duration-150 active:scale-[0.96] disabled:text-faint motion-reduce:active:scale-100"
          >
            <ArrowRightIcon className="rotate-180" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-pressed={marked}
            onClick={onMark}
            className={`flex h-14 items-center justify-center gap-2 rounded-full border text-[15px] font-semibold transition-[scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
              marked ? "border-accent bg-accent/15 text-accent-ink" : "tile text-ink"
            }`}
          >
            <BookmarkIcon size={18} on={marked} />
            다시 볼 카드
          </button>
          <button
            type="button"
            aria-label={last ? "마치기" : "다음 카드"}
            onClick={() => go(1)}
            // 넘기는 화살표는 양쪽이 같은 흰 버튼이다. 마지막 카드의 마치기만 라벤더로 채운다 (2026-12-13 사용자 의견)
            className={`flex size-14 items-center justify-center rounded-full transition-[scale] duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
              last ? "bg-accent-solid text-white active:bg-accent-solid-press" : "tile text-ink"
            }`}
          >
            {last ? <CheckIcon strokeWidth={2.4} /> : <ArrowRightIcon strokeWidth={2.2} />}
          </button>
        </div>
        <button
          type="button"
          onClick={onFlip}
          className="sr-only focus-visible:not-sr-only focus-visible:mx-auto focus-visible:mt-2 focus-visible:block focus-visible:h-11 focus-visible:px-4 focus-visible:text-[15px] focus-visible:font-medium"
        >
          카드 뒤집기
        </button>
        <KeyHint>왼쪽, 오른쪽 화살표로 넘기고, 위 화살표로 뒤집고, 아래 화살표로 다시 볼 카드를 표시해요.</KeyHint>
      </BottomActions>

      {peeking && (
        <LessonPeek lessonKey={card.lessonKey} lessonTitle={card.lessonTitle} anchor={card.anchor} onClose={() => setPeeking(false)} />
      )}
    </main>
  );
}

/**
 * 버튼은 둘이다: 카드 복습 종료(카드를 고르는 화면으로)와 처음부터 다시 보기. 다시 볼 카드만 넘겨 보는 것은 목록 옆에 둔다.
 */
/** 다 넘긴 뒤: 몇 장을 봤고 몇 장을 다시 볼 카드로 표시했는지. 표시한 카드는 질문을 보여 주고, 눌러서 레슨의 그 부분을 다시 읽을 수 있다 */
function Done({
  total,
  marked,
  again,
  onAgain,
  onRestart,
  onEnd,
}: {
  total: number;
  marked: QuestionCard[];
  again: boolean;
  /** 다시 볼 카드만 넘겨 본다 */
  onAgain: () => void;
  /** 같은 묶음을 처음부터 다시 본다 */
  onRestart: () => void;
  /** 카드를 고르는 화면으로 돌아간다 */
  onEnd: () => void;
}) {
  const [peek, setPeek] = useState<QuestionCard | null>(null);

  return (
    <main className="app-frame celebrate">
      <div className="fade-up px-6 pt-16 pb-6">
        <div className="text-[13px] text-muted">{again ? "다시 넘겨 본 카드" : "넘겨 본 카드"}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[88px] leading-[0.95] font-semibold tracking-[-5px]">{total}</span>
          <span className="text-[17px] text-soft">
            장, {marked.length > 0 ? `다시 볼 카드는 ${marked.length}장이에요` : "다시 볼 카드는 없어요"}
          </span>
        </div>

        {marked.length > 0 && (
          <section className="mt-8" aria-labelledby="marked-title">
            <div className="flex items-center justify-between px-1">
              <h2 id="marked-title" className="text-[13px] font-medium text-soft">
                다시 볼 카드
              </h2>
              <button
                type="button"
                onClick={onAgain}
                className="relative text-[13px] font-semibold text-accent-ink before:absolute before:-inset-3"
              >
                이 {marked.length}장만 넘겨 보기
              </button>
            </div>
            <ul className="mt-2 flex flex-col gap-2">
              {marked.map((c) => (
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
      {/* 고를 것은 둘만 둔다 (2026-12-13 사용자 의견). 오늘 화면으로는 고르는 화면의 닫기로 간다 */}
      <BottomActions>
        <PrimaryButton onClick={onEnd}>카드 복습 종료</PrimaryButton>
        <TextButton onClick={onRestart}>처음부터 다시 보기</TextButton>
      </BottomActions>

      {peek && (
        <LessonPeek lessonKey={peek.lessonKey} lessonTitle={peek.lessonTitle} anchor={peek.anchor} onClose={() => setPeek(null)} />
      )}
    </main>
  );
}
