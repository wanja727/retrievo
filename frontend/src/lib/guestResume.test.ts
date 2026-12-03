import { describe, expect, it } from "vitest";
import {
  doneParam,
  isFresh,
  parseDoneParam,
  parseResume,
  reading,
  restarted,
  withAttempt,
  withDone,
} from "./guestResume";

const T = 1_000_000;
const attempt = (n: number) => ({ id: `id-${n}`, questionVersionId: n, selected: "1" });

describe("guestResume", () => {
  it("같은 레슨을 계속 읽으면 낸 답을 그대로 둔다", () => {
    const a = withAttempt(null, "jpa", attempt(1), T);
    const b = reading(a, "jpa", T + 10);
    expect(b.attempts).toHaveLength(1);
    expect(b.at).toBe(T + 10);
  });

  it("다른 레슨으로 가면 새로 시작한다", () => {
    const a = withDone(withAttempt(null, "jpa", attempt(1), T), "jpa", { total: 1, firstCorrect: 1 }, T);
    const b = reading(a, "tx", T + 10);
    expect(b).toEqual({ slug: "tx", at: T + 10, attempts: [], done: null });
  });

  it("문제를 다시 시작하면 앞서 낸 답을 버린다", () => {
    const a = withAttempt(null, "jpa", attempt(1), T);
    expect(restarted(a, "jpa", T + 1).attempts).toEqual([]);
  });

  it("답을 낸 순서대로 쌓는다 (틀린 답과 다시 맞힌 답 모두)", () => {
    const a = withAttempt(withAttempt(null, "jpa", attempt(1), T), "jpa", attempt(2), T + 1);
    expect(a.attempts.map((x) => x.questionVersionId)).toEqual([1, 2]);
  });

  it("한 시간이 지나면 쓰지 않는다", () => {
    const a = reading(null, "jpa", T);
    expect(isFresh(a, T + 60 * 60 * 1000)).toBe(true);
    expect(isFresh(a, T + 60 * 60 * 1000 + 1)).toBe(false);
    // 오래된 것 위에 답을 더하면 새로 시작한다
    expect(withAttempt(a, "jpa", attempt(9), T + 2 * 60 * 60 * 1000).attempts).toHaveLength(1);
  });

  it("저장된 글의 모양이 틀리면 없는 것으로 본다", () => {
    expect(parseResume(null)).toBeNull();
    expect(parseResume("{")).toBeNull();
    expect(parseResume('{"slug":1}')).toBeNull();
    const ok = parseResume(JSON.stringify(withDone(withAttempt(null, "jpa", attempt(1), T), "jpa", { total: 1, firstCorrect: 0 }, T)));
    expect(ok?.done).toEqual({ total: 1, firstCorrect: 0 });
    // 모양이 틀린 답은 걸러 낸다
    expect(parseResume('{"slug":"a","at":1,"attempts":[{"id":1}],"done":null}')?.attempts).toEqual([]);
  });

  it("주소의 done 값을 만들고 읽는다", () => {
    expect(doneParam({ total: 3, firstCorrect: 2 })).toBe("3-2");
    expect(parseDoneParam("3-2")).toEqual({ total: 3, firstCorrect: 2 });
    expect(parseDoneParam("2-3")).toBeNull();
    expect(parseDoneParam("0-0")).toBeNull();
    expect(parseDoneParam("abc")).toBeNull();
    expect(parseDoneParam(null)).toBeNull();
  });
});
