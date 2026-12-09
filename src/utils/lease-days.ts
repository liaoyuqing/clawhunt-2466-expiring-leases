import type { DueTone, LeaseRow } from "../types/lease";
import { diffInCalendarDays, toMillis } from "./date";

/** 提醒冷却期：3 天内已提醒则不可再次提醒。 */
export const REMIND_COOLDOWN_DAYS = 3;

/** 剩余天数着色规则：<=7 红、8-15 橙、16-30 默认（闭区间，0 与负天数按红）。 */
export function dueTone(days: number): DueTone {
  if (days <= 7) return "red";
  if (days <= 15) return "orange";
  return "default";
}

/** 剩余天数：到期日与今天按自然日相减，可正可负。 */
export function remainingDays(endDate: string, now: Date): number {
  return diffInCalendarDays(endDate, now);
}

export interface RemindState {
  /** 是否在冷却期内 */
  cooling: boolean;
  /** 冷却期内显示的下次可提醒日期 YYYY-MM-DD */
  nextRemindDate: string | null;
  /** Tooltip / 提示文案 */
  hint: string;
}

/** 根据最近一次提醒时间推断按钮状态（now 可注入，便于测试）。 */
export function getRemindState(row: Pick<LeaseRow, "lastRemindedAt">, now: Date): RemindState {
  if (!row.lastRemindedAt) {
    return { cooling: false, nextRemindDate: null, hint: "" };
  }
  const elapsedMs = toMillis(now) - toMillis(row.lastRemindedAt);
  const cooldownMs = REMIND_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  if (elapsedMs < cooldownMs) {
    const next = new Date(toMillis(row.lastRemindedAt) + cooldownMs);
    const y = next.getFullYear();
    const m = String(next.getMonth() + 1).padStart(2, "0");
    const d = String(next.getDate()).padStart(2, "0");
    const nextRemindDate = `${y}-${m}-${d}`;
    return { cooling: true, nextRemindDate, hint: `可于 ${nextRemindDate} 再次提醒` };
  }
  return { cooling: false, nextRemindDate: null, hint: "" };
}

/** 429 限流提示文案（与冷却期文案一致）。 */
export function rateLimitedHint(nextRemindDate: string | null): string {
  return nextRemindDate ? `可于 ${nextRemindDate} 再次提醒` : "会员经理已在提醒冷却期内，请稍后重试";
}
