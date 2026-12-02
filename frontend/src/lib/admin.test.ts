import { describe, expect, it } from "vitest";
import { compactNumber, formatWon, kstDateTime, monthDay, ratePercent } from "./admin";

describe("ratePercent", () => {
  it("잴 수 있는 사람이 없으면 null, 있으면 반올림한 백분율", () => {
    expect(ratePercent({ returned: 0, eligible: 0 })).toBeNull();
    expect(ratePercent({ returned: 0, eligible: 3 })).toBe(0);
    expect(ratePercent({ returned: 2, eligible: 3 })).toBe(67);
  });
});

describe("formatWon", () => {
  it("1원보다 적으면 1원 미만, 그 밖에는 원 단위로 반올림한다", () => {
    expect(formatWon(0)).toBe("0원");
    expect(formatWon(0.84)).toBe("1원 미만");
    expect(formatWon(210.84)).toBe("211원");
    expect(formatWon(15_300.2)).toBe("15,300원");
  });
});

describe("compactNumber", () => {
  it("만과 억 단위로 줄인다", () => {
    expect(compactNumber(9_999)).toBe("9,999");
    expect(compactNumber(612_400)).toBe("61.2만");
    expect(compactNumber(1_003_500)).toBe("100만");
    expect(compactNumber(250_000_000)).toBe("2.5억");
  });
});

describe("날짜", () => {
  it("서비스 날짜는 월과 일로, 시각은 한국 시간으로 보여 준다", () => {
    expect(monthDay("2026-11-30")).toBe("11월 30일");
    // UTC 15:05는 한국 시간으로 다음 날 0:05
    expect(kstDateTime("2026-12-01T15:05:00Z")).toBe("12월 2일 0:05");
  });
});
