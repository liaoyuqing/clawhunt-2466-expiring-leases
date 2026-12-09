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

/** 接口通用错误：带 HTTP 状态码与可直接展示给用户的中文文案。 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** 429 限流/冷却错误：携带下次可提醒日期（继承 ApiError，status 固定 429）。 */
export class RateLimitedError extends ApiError {
  readonly nextRemindDate: string | null;
  constructor(nextRemindDate: string | null) {
    super(429, `提醒接口返回 429，下次可提醒日期：${nextRemindDate ?? "未提供"}`, "REMIND_COOLDOWN");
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

/**
 * 安全解析响应体：优先 JSON，失败再取文本，都失败返回空对象。
 * 这样即使后端回了 HTML 错误页或空体，也不会把解析异常抛给页面。
 */
export async function readBody(res: Response): Promise<Record<string, unknown>> {
  try {
    const data = (await res.json()) as unknown;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    try {
      const text = await res.text();
      return text ? { message: text.slice(0, 200) } : {};
    } catch {
      return {};
    }
  }
}

function messageOf(body: Record<string, unknown>, fallback: string): string {
  const msg = body.message ?? body.msg ?? body.error;
  return typeof msg === "string" && msg.trim() ? msg.trim().slice(0, 200) : fallback;
}

/** 非 2xx 统一转成具名错误，页面层据此显示中文提示，不暴露堆栈。 */
export function toApiError(status: number, body: Record<string, unknown>, fallback: string): ApiError {
  const code = typeof body.code === "string" ? body.code : null;
  const suffix = status ? `（HTTP ${status}）` : "";
  return new ApiError(status, `${messageOf(body, fallback)}${suffix}`, code);
}

function nextRemindDateOf(body: Record<string, unknown>): string | null {
  const value = body.nextRemindDate;
  return typeof value === "string" && value ? value : null;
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
      if (!row) throw new ApiError(404, `租约不存在：${leaseId}`);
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

/** 真实后端实现：VITE_USE_MOCK=0 时启用（开发期由 Vite 代理转发）。 */
export function createHttpLeaseApi(fetcher: typeof fetch = fetch): LeaseApi {
  return {
    async listExpiringLeases() {
      let res: Response;
      try {
        res = await fetcher(API.listExpiringLeases, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
      } catch {
        throw new ApiError(0, "网络异常，租约列表加载失败，请检查网络后重试");
      }
      const body = await readBody(res);
      if (!res.ok) throw toApiError(res.status, body, "租约列表加载失败");
      const items = Array.isArray(body.items) ? body.items : [];
      const total = typeof body.total === "number" ? body.total : items.length;
      return { items, total } as LeaseListResponse;
    },
    async remindMemberManager(leaseId) {
      let res: Response;
      try {
        res = await fetcher(API.remindMemberManager(leaseId), {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
        });
      } catch {
        throw new ApiError(0, "网络异常，提醒未送达，请稍后重试");
      }
      const body = await readBody(res);
      if (res.status === 429) {
        // 429 单独映射为冷却提示，不吞进通用错误
        throw new RateLimitedError(nextRemindDateOf(body));
      }
      if (!res.ok) throw toApiError(res.status, body, "提醒会员经理失败");
      const lastRemindedAt = typeof body.lastRemindedAt === "string" ? body.lastRemindedAt : null;
      if (!lastRemindedAt) throw toApiError(res.status, body, "提醒接口返回缺少最近提醒时间");
      return { lastRemindedAt, nextRemindDate: nextRemindDateOf(body) };
    },
  };
}

/** 默认走 mock；VITE_USE_MOCK=0 时走真实后端 fetch。 */
export function createLeaseApi(useMock = import.meta.env.VITE_USE_MOCK !== "0"): LeaseApi {
  return useMock ? createMockLeaseApi() : createHttpLeaseApi();
}
