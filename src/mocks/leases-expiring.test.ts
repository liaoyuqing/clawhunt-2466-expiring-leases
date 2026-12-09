import { describe, expect, it } from "vitest";
import { cloneMockLeases } from "./leases-expiring";
import { dueTone, remainingDays } from "../utils/lease-days";

describe("mock 数据", () => {
  const rows = cloneMockLeases();

  it("至少 25 条虚构租约", () => {
    expect(rows.length).toBeGreaterThanOrEqual(25);
  });

  it("覆盖红 / 橙 / 默认三种颜色区间", () => {
    const now = new Date();
    const tones = new Set(rows.map((r) => dueTone(remainingDays(r.leaseEndDate, now))));
    expect(tones.has("red")).toBe(true);
    expect(tones.has("orange")).toBe(true);
    expect(tones.has("default")).toBe(true);
  });

  it("按 7 / 15 / 30 天窗口统计：三档都非空，30 天窗口多于 25 条", () => {
    const now = new Date();
    const days = rows.map((r) => remainingDays(r.leaseEndDate, now));
    const inWindow = (w: number) => days.filter((d) => d <= w).length;
    const red = days.filter((d) => dueTone(d) === "red").length;
    const orange = days.filter((d) => dueTone(d) === "orange").length;
    const plain = days.filter((d) => dueTone(d) === "default" && d <= 30).length;
    expect(red).toBeGreaterThan(0);
    expect(orange).toBeGreaterThan(0);
    expect(plain).toBeGreaterThan(0);
    expect(inWindow(7)).toBeGreaterThan(0);
    expect(inWindow(15)).toBeGreaterThan(inWindow(7));
    expect(inWindow(30)).toBeGreaterThanOrEqual(25);
    // 默认档可能含已过期以外、16-30 天之外的行；三档合计 = 30 天窗口行数 + 默认档中超出 30 天的行
    const defaultBeyond = days.filter((d) => dueTone(d) === "default" && d > 30).length;
    expect(red + orange + plain + defaultBeyond).toBe(rows.length);
  });

  it("包含 3 天内已提醒的行（提醒冷却用例）", () => {
    const now = Date.now();
    const cooling = rows.filter((r) => r.lastRemindedAt && now - new Date(r.lastRemindedAt).getTime() < 3 * 24 * 3600 * 1000);
    expect(cooling.length).toBeGreaterThan(0);
  });

  it("cloneMockLeases 返回副本，行对象互不影响", () => {
    const a = cloneMockLeases();
    a[0].companyName = "被改动";
    expect(cloneMockLeases()[0].companyName).not.toBe("被改动");
  });

  it("企业名都带（虚构）标注，工位数为正整数", () => {
    for (const row of rows) {
      expect(row.companyName).toContain("(虚构)");
      expect(Number.isInteger(row.seatCount) && row.seatCount > 0).toBe(true);
    }
  });
});
