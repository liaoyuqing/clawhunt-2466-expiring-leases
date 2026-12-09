import { describe, expect, it } from "vitest";
import { ApiError, RateLimitedError, createHttpLeaseApi, readBody, toApiError } from "./leaseApi";
import { API } from "../config/routes";
import { filterLeases, DEFAULT_FILTERS } from "../utils/filters";
import type { LeaseRow } from "../types/lease";

function response(status: number, body: string, contentType = "application/json"): Response {
  return new Response(body, { status, headers: { "content-type": contentType } });
}

describe("HTTP 适配层安全解析与具名错误", () => {
  it("非 2xx 且响应体不是 JSON：安全落到文本/状态码文案，抛 ApiError 带 status", async () => {
    const api = createHttpLeaseApi(async () => response(500, "<html>Internal Server Error</html>", "text/html"));
    await expect(api.listExpiringLeases()).rejects.toMatchObject({
      name: "ApiError",
      status: 500,
      message: "租约列表加载失败（HTTP 500）",
    });
    expect(new ApiError(500, "x")).toBeInstanceOf(Error);
  });

  it("非 2xx 且响应体为空：仍给出状态码文案，不抛解析异常", async () => {
    const api = createHttpLeaseApi(async () => new Response("", { status: 401 }));
    const err = await api.listExpiringLeases().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect((err as ApiError).message).toBe("租约列表加载失败（HTTP 401）");
    await expect(readBody(new Response("", { status: 401 }))).resolves.toEqual({});
  });

  it("提醒接口返回 429：映射为 RateLimitedError 并带下次可提醒日期", async () => {
    const api = createHttpLeaseApi(async () =>
      response(429, JSON.stringify({ code: "REMIND_COOLDOWN", nextRemindDate: "2026-12-11" })),
    );
    const err = await api.remindMemberManager("lease-y-01").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitedError);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as RateLimitedError).status).toBe(429);
    expect((err as RateLimitedError).nextRemindDate).toBe("2026-12-11");
  });

  it("429 响应体损坏时也不抛解析异常，nextRemindDate 为 null", async () => {
    const api = createHttpLeaseApi(async () => response(429, "too many requests", "text/plain"));
    const err = await api.remindMemberManager("lease-y-01").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitedError);
    expect((err as RateLimitedError).nextRemindDate).toBeNull();
  });

  it("网络层异常转成 ApiError（status 0）而不是未捕获的 rejection", async () => {
    const api = createHttpLeaseApi(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(api.listExpiringLeases()).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      message: "网络异常，租约列表加载失败，请检查网络后重试",
    });
  });

  it("成功响应：列表与提醒结果都按契约解析", async () => {
    const list = createHttpLeaseApi(async () => response(200, JSON.stringify({ items: [], total: 0 })));
    await expect(list.listExpiringLeases()).resolves.toEqual({ items: [], total: 0 });

    const remind = createHttpLeaseApi(async () =>
      response(200, JSON.stringify({ lastRemindedAt: "2026-12-09T02:00:00.000Z", nextRemindDate: "2026-12-12" })),
    );
    await expect(remind.remindMemberManager("lease-y-01")).resolves.toEqual({
      lastRemindedAt: "2026-12-09T02:00:00.000Z",
      nextRemindDate: "2026-12-12",
    });
  });

  it("toApiError 优先使用后端 message 并附加状态码", () => {
    expect(toApiError(403, { message: "无权访问该会所" }, "失败").message).toBe("无权访问该会所（HTTP 403）");
    expect(toApiError(502, {}, "提醒会员经理失败").message).toBe("提醒会员经理失败（HTTP 502）");
  });
});

function sampleRow(over: Partial<LeaseRow> & Pick<LeaseRow, "leaseId" | "companyName">): LeaseRow {
  return {
    siteCode: "CQ-01",
    siteName: "云栖会所(虚构)",
    spaceUnit: "3F-A01",
    workstations: 12,
    leaseEndDate: "2026-12-15",
    contractNo: "HT-0001",
    originalConsultant: "顾问甲(虚构)",
    memberManager: "经理甲(虚构)",
    lastRemindedAt: null,
    floor: "3F",
    productType: "独立办公",
    ...over,
  } as LeaseRow;
}

describe("关键词只在客户端内存过滤，不进入任何请求", () => {
  it("listExpiringLeases 不接收任何参数（关键词无从进入请求）", () => {
    expect(createHttpLeaseApi(async () => response(200, "{}")).listExpiringLeases.length).toBe(0);
  });

  it("含特殊字符的关键词（a&b=c d/#?）不抛错，按包含匹配过滤，且列表请求 URL 恒为常量", async () => {
    const urls: string[] = [];
    const fetcher = async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return response(200, JSON.stringify({ items: [], total: 0 }));
    };
    const api = createHttpLeaseApi(fetcher as typeof fetch);

    const keyword = "a&b=c d/#?";
    const rows: LeaseRow[] = [
      sampleRow({ leaseId: "k1", companyName: "实验室 a&b=c d/#? 有限公司(虚构)" }),
      sampleRow({ leaseId: "k2", companyName: "无关键词企业(虚构)" }),
    ];
    const now = new Date("2026-12-09T10:00:00+08:00");
    const hit = filterLeases(rows, { ...DEFAULT_FILTERS, keyword }, now);
    expect(hit.map((r) => r.leaseId)).toEqual(["k1"]);
    expect(filterLeases(rows, { ...DEFAULT_FILTERS, keyword: "  A&B=C  " }, now).map((r) => r.leaseId)).toEqual(["k1"]);

    await api.listExpiringLeases();
    // 提醒接口只拼后端返回的租约主键，这里断言列表请求 URL 与关键词无关
    expect(urls).toEqual([API.listExpiringLeases]);
    expect(urls[0]).not.toContain("&");
    expect(urls[0]).not.toContain("#");
    expect(urls[0]).not.toContain("?");
  });
});
