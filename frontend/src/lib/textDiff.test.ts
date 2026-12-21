import { describe, expect, it } from "vitest";
import { diffWords } from "./textDiff";

const join = (parts: { text: string }[]) => parts.map((p) => p.text).join("");
const changed = (parts: { text: string; changed: boolean }[]) => parts.filter((p) => p.changed).map((p) => p.text);

describe("diffWords", () => {
  it("바뀐 낱말만 표시하고, 다시 이으면 원래 문장이다", () => {
    const before = "새 요청은 스레드 풀의 대기 줄에서 기다려요";
    const after = "새 요청은 스레드 풀의 대기열에서 기다려요";
    const diff = diffWords(before, after);
    expect(join(diff.before)).toBe(before);
    expect(join(diff.after)).toBe(after);
    expect(changed(diff.before)).toEqual(["대기 줄에서"]);
    expect(changed(diff.after)).toEqual(["대기열에서"]);
  });

  it("넣기만 했으면 전에는 바뀐 곳이 없다", () => {
    const diff = diffWords("id에 빈 번호가 생겨요", "id 중간에 빈 번호가 생겨요");
    expect(changed(diff.after)).toEqual(["id 중간에"]);
    expect(changed(diff.before)).toEqual(["id에"]);
    expect(changed(diffWords("답", "답 더하기").before)).toEqual([]);
  });

  it("같으면 바뀐 곳이 없고, 비어 있어도 된다", () => {
    expect(changed(diffWords("그대로예요", "그대로예요").after)).toEqual([]);
    expect(diffWords("", "새 문장").after).toEqual([{ text: "새 문장", changed: true }]);
    expect(diffWords("", "").before).toEqual([]);
  });
});
