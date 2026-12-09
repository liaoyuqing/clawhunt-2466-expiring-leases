/**
 * 导出行的拼装规则：表头与逐行取值。
 * 页面「导出 CSV」与 Node 离线判据（scripts/csv-offline-check.mjs）共用，保证两边逐字节同源。
 */
import type { LeaseRow } from "../types/lease";
import { remainingDays } from "./lease-days";

export const CSV_HEADERS = [
  "企业名",
  "空间单元",
  "工位数",
  "租约到期日",
  "剩余天数",
  "合同编号",
  "原签约顾问",
  "交接的会员经理",
  "最近一次提醒时间",
];

/** 一行租约 → CSV 单元格数组（列顺序与 CSV_HEADERS 严格对应）。 */
export function toCsvRow(row: LeaseRow, now: Date): Array<string | number | null> {
  return [
    row.companyName,
    `${row.siteCode} ${row.unitCode}`,
    row.seatCount,
    row.leaseEndDate,
    remainingDays(row.leaseEndDate, now),
    row.contractNo,
    row.originalConsultant,
    row.memberManager,
    row.lastRemindedAt ? row.lastRemindedAt.replace("T", " ").slice(0, 16) : "",
  ];
}

/** 当前筛选结果 → CSV 行集合（导出的行 = 页面「共 N 条」的 N）。 */
export function toCsvRows(rows: LeaseRow[], now: Date): Array<Array<string | number | null>> {
  return rows.map((row) => toCsvRow(row, now));
}
