import { describe, expect, it } from "vitest";
import { dueTone, getRemindState, remainingDays } from "../utils/lease-days";

const NOW = new Date("2026-12-09T10:00:00+08:00");

describe("剩余天数与着色档位（AC1）", () => {
  it("remainingDays 按自然日计算", () => {
    expect(remainingDays("2026-12-16", NOW)).toBe(7);
    expect(remainingDays("2026-12-17", NOW)).toBe(8);
    expect(remainingDays("2026-12-25", NOW)).toBe(16);
    expect(remainingDays("2026-12-09", NOW)).toBe(0);
    expect(remainingDays("2026-12-08", NOW)).toBe(-1);
  });

  it.each([
    [-3, "red"],
    [0, "red"],
    [7, "red"],
    [8, "orange"],
    [15, "orange"],
    [16, "default"],
    [30, "default"],
    [31, "default"],
  ])("剩余 %i 天 -> %s", (days, tone) => {
    expect(dueTone(days as number)).toBe(tone);
  });
});

describe("提醒冷却（AC2）", () => {
  it("从未提醒：可用", () => {
    expect(getRemindState({ lastRemindedAt: null }, NOW)).toEqual({ cooling: false, nextRemindDate: null, hint: "" });
  });

  it("3 天内已提醒：禁用 + 下次可提醒日期 = 最近提醒 + 3 天", () => {
    const state = getRemindState({ lastRemindedAt: "2026-12-08T21:30:00+08:00" }, NOW);
    expect(state.cooling).toBe(true);
    expect(state.nextRemindDate).toBe("2026-12-11");
    expect(state.hint).toBe("可于 2026-12-11 再次提醒");
  });

  it("恰好满 3 天：恢复可用", () => {
    expect(getRemindState({ lastRemindedAt: "2026-12-06T10:00:00+08:00" }, NOW).cooling).toBe(false);
  });
});
