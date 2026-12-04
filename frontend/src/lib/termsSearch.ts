import type { TermCard } from "./lessonData";

/*
 * 찾아보기의 검색 (TermsScreen).
 * 이름이 같으면 100, 이름으로 시작하면 60, 이름에 들어 있으면 40, 요약에만 있으면 10점이다. 점수가 같으면 적힌 순서대로 둔다.
 * 갑자기 궁금해진 것을 찾는 곳이라 "em.persist()가 무슨 일을 하지?"처럼 문장으로도 찾는다:
 * 검색어 전체가 어느 카드의 이름에도 맞지 않으면 낱말마다 찾는다. 낱말 끝의 조사를 뗀 말도 보고,
 * "뭐야", "무슨" 같은 말과 어느 카드에도 없는 낱말은 빼고, 맞은 낱말이 많은 카드부터 둔다.
 */

/** 비교할 때는 대소문자, 띄어쓰기, 괄호와 점 같은 기호를 무시한다. "em.persist()"를 "persist"로 찾을 수 있게 */
export const normTerm = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣+]/g, "");

/** 기호는 남기고 대소문자와 띄어쓰기만 무시한다. "@NotNull"과 "NOT NULL", "=="처럼 기호가 뜻을 가르는 말에 쓴다 */
const rawTerm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** 물을 때 붙는 말. 낱말마다 찾을 때 뺀다 (normTerm을 거친 모양) */
const ASKING = new Set([
  "뭐", "뭐야", "뭐지", "뭐였지", "뭐였더라", "뭔가요", "뭔데", "뭐에요", "뭐예요", "무엇", "무엇인가요", "무엇인지", "무슨",
  "어떤", "어떻게", "왜", "언제", "일", "하지", "하는", "하나요", "해요", "해", "했지", "되나요", "되는", "인가요", "인가",
  "이란", "란", "이에요", "예요", "알려줘", "설명", "설명해줘", "뜻", "의미", "개념", "좀", "것", "거", "게",
]);

/** 낱말 끝에 붙는 조사. 긴 것부터 뗀다. 뗀 말이 명사의 일부일 수도 있어서(결과, 속도) 원래 말과 함께 본다 */
const PARTICLES = ["이란", "이랑", "에서", "으로", "이야", "이나", "란", "랑", "은", "는", "이", "가", "을", "를", "의", "에", "와", "과", "도", "로", "만", "야"];

function stripParticle(w: string): string {
  const p = PARTICLES.find((p) => w.endsWith(p) && w.length > p.length);
  return p ? w.slice(0, -p.length) : w;
}

interface Entry {
  card: TermCard;
  i: number;
  names: string[];
  raws: string[];
  summary: string;
}

/** 말 하나가 카드의 이름과 요약에 얼마나 맞는지 */
function score(e: Entry, q: string): number {
  let best = 0;
  for (const n of e.names) {
    if (n === q) best = Math.max(best, 100);
    else if (n.startsWith(q)) best = Math.max(best, 60);
    else if (n.includes(q)) best = Math.max(best, 40);
  }
  if (best) return best;
  return e.summary.includes(q) ? 10 : 0;
}

/** 기호까지 그대로 같은 이름이면 1점을 더한다. "@NotNull"로 찾으면 "NOT NULL"보다 "@NotNull" 카드가 먼저 오게 */
function exactBonus(e: Entry, raw: string): number {
  return e.raws.includes(raw) ? 1 : 0;
}

/** 기호만으로 된 검색어("==", "->"). 기호를 지우면 빈 말이라 기호째 이름과 비교한다 */
function scoreRaw(e: Entry, raw: string): number {
  let best = 0;
  for (const n of e.raws) {
    if (n === raw) best = Math.max(best, 100);
    else if (n.startsWith(raw)) best = Math.max(best, 60);
    else if (n.includes(raw)) best = Math.max(best, 40);
  }
  return best;
}

const ranked = (xs: { e: Entry; s: number; m?: number }[]) =>
  xs
    .filter((x) => x.s > 0)
    .sort((a, b) => (b.m ?? 0) - (a.m ?? 0) || b.s - a.s || a.e.i - b.e.i)
    .map((x) => x.e.card);

export function searchTerms(cards: TermCard[], input: string): TermCard[] {
  const raw = rawTerm(input);
  if (!raw) return cards;
  const entries = cards.map((card, i): Entry => {
    const all = [card.name, ...card.aliases];
    return { card, i, names: all.map(normTerm).filter(Boolean), raws: all.map(rawTerm), summary: normTerm(card.summary) };
  });

  const q = normTerm(input);
  if (!q) return ranked(entries.map((e) => ({ e, s: scoreRaw(e, raw) })));

  // 검색어 전체가 어느 카드의 이름에 맞으면 그대로 쓴다 ("격리 수준", "@Transactional")
  const whole = entries.map((e) => ({ e, s: score(e, q) + exactBonus(e, raw) }));
  if (whole.some((x) => x.s >= 40)) return ranked(whole);

  // 아니면 낱말마다 찾는다. 낱말 하나는 원래 말과 조사를 뗀 말 중 더 맞는 쪽으로 센다
  const words = input
    .split(/\s+/)
    .map(normTerm)
    .filter((w) => w && !ASKING.has(w) && !ASKING.has(stripParticle(w)))
    .map((w) => [...new Set([w, stripParticle(w)])]);
  const perWord = (e: Entry) => words.map((forms) => Math.max(...forms.map((f) => score(e, f))));
  const table = entries.map((e) => ({ e, scores: perWord(e) }));
  // 어느 카드에도 없는 낱말은 빼고 센다. 하나라도 맞는 낱말이 없으면 결과도 없다
  const useful = words.map((_, k) => table.some((t) => t.scores[k] > 0));
  const counted = table.map(({ e, scores }) => {
    const hit = scores.filter((s, k) => useful[k] && s > 0);
    return { e, m: hit.length, s: hit.reduce((a, b) => a + b, 0), named: hit.some((s) => s >= 40) };
  });
  // 요약에 흔한 낱말 하나로만 걸린 카드까지 늘어놓지 않는다. 가장 많이 맞은 카드만큼 맞았거나 이름에 맞은 카드만 둔다
  const most = Math.max(0, ...counted.map((x) => x.m));
  return ranked(counted.filter((x) => x.m === most || x.named));
}

/** 찾아보기에서 레슨 제목으로 찾을 때 한 번에 보여 주는 수. 용어 카드가 아래로 너무 밀리지 않게 한다 */
export const LESSON_HITS = 5;

/**
 * 레슨 제목으로 찾는다. 찾아보기의 같은 입력 칸에서 용어와 함께 찾는다: 찾는 사람은 그것이 용어인지 레슨인지 가리지 않는다.
 * 용어와 같은 규칙이다: 검색어 전체가 제목에 맞으면 그대로 쓰고(같으면 100, 시작하면 60, 들어 있으면 40),
 * 아니면 낱말마다 찾아 가장 많이 맞은 레슨만 둔다. 검색어가 없으면 아무것도 보여 주지 않는다 (레슨 목록은 레슨 화면에 있다).
 * 과정 이름은 보지 않는다: "JPA"로 찾았을 때 그 과정의 레슨이 모두 나와 용어를 가리기 때문이다
 */
export function searchLessons<T extends { title: string }>(lessons: T[], input: string): T[] {
  const q = normTerm(input);
  if (!q) return [];
  const titles = lessons.map((lesson, i) => ({ lesson, i, title: normTerm(lesson.title) }));
  const scoreTitle = (title: string, w: string) => (title === w ? 100 : title.startsWith(w) ? 60 : title.includes(w) ? 40 : 0);
  const top = (xs: { lesson: T; i: number; m: number; s: number }[]) =>
    xs
      .filter((x) => x.s > 0)
      .sort((a, b) => b.m - a.m || b.s - a.s || a.i - b.i)
      .slice(0, LESSON_HITS)
      .map((x) => x.lesson);

  const whole = titles.map((t) => ({ lesson: t.lesson, i: t.i, m: 1, s: scoreTitle(t.title, q) }));
  if (whole.some((x) => x.s > 0)) return top(whole);

  const words = input
    .split(/\s+/)
    .map(normTerm)
    .filter((w) => w && !ASKING.has(w) && !ASKING.has(stripParticle(w)))
    .map((w) => [...new Set([w, stripParticle(w)])]);
  const counted = titles.map((t) => {
    const hit = words.map((forms) => Math.max(...forms.map((f) => scoreTitle(t.title, f)))).filter((s) => s > 0);
    return { lesson: t.lesson, i: t.i, m: hit.length, s: hit.reduce((a, b) => a + b, 0) };
  });
  const most = Math.max(0, ...counted.map((x) => x.m));
  return top(counted.filter((x) => x.m === most));
}
