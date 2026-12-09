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
