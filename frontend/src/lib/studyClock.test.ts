import { describe, expect, it } from "vitest";
import { IDLE_MS, isStudyPath, newClock, take, tick, touch } from "./studyClock";

describe("isStudyPath", () => {
  it("레슨 본문, 복습, 카드 복습, 면접 대비만 센다", () => {
    expect(["/lessons/jpa-n-plus-1", "/check", "/cards", "/interview"].map(isStudyPath)).toEqual([true, true, true, true]);
    expect(["/", "/lessons", "/report", "/me", "/checkout"].map(isStudyPath)).toEqual([false, false, false, false, false]);
  });
});

describe("tick", () => {
  it("세는 동안 흐른 시간을 더하고, 다시 세기 시작한 첫 틱은 더하지 않는다", () => {
    let clock = newClock(0);
    clock = tick(clock, 0, true);
    clock = tick(clock, 1000, true);
    clock = tick(clock, 2000, true);
    expect(clock.pending).toBe(2000);
    // 화면이 가려진 동안은 세지 않는다
    clock = tick(clock, 3000, false);
    clock = tick(touch(clock, 60_000), 60_000, true);
    expect(clock.pending).toBe(2000);
    clock = tick(clock, 61_000, true);
    expect(clock.pending).toBe(3000);
  });

  it("조작이 한동안 없으면 멈추고, 조작하면 다시 센다", () => {
    let clock = tick(newClock(0), 0, true);
    clock = tick(clock, IDLE_MS, true);
    clock = tick(clock, IDLE_MS + 1000, true);
    const stopped = clock.pending;
    clock = tick(clock, IDLE_MS + 2000, true);
    expect(clock.pending).toBe(stopped);
    clock = tick(touch(clock, IDLE_MS + 3000), IDLE_MS + 3000, true);
    clock = tick(clock, IDLE_MS + 4000, true);
    expect(clock.pending).toBe(stopped + 1000);
  });

  it("기기가 잠들었다 깨어나 틱이 벌어져도 한 번에 5초까지만 더한다", () => {
    let clock = tick(newClock(0), 0, true);
    clock = tick(touch(clock, 90_000), 90_000, true);
    expect(clock.pending).toBe(5000);
  });
});

describe("take", () => {
  it("초 단위로 떼어 내고 나머지는 남긴다", () => {
    const { seconds, clock } = take({ pending: 31_400, lastTick: 0, lastActive: 0 });
    expect(seconds).toBe(31);
    expect(clock.pending).toBe(400);
  });

  it("한 번에 300초까지만 뗀다", () => {
    const { seconds, clock } = take({ pending: 400_000, lastTick: 0, lastActive: 0 });
    expect(seconds).toBe(300);
    expect(clock.pending).toBe(100_000);
  });
});
