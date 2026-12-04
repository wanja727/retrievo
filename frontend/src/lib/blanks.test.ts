import { describe, expect, it } from "vitest";
import {
  blankPoints,
  blanksOf,
  blankWidth,
  gradePoint,
  hintFor,
  hintRest,
  isRight,
  isRightSoFar,
  scriptOf,
  slotsLeft,
  markOf,
  normalize,
  parseBlankPoint,
  plainOf,
  rightCount,
  shownAnswer,
  type Blank,
} from "./blanks";

const blank = (...answers: string[]): Blank => ({ answers });

describe("빈칸 표시 읽기", () => {
  const marked = "전부 {반영|커밋}하거나 전부 {취소|롤백|되돌림}하는 작업 단위예요 (ACID의 원자성이에요)";

  it("표시를 걷어 내면 원래 문장이다", () => {
    expect(plainOf(marked)).toBe("전부 반영하거나 전부 취소하는 작업 단위예요 (ACID의 원자성이에요)");
  });

  it("글과 빈칸으로 나누고 문장 끝 괄호는 덧붙임으로 뗀다", () => {
    const point = parseBlankPoint(marked);
    expect(point.parts).toEqual([
      "전부 ",
      { answers: ["반영", "커밋"] },
      "하거나 전부 ",
      { answers: ["취소", "롤백", "되돌림"] },
      "하는 작업 단위예요",
    ]);
    expect(point.aside).toBe("ACID의 원자성이에요");
    expect(blanksOf(point)).toHaveLength(2);
  });

  it("문장이 빈칸으로 시작하거나 끝나도 된다", () => {
    expect(parseBlankPoint("{id}만 알아요").parts).toEqual([{ answers: ["id"] }, "만 알아요"]);
    expect(parseBlankPoint("돌려주는 것은 {DTO}").parts).toEqual(["돌려주는 것은 ", { answers: ["DTO"] }]);
  });
});

describe("빈칸 카드로 낼 수 있는지", () => {
  const card = { lessonKey: "tx", anchor: "q1", points: ["전부 반영하거나 전부 취소해요", "커밋하면 남아요 (지속성)"] };
  const specs = { "tx/q1": ["전부 {반영}하거나 전부 {취소|롤백}해요", "{커밋|commit}하면 남아요 (지속성)"] };

  it("표시를 걷어 낸 문장이 포인트와 같으면 빈칸 카드다", () => {
    const points = blankPoints(card, specs);
    expect(points).toHaveLength(2);
    expect(points?.[1].aside).toBe("지속성");
  });

  it("적어 둔 것이 없는 질문은 뒤집는 카드다", () => {
    expect(blankPoints({ ...card, anchor: "q2" }, specs)).toBeNull();
  });

  it("포인트가 고쳐져 글이 달라지면 뒤집는 카드로 돌아간다", () => {
    expect(blankPoints({ ...card, points: ["전부 반영하거나 모두 취소해요", card.points[1]] }, specs)).toBeNull();
    expect(blankPoints({ ...card, points: [card.points[0]] }, specs)).toBeNull();
  });

  it("빈칸 없는 포인트가 하나라도 있으면 뒤집는 카드다", () => {
    expect(blankPoints(card, { "tx/q1": [specs["tx/q1"][0], "커밋하면 남아요 (지속성)"] })).toBeNull();
  });
});

describe("답 맞추기", () => {
  it("같은 뜻으로 적어 둔 답을 모두 받는다", () => {
    const b = blank("취소", "롤백", "되돌림");
    expect(isRight("취소", b)).toBe(true);
    expect(isRight("롤백", b)).toBe(true);
    expect(isRight("되돌림", b)).toBe(true);
    expect(isRight("삭제", b)).toBe(false);
  });

  it("띄어쓰기는 무시한다", () => {
    const b = blank("영속성 컨텍스트");
    expect(isRight("영속성컨텍스트", b)).toBe(true);
    expect(isRight(" 영속성  컨텍스트 ", b)).toBe(true);
    expect(isRight("영속 컨텍스트", b)).toBe(false);
  });

  it("영문 대소문자는 무시한다", () => {
    expect(isRight("dto", blank("DTO"))).toBe(true);
    expect(isRight("Fetch Join", blank("fetch join"))).toBe(true);
    expect(isRight("FLUSH", blank("flush", "플러시"))).toBe(true);
  });

  it("코드 표시와 낱말을 잇는 기호는 무시한다", () => {
    expect(isRight("version", blank("`@Version`"))).toBe(true);
    expect(isRight("@Version", blank("`@Version`"))).toBe(true);
    expect(isRight("single table", blank("SINGLE_TABLE"))).toBe(true);
    expect(normalize("`mappedBy`")).toBe("mappedby");
  });

  it("비워 두면 틀린 것이다", () => {
    expect(isRight("", blank("DTO"))).toBe(false);
    expect(isRight("   ", blank("DTO"))).toBe(false);
  });

  it("조합형으로 들어온 한글도 같은 글자로 본다", () => {
    expect(isRight("스냅샷".normalize("NFD"), blank("스냅샷"))).toBe(true);
  });
});

describe("적는 도중의 판정", () => {
  it("조합하는 중에는 답과 같아도 판정하지 않는다", () => {
    const b = blank("커밋");
    expect(isRightSoFar("커밋", b, true)).toBe(false);
    expect(isRightSoFar("커밋", b, false)).toBe(true);
  });

  it("조합이 끝나기 전의 낱자와 덜 적은 말은 맞은 것이 아니다", () => {
    const b = blank("스냅샷");
    expect(isRightSoFar("ㅅ", b, false)).toBe(false);
    expect(isRightSoFar("스냅", b, false)).toBe(false);
    expect(isRightSoFar("스냅샤", b, false)).toBe(false);
  });

  it("답 하나가 다른 답의 앞부분이면 짧은 답에서 먼저 맞는다. 조합 중에는 거기서 잠기지 않는다", () => {
    const b = blank("커밋", "커밋하다");
    expect(isRightSoFar("커밋", b, true)).toBe(false);
    expect(isRightSoFar("커밋", b, false)).toBe(true);
    expect(isRightSoFar("커밋하", b, false)).toBe(false);
    expect(isRightSoFar("커밋하다", b, true)).toBe(false);
    expect(isRightSoFar("커밋하다", b, false)).toBe(true);
  });

  it("띄어 쓰는 답은 띄기 전의 앞부분도 받는 답일 때만 먼저 켜진다", () => {
    const b = blank("쿼리 수", "쿼리");
    expect(isRightSoFar("쿼리 ", b, false)).toBe(true);
    expect(isRightSoFar("쿼리 수", b, false)).toBe(true);
    expect(isRightSoFar("영속성 ", blank("영속성 컨텍스트"), false)).toBe(false);
  });

  it("두 표기가 모두 쓰이는 이름은 어느 쪽으로 적어도 받는다", () => {
    const b = blank("Hibernate", "하이버네이트");
    expect(isRightSoFar("hibernate", b, false)).toBe(true);
    expect(isRightSoFar("하이버네이트", b, false)).toBe(true);
    expect(isRightSoFar("하이버", b, false)).toBe(false);
  });
});

describe("칸 안의 힌트와 글자 표시", () => {
  it("적은 글자만큼 힌트의 앞을 걷어 낸다", () => {
    expect(hintRest("ㅅㄴㅅ", "")).toBe("ㅅㄴㅅ");
    expect(hintRest("ㅅㄴㅅ", "스")).toBe("ㄴㅅ");
    expect(hintRest("ㅅㄴㅅ", "스냅ㅅ")).toBe("");
    expect(hintRest("ㅅㄴㅅ", "스냅샷이")).toBe("");
    expect(hintRest("f····", "fl")).toBe("···");
  });

  it("띄어쓰기는 세지 않아서 붙여 적어도 밀리지 않는다", () => {
    expect(hintRest("ㅆㄱ ㅈㅇ", "쓰기")).toBe(" ㅈㅇ");
    expect(hintRest("ㅆㄱ ㅈㅇ", "쓰기 ")).toBe("ㅈㅇ");
    expect(hintRest("ㅆㄱ ㅈㅇ", "쓰기지")).toBe("ㅇ");
    expect(hintRest("ㅆㄱ ㅈㅇ", "쓰기 지")).toBe("ㅇ");
  });

  it("문장에 원래 있던 말로 한글, 영문, 숫자를 가른다", () => {
    expect(scriptOf(blank("스냅샷", "snapshot"))).toBe("ko");
    expect(scriptOf(blank("1차 캐시"))).toBe("ko");
    expect(scriptOf(blank("Hibernate", "하이버네이트"))).toBe("en");
    expect(scriptOf(blank("`@Version`", "버전"))).toBe("en");
    expect(scriptOf(blank("50", "오십"))).toBe("num");
  });
});

describe("글자 수 밑줄", () => {
  const shows = (b: Blank, level: 0 | 1 | 2, typed: string) => slotsLeft(b, level, typed).map((s) => s.show);

  it("힌트가 없어도 글자 수만큼 빈 자리가 있다", () => {
    expect(shows(blank("스냅샷"), 0, "")).toEqual(["", "", ""]);
    expect(shows(blank("flush"), 0, "")).toHaveLength(5);
  });

  it("띄어쓰기는 밑줄 없는 틈이다", () => {
    expect(shows(blank("쓰기 지연"), 0, "")).toEqual(["", "", " ", "", ""]);
  });

  it("적은 만큼 앞에서부터 사라지고, 다 적으면 남지 않는다", () => {
    expect(shows(blank("스냅샷"), 0, "스")).toEqual(["", ""]);
    expect(shows(blank("스냅샷"), 0, "스냅샷")).toEqual([]);
    expect(shows(blank("스냅샷"), 0, "스냅샷이에요")).toEqual([]);
  });

  it("힌트를 보면 그 자리에 초성과 첫 글자가 올라온다", () => {
    expect(shows(blank("스냅샷"), 1, "")).toEqual(["ㅅ", "ㄴ", "ㅅ"]);
    expect(shows(blank("스냅샷"), 2, "")).toEqual(["스", "ㄴ", "ㅅ"]);
    expect(shows(blank("flush"), 1, "f")).toEqual(["", "", "", ""]);
  });

  it("한글 자리는 영문 자리보다 넓다", () => {
    expect(slotsLeft(blank("스냅샷"), 0, "")[0].width).toBe(1);
    expect(slotsLeft(blank("flush"), 0, "")[0].width).toBeLessThan(1);
  });
});

describe("힌트", () => {
  it("한글은 초성, 그다음은 첫 글자까지 보인다", () => {
    const b = blank("스냅샷", "snapshot");
    expect(hintFor(b, 0)).toBe("");
    expect(hintFor(b, 1)).toBe("ㅅㄴㅅ");
    expect(hintFor(b, 2)).toBe("스ㄴㅅ");
  });

  it("쌍자음과 띄어쓰기를 그대로 살린다", () => {
    expect(hintFor(blank("쓰기 지연"), 1)).toBe("ㅆㄱ ㅈㅇ");
    expect(hintFor(blank("쓰기 지연"), 2)).toBe("쓰ㄱ ㅈㅇ");
  });

  it("한글에 섞인 숫자는 그대로 보인다", () => {
    expect(hintFor(blank("1차 캐시"), 1)).toBe("1ㅊ ㅋㅅ");
  });

  it("영문은 첫 글자, 그다음은 둘째 글자까지 보이고 나머지는 점이다", () => {
    expect(hintFor(blank("flush"), 1)).toBe("f····");
    expect(hintFor(blank("flush"), 2)).toBe("fl···");
    expect(hintFor(blank("fetch join"), 1)).toBe("f···· ····");
  });

  it("코드 표시는 힌트와 정답에 보이지 않는다", () => {
    expect(shownAnswer(blank("`mappedBy`"))).toBe("mappedBy");
    expect(hintFor(blank("`mappedBy`"), 1)).toBe("m·······");
  });
});

describe("빈칸의 너비", () => {
  it("글자가 많을수록 넓다", () => {
    expect(blankWidth(blank("영속성 컨텍스트"))).toBeGreaterThan(blankWidth(blank("스냅샷")));
    expect(blankWidth(blank("스냅샷"))).toBe(3);
  });

  it("영문은 한글보다 좁게 잡고, 아주 짧아도 누를 만큼은 준다", () => {
    expect(blankWidth(blank("flush"))).toBeLessThan(blankWidth(blank("플러시커밋")));
    expect(blankWidth(blank("id"))).toBe(1.6);
  });
});

describe("표시 매기기", () => {
  const point = parseBlankPoint("{INSERT}, {UPDATE} 순서예요");

  it("모든 빈칸을 힌트 없이 맞히면 기억났어요다", () => {
    const results = [gradePoint(point, ["insert", "update"], 0)];
    expect(results[0]).toEqual({ right: [true, true], hinted: false });
    expect(markOf(results)).toBe("known");
    expect(rightCount(results)).toEqual({ right: 2, total: 2 });
  });

  it("하나라도 틀리거나 비우면 가물가물해요다", () => {
    const results = [gradePoint(point, ["insert"], 0)];
    expect(results[0].right).toEqual([true, false]);
    expect(markOf(results)).toBe("hazy");
    expect(rightCount(results)).toEqual({ right: 1, total: 2 });
  });

  it("힌트를 본 포인트는 맞혔어도 가물가물해요다", () => {
    const other = parseBlankPoint("{DTO}를 돌려줘요");
    const results = [gradePoint(point, ["insert", "update"], 1), gradePoint(other, ["dto"], 0)];
    expect(rightCount(results)).toEqual({ right: 3, total: 3 });
    expect(markOf(results)).toBe("hazy");
  });
});
