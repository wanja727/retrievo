"use client";

import Link from "next/link";
import { BottomNav } from "@/components/ui/BottomNav";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TermCard, TermPlace } from "@/lib/lessonData";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";
import { inline } from "@/lib/lessonText";
import { termsBack } from "@/lib/termsLink";
import { searchLessons, searchTerms } from "@/lib/termsSearch";
import { useClientValue } from "@/lib/useRemote";
import { UnitIcon } from "./UnitIcon";

/**
 * 찾아보기. 용어를 찾아 짧은 요약을 보고, 그 내용이 있는 레슨의 질문(/lessons/:slug?at=q3)으로 간다.
 * 같은 칸에서 레슨 제목으로도 찾는다 (2026-12-05). 레슨 화면이 과정별로 나뉘어, 이름을 아는 레슨을 찾으려면 과정을 하나씩 열어야 했다.
 * 찾는 칸을 따로 두지 않은 것은, 찾는 사람이 그것이 용어인지 레슨인지 먼저 가리지 않게 하려는 것이다. 맞는 레슨은 용어 카드 위에 둔다.
 * 카드는 dev-lessons의 찾아보기 카드를 빌드 때 가져온 것이다. 요약은 레슨 본문을 옮긴 것이고 자세한 설명은 레슨에 둔다.
 * 카드는 용어와 설명이 주인공이고, 레슨은 카드 바닥의 가는 선 아래 한 줄로 잇는다 (2026-12-19, 후보 그림에서 고름).
 * 레슨 쪽에는 면을 칠하지 않는다: 흰 카드에서 그곳만 색이 있으면 옅은 회색이어도 설명보다 먼저 보인다. 링크는 하나만 둔다: 함께 볼 레슨(also)은 자료에는 있지만 보이지 않는다
 * 찾기는 브라우저에서 한다. 주소의 ?q=로 검색어를 넘길 수 있고, 찾는 동안 주소에 남겨 둬서 결과를 링크로 나눌 수 있다.
 * 다른 화면의 검색 칸은 ?focus=1과 어디서 왔는지(from)를 붙여 온다 (lib/termsLink.ts). 그때는 입력 칸에 커서를 두고 주소에서 focus를 지운다.
 */

function placeHref(p: TermPlace): string {
  return appLessonHref(p.slug, asLessonSection(p.at));
}

/** 제목으로 찾을 레슨. 빌드 때 가져온 레슨 목록에서 온다 */
export interface TermsLesson {
  slug: string;
  title: string;
  unit: string;
}

function foundLabel(lessons: number, terms: number): string {
  if (lessons > 0 && terms > 0) return `레슨 ${lessons}개와 용어 ${terms}개를 찾았어요`;
  if (lessons > 0) return `레슨 ${lessons}개를 찾았어요`;
  return terms > 0 ? `${terms}개 찾았어요` : "";
}

const readBack = () => termsBack(window.location.search);

export function TermsScreen({ units, cards, lessons }: { units: string; cards: TermCard[]; lessons: TermsLesson[] }) {
  const [query, setQuery] = useState("");
  const back = useClientValue(readBack, "/lessons");
  const shown = useMemo(() => searchTerms(cards, query), [cards, query]);
  const shownLessons = useMemo(() => searchLessons(lessons, query), [lessons, query]);
  const input = useRef<HTMLInputElement>(null);

  // 주소의 ?q=와 ?focus=를 처음 한 번 읽는다. 서버가 그린 HTML은 검색어 없이 모든 카드를 보여 준다
  useEffect(() => {
    const url = new URL(window.location.href);
    const initial = url.searchParams.get("q") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소는 브라우저에서만 읽을 수 있다
    if (initial) setQuery(initial);
    // 레슨에 갔다가 뒤로 돌아왔을 때 키보드가 다시 뜨지 않게 focus는 한 번 쓰고 지운다
    if (url.searchParams.has("focus")) {
      input.current?.focus();
      url.searchParams.delete("focus");
      window.history.replaceState(window.history.state, "", url);
    }
  }, []);

  /** 왼쪽 메뉴의 "찾아보기"를 다시 눌렀을 때 */
  function backToInput() {
    input.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

  function change(value: string) {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <main className="app-frame app-wide">
      <BottomNav active="찾아보기" wideOnly onCurrent={backToInput} />
      <header className="flex h-14 items-center px-3 lg:px-5">
        <Link href={back} aria-label="뒤로" className="flex size-11 items-center justify-center lg:hidden">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5" />
            <path d="M11 6l-6 6 6 6" />
          </svg>
        </Link>
        <h1 className="text-[17px] font-semibold tracking-[-0.3px] lg:text-[22px]">찾아보기</h1>
      </header>

      <div className="px-5 pb-10">
        <p className="mt-1 text-[15px] leading-relaxed text-sub">
          궁금한 용어를 찾으면 짧게 알려 드려요. 더 알고 싶으면 그 내용이 있는 레슨의 질문으로 바로 가요. 레슨 제목으로도 찾을 수 있어요. 지금은 {units} 용어 {cards.length}개가 있어요.
        </p>

        {/* 찾는 칸은 목록을 내려도 위에 붙어 있다. 흰 면이라 아래 카드가 비치지 않는다 */}
        <div role="search" className="sticky top-0 z-10 -mx-5 mt-4 bg-white px-5 pt-3 pb-1">
          <label className="field tile flex h-12 items-center gap-2.5 rounded-full px-4 focus-within:border-accent">
            <span className="sr-only">레슨이나 용어 찾기</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => change(e.target.value)}
              placeholder="예: persist, 변경 감지, N+1"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint"
            />
          </label>
          <p className="mt-1.5 ml-2 min-h-[1.6em] text-[13px] text-muted" aria-live="polite">
            {query.trim() ? foundLabel(shownLessons.length, shown.length) : ""}
          </p>
        </div>

        {shownLessons.length > 0 && (
          <section className="mt-2 mb-5" aria-labelledby="found-lessons-title">
            <h2 id="found-lessons-title" className="px-2 text-[13px] font-semibold text-sub">
              레슨
            </h2>
            <ul className="card mt-2 overflow-hidden">
              {shownLessons.map((l) => (
                <li key={l.slug} className="border-t border-line first:border-t-0">
                  <Link href={appLessonHref(l.slug)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-surface">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
                      <UnitIcon unit={l.unit} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium tracking-[-0.2px]">{l.title}</span>
                      <span className="mt-0.5 block text-[13px] text-soft">{l.unit}</span>
                    </span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-faint">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
            {shown.length > 0 && <h2 className="mt-5 px-2 text-[13px] font-semibold text-sub">용어</h2>}
          </section>
        )}

        {shown.length > 0 ? (
          <ol className="mt-2 flex flex-col gap-3 lg:grid lg:grid-cols-2">
            {shown.map((c) => (
              <li key={c.key} id={c.key} className="card flex scroll-mt-24 flex-col overflow-hidden">
                <div className="px-5 pt-5 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[20px] leading-snug font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]">{c.name}</h2>
                    {c.draft && <span className="rounded-full border border-line-strong px-2 py-px text-[12px] text-muted">검수 전</span>}
                  </div>
                  {c.aliases.length > 0 && (
                    <p className="mt-0.5 text-[13px] text-muted [overflow-wrap:anywhere]">{c.aliases.join(", ")}</p>
                  )}
                  <p
                    className="mt-2 text-[16px] leading-[1.7] text-ink [&_code]:rounded-md [&_code]:bg-surface [&_code]:px-[5px] [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.88em] [&_code]:[overflow-wrap:anywhere]"
                    dangerouslySetInnerHTML={{ __html: inline(c.summary) }}
                  />
                </div>
                <Link
                  href={placeHref(c.main)}
                  className="mt-auto px-5 text-[13px] text-muted transition-colors hover:bg-surface focus-visible:-outline-offset-2 active:bg-surface"
                >
                  <span className="flex min-h-11 items-center gap-2.5 border-t border-line py-2.5">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-soft">
                      <path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0" />
                      <path d="M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0" />
                      <path d="M3 6v13M12 6v13M21 6v13" />
                    </svg>
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">레슨에서 자세히: </span>
                      {c.main.title || `${c.main.lesson} ${c.main.where}`}
                    </span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-faint">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : shownLessons.length > 0 ? null : (
          <p className="mt-2 px-2 text-[15px] text-sub">
            &apos;{query.trim()}&apos;에 맞는 레슨이나 용어가 아직 없어요. 용어는 지금 {units} 레슨의 것만 있어요.
          </p>
        )}
      </div>
    </main>
  );
}
