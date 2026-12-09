import type { ExpiryWindow, LeaseFilters, LeaseRow } from "../types/lease";
import { remainingDays } from "./lease-days";

export const DEFAULT_FILTERS: LeaseFilters = {
  siteCode: null,
  expiryWindow: 30,
  floor: null,
  productType: null,
  keyword: "",
};

/** 筛选（纯函数）：会所 / 到期窗口 / 楼层 / 产品类型 / 关键词，按到期日升序。 */
export function filterLeases(rows: LeaseRow[], filters: LeaseFilters, now: Date): LeaseRow[] {
  const kw = filters.keyword.trim().toLowerCase();
  return rows
    .filter((row) => {
      if (filters.siteCode && row.siteCode !== filters.siteCode) return false;
      if (filters.floor && row.floor !== filters.floor) return false;
      if (filters.productType && row.productType !== filters.productType) return false;
      if (kw && !row.companyName.toLowerCase().includes(kw)) return false;
      const days = remainingDays(row.leaseEndDate, now);
      return days <= filters.expiryWindow;
    })
    .sort((a, b) => (a.leaseEndDate < b.leaseEndDate ? -1 : a.leaseEndDate > b.leaseEndDate ? 1 : 0));
}

export function uniqueValues<T, K extends keyof T>(rows: T[], key: K): string[] {
  const set = new Set<string>();
  for (const row of rows) set.add(String(row[key]));
  return Array.from(set).sort((a, b) => a.localeCompare(b, "zh-CN"));
}

export function windowLabel(w: ExpiryWindow): string {
  return `${w} 天内到期`;
}
