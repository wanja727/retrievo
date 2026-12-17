import { describe, expect, it } from "vitest";
import { choiceIndex, choiceKeys, digitOf, oxOf, toggleLine } from "./shortcuts";

describe("choiceIndex", () => {
  it("숫자와 가운데 줄의 글자가 같은 자리를 가리킨다", () => {
    expect(choiceIndex("KeyA", 4)).toBe(0);
    expect(choiceIndex("KeyS", 4)).toBe(1);
    expect(choiceIndex("KeyD", 4)).toBe(2);
    expect(choiceIndex("KeyF", 4)).toBe(3);
    expect(choiceIndex("Digit1", 4)).toBe(0);
    expect(choiceIndex("Numpad4", 4)).toBe(3);
  });

  it("보기 수를 넘는 키는 고르지 않는다", () => {
    expect(choiceIndex("KeyF", 3)).toBeNull();
    expect(choiceIndex("Digit5", 5)).toBe(4);
    expect(choiceIndex("Digit5", 4)).toBeNull();
    expect(choiceIndex("Digit0", 4)).toBeNull();
  });

  it("보기와 상관없는 키는 고르지 않는다", () => {
    expect(choiceIndex("KeyO", 4)).toBeNull();
    // 보기에 A, B, C, D를 붙이던 때의 글자 키는 이제 쓰지 않는다
    expect(choiceIndex("KeyB", 4)).toBeNull();
    expect(choiceIndex("KeyC", 4)).toBeNull();
    expect(choiceIndex("Enter", 4)).toBeNull();
    expect(choiceIndex("Space", 4)).toBeNull();
  });
});

describe("digitOf", () => {
  it("1~9만 읽는다", () => {
    expect(digitOf("Digit7")).toBe(7);
    expect(digitOf("Numpad9")).toBe(9);
    expect(digitOf("Digit0")).toBeNull();
    expect(digitOf("KeyA")).toBeNull();
  });
});

describe("oxOf", () => {
  it("O와 X만 읽는다", () => {
    expect(oxOf("KeyO")).toBe("O");
    expect(oxOf("KeyX")).toBe("X");
    expect(oxOf("KeyA")).toBeNull();
  });
});

describe("toggleLine", () => {
  it("없는 줄은 넣고 있는 줄은 뺀다", () => {
    expect(toggleLine(null, 3)).toBe("3");
    expect(toggleLine("3", 1)).toBe("1,3");
    expect(toggleLine("1,3", 3)).toBe("1");
  });

  it("남은 줄이 없으면 null이다", () => {
    expect(toggleLine("2", 2)).toBeNull();
  });
});

describe("choiceKeys", () => {
  it("보기 수에 맞춰 키를 적는다", () => {
    expect(choiceKeys(4)).toBe("1~4나 A, S, D, F");
    expect(choiceKeys(2)).toBe("1~2나 A, S");
    expect(choiceKeys(5)).toBe("1~5나 A, S, D, F");
    expect(choiceKeys(3)).toBe("1~3이나 A, S, D");
    expect(choiceKeys(1)).toBe("1이나 A");
  });
});
