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

  it("문장으로 물어도 조사와 묻는 말을 떼고 찾는다", () => {
    expect(search(cards, "em.persist()가 무슨 일을 하지?").map((c) => c.key)).toEqual(["persist"]);
    expect(search(cards, "변경 감지가 뭐야").map((c) => c.key)).toEqual(["dirty"]);
    expect(search(cards, "N+1 해결").map((c) => c.key)).toEqual(["n-plus-1"]);
  });

  it("낱말마다 찾을 때는 이름에 맞은 카드를 요약에만 맞은 카드보다 앞에 둔다", () => {
    const more = [...cards, card("context", "영속성 컨텍스트", [], "persist한 엔티티를 담아 두는 곳이에요.")];
    expect(search(more, "persist가 뭐였지").map((c) => c.key)).toEqual(["persist", "context"]);
  });

  it("기호만 친 검색어는 기호째 이름과 비교한다", () => {
    const symbols = [...cards, card("eq", "==", ["==와 equals"], "참조를 비교해요."), card("lambda", "람다", ["->"], "함수를 값으로 넘겨요.")];
    expect(search(symbols, "==").map((c) => c.key)).toEqual(["eq"]);
    expect(search(symbols, "->").map((c) => c.key)).toEqual(["lambda"]);
  });

  it("기호까지 같은 이름이 있으면 그 카드를 먼저 둔다", () => {
    const tie = [card("constraints", "제약 조건", ["NOT NULL"], "열에 거는 규칙이에요."), card("not-blank", "@NotBlank", ["@NotNull"], "요청 값을 검사해요.")];
    expect(search(tie, "@NotNull").map((c) => c.key)).toEqual(["not-blank", "constraints"]);
    expect(search(tie, "NOT NULL").map((c) => c.key)).toEqual(["constraints", "not-blank"]);
  });
});
