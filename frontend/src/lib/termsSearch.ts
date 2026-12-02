import type { TermCard } from "./lessonData";

/*
 * 찾아보기의 검색 (TermsScreen). dev-lessons의 terms.astro에 있던 것과 같다.
 * 이름이 같으면 100, 이름으로 시작하면 60, 이름에 들어 있으면 40, 요약에만 있으면 10점이다. 점수가 같으면 적힌 순서대로 둔다.
 */

/** 비교할 때는 대소문자, 띄어쓰기, 괄호와 점 같은 기호를 무시한다. "em.persist()"를 "persist"로 찾을 수 있게 */
export const normTerm = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣+]/g, "");

interface Entry {
  card: TermCard;
  i: number;
  names: string[];
  summary: string;
}

function score(e: Entry, q: string, words: string[]): number {
  let best = 0;
  for (const n of e.names) {
    if (n === q) best = Math.max(best, 100);
    else if (n.startsWith(q)) best = Math.max(best, 60);
    else if (n.includes(q)) best = Math.max(best, 40);
  }
  if (best) return best;
  if (e.summary.includes(q)) return 10;
  // 여러 낱말이면 낱말마다 이름이나 요약 어딘가에 있으면 맞는 것으로 본다
  if (words.length > 1 && words.every((w) => e.names.some((n) => n.includes(w)) || e.summary.includes(w))) return 5;
  return 0;
}

export function searchTerms(cards: TermCard[], raw: string): TermCard[] {
  const q = normTerm(raw);
  if (!q) return cards;
  const words = raw.split(/\s+/).map(normTerm).filter(Boolean);
  return cards
    .map((card, i): Entry => ({ card, i, names: [card.name, ...card.aliases].map(normTerm).filter(Boolean), summary: normTerm(card.summary) }))
    .map((e) => ({ e, s: score(e, q, words) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.e.i - b.e.i)
    .map((x) => x.e.card);
}
