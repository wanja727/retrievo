import { describe, expect, it } from "vitest";
import { addSeen, shouldNudge } from "./guestLessons";

describe("addSeen", () => {
  it("처음 읽은 레슨을 더한다", () => {
    expect(addSeen([], "jpa-n-plus-1")).toEqual(["jpa-n-plus-1"]);
    expect(addSeen(["a"], "b")).toEqual(["a", "b"]);
  });

  it("같은 레슨을 다시 열어도 한 번만 센다", () => {
    expect(addSeen(["a", "b"], "a")).toEqual(["a", "b"]);
  });

  it("상한을 넘으면 오래된 것부터 버린다", () => {
    const many = Array.from({ length: 30 }, (_, i) => `l${i}`);
    const next = addSeen(many, "new");
    expect(next).toHaveLength(30);
    expect(next[0]).toBe("l1");
    expect(next.at(-1)).toBe("new");
  });
});

describe("shouldNudge", () => {
  it("첫 레슨에서는 절반을 읽기 전에 보이지 않는다", () => {
    expect(shouldNudge(1, false)).toBe(false);
  });

  it("첫 레슨에서도 절반을 읽으면 보인다", () => {
    expect(shouldNudge(1, true)).toBe(true);
  });

  it("두 번째 레슨부터는 읽기 전에도 보인다", () => {
    expect(shouldNudge(2, false)).toBe(true);
    expect(shouldNudge(5, false)).toBe(true);
  });

  it("닫아서 0이 되면 절반을 읽어도 보이지 않는다", () => {
    expect(shouldNudge(0, false)).toBe(false);
    expect(shouldNudge(0, true)).toBe(false);
  });
});
