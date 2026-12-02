import { describe, expect, it } from "vitest";
import type { TermCard } from "./lessonData";
import { searchTerms as search } from "./termsSearch";

const place = { slug: "jpa-basics", at: "q1", lesson: "ORM과 JPA", where: "질문 1", title: "" };
const card = (key: string, name: string, aliases: string[], summary: string): TermCard => ({
  key,
  name,
  aliases,
  summary,
  draft: false,
  main: place,
  also: [],
});

const cards = [
  card("persist", "em.persist()", ["persist"], "엔티티를 영속성 컨텍스트에 넣어요."),
  card("dirty", "변경 감지", ["dirty checking"], "커밋할 때 바뀐 필드를 찾아 UPDATE를 보내요."),
  card("n-plus-1", "N+1 문제", [], "연관을 하나씩 읽느라 쿼리가 N번 더 나가요."),
];

describe("찾아보기 검색", () => {
  it("검색어가 없으면 모든 카드를 적힌 순서대로 보여 준다", () => {
    expect(search(cards, "  ").map((c) => c.key)).toEqual(["persist", "dirty", "n-plus-1"]);
  });

  it("기호와 대소문자를 무시하고 이름을 찾는다", () => {
    expect(search(cards, "Persist").map((c) => c.key)).toEqual(["persist"]);
    expect(search(cards, "n+1").map((c) => c.key)).toEqual(["n-plus-1"]);
  });

  it("이름에 맞는 카드를 요약에만 맞는 카드보다 앞에 둔다", () => {
    expect(search(cards, "변경").map((c) => c.key)).toEqual(["dirty"]);
    expect(search(cards, "쿼리").map((c) => c.key)).toEqual(["n-plus-1"]);
  });

  it("여러 낱말은 낱말마다 어딘가에 있으면 맞는다", () => {
    expect(search(cards, "커밋 UPDATE").map((c) => c.key)).toEqual(["dirty"]);
    expect(search(cards, "없는 말")).toEqual([]);
  });
});
