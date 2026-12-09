import { API } from "../config/routes";
import { cloneMockLeases } from "../mocks/leases-expiring";
import type { LeaseListResponse } from "../types/lease";

/**
 * 统一适配层：页面只依赖 LeaseApi 的两个方法，后端就绪后只改本文件。
 *   - listExpiringLeases   -> GET  /api/sales/leases/expiring（返回 { items, total }）
 *   - remindMemberManager  -> POST /api/sales/leases/{lease_id}/remind-member-manager
 *     200 { lastRemindedAt, nextRemindDate }；冷却期内 429 { code: "REMIND_COOLDOWN", nextRemindDate }
 */
export interface RemindResult {
  lastRemindedAt: string;
  nextRemindDate: string | null;
}

export interface LeaseApi {
  listExpiringLeases(): Promise<LeaseListResponse>;
  remindMemberManager(leaseId: string, now?: Date): Promise<RemindResult>;
}

/** 429 限流/冷却错误：携带下次可提醒日期。 */
export class RateLimitedError extends Error {
  readonly nextRemindDate: string | null;
  constructor(nextRemindDate: string | null) {
    super(`提醒接口返回 429，下次可提醒日期：${nextRemindDate ?? "未提供"}`);
    this.name = "RateLimitedError";
    this.nextRemindDate = nextRemindDate;
  }
}

/** 提醒冷却期（毫秒）。 */
export const COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toDateText(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 接口未就绪时的内存快照实现，语义对齐计划中的后端契约。 */
export function createMockLeaseApi(options: { latencyMs?: number } = {}): LeaseApi {
  const state = cloneMockLeases();
  const latency = options.latencyMs ?? 180;
  const wait = () => new Promise<void>((resolve) => setTimeout(resolve, latency));

  return {
    async listExpiringLeases() {
      await wait();
      const items = state.map((row) => ({ ...row }));
      return { items, total: items.length };
    },
    async remindMemberManager(leaseId, now = new Date()) {
      await wait();
      const row = state.find((item) => item.leaseId === leaseId);
      if (!row) throw new Error(`租约不存在：${leaseId}`);
      if (row.lastRemindedAt) {
        const last = new Date(row.lastRemindedAt).getTime();
        if (now.getTime() - last < COOLDOWN_MS) {
          throw new RateLimitedError(toDateText(new Date(last + COOLDOWN_MS)));
        }
      }
      row.lastRemindedAt = now.toISOString();
      return {
        lastRemindedAt: row.lastRemindedAt,
        nextRemindDate: toDateText(new Date(now.getTime() + COOLDOWN_MS)),
      };
    },
  };
}

/** 默认走 mock；VITE_USE_MOCK=0 时走真实后端 fetch（在 /vite 代理下）。 */
export function createLeaseApi(useMock = import.meta.env.VITE_USE_MOCK !== "0"): LeaseApi {
  if (useMock) return createMockLeaseApi();
  return {
    async listExpiringLeases() {
      const res = await fetch(API.listExpiringLeases, { credentials: "include" });
      if (!res.ok) throw new Error(`列表接口失败：HTTP ${res.status}`);
      return (await res.json()) as LeaseListResponse;
    },
    async remindMemberManager(leaseId) {
      const res = await fetch(API.remindMemberManager(leaseId), { method: "POST", credentials: "include" });
      if (res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as { nextRemindDate?: string };
        throw new RateLimitedError(body.nextRemindDate ?? null);
      }
      if (!res.ok) throw new Error(`提醒接口失败：HTTP ${res.status}`);
      return (await res.json()) as RemindResult;
    },
  };
}
