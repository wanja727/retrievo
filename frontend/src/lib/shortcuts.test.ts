import { describe, expect, it } from "vitest";
import { choiceIndex, digitOf, letterRange, oxOf, toggleLine } from "./shortcuts";

describe("choiceIndex", () => {
  it("글자와 숫자가 같은 자리를 가리킨다", () => {
    expect(choiceIndex("KeyA", 4)).toBe(0);
    expect(choiceIndex("KeyD", 4)).toBe(3);
    expect(choiceIndex("Digit1", 4)).toBe(0);
    expect(choiceIndex("Numpad4", 4)).toBe(3);
  });

  it("보기 수를 넘는 키는 고르지 않는다", () => {
    expect(choiceIndex("KeyE", 4)).toBeNull();
    expect(choiceIndex("Digit5", 4)).toBeNull();
    expect(choiceIndex("Digit0", 4)).toBeNull();
  });

  it("보기와 상관없는 키는 고르지 않는다", () => {
    expect(choiceIndex("KeyO", 4)).toBeNull();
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

describe("letterRange", () => {
  it("보기 수에 맞춰 범위를 적는다", () => {
    expect(letterRange(4)).toBe("A~D");
    expect(letterRange(2)).toBe("A~B");
    expect(letterRange(1)).toBe("A");
  });
});
