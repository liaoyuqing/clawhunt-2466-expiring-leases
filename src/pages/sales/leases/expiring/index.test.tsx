import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, RateLimitedError, createMockLeaseApi, type LeaseApi } from "../../../../api/leaseApi";
import type { LeaseRow } from "../../../../types/lease";
import { UTF8_BOM, countCsvCrlf, countCsvDataRows } from "../../../../utils/csv";
import { ExpiringLeasesPage, EMPTY_TEXT, UNKNOWN_LOAD_ERROR } from "./index";

/** 读空状态正文（去掉图标与窗口标记后的纯文本）。 */
function emptyText(root: HTMLElement): string {
  return (root.querySelector(".empty-state__text")?.textContent ?? "").trim();
}

const NOW = new Date("2026-12-09T10:00:00+08:00");

function lease(overrides: Partial<LeaseRow> & Pick<LeaseRow, "leaseId">): LeaseRow {
  const base: LeaseRow = {
    leaseId: overrides.leaseId,
    siteCode: "CQ-01",
    siteName: "青川会所",
    floor: "5F",
    unitCode: "5F-A01",
    productType: "独立办公室",
    companyName: "测试企业(虚构)",
    seatCount: 6,
    leaseEndDate: "2026-12-16",
    contractNo: "HT-2025-9001",
    originalConsultant: "林岚",
    memberManager: "周祺",
    lastRemindedAt: null,
  };
  return { ...base, ...overrides };
}

const AC1_ROWS: LeaseRow[] = [
  lease({ leaseId: "l7", companyName: "七天企业(虚构)", leaseEndDate: "2026-12-16" }),
  lease({ leaseId: "l8", companyName: "八天企业(虚构)", leaseEndDate: "2026-12-17" }),
  lease({ leaseId: "l16", companyName: "十六天企业(虚构)", leaseEndDate: "2026-12-25" }),
];

function fixedApi(rows: LeaseRow[]): LeaseApi {
  return {
    listExpiringLeases: async () => ({ items: rows.map((r) => ({ ...r })), total: rows.length }),
    remindMemberManager: async (leaseId: string) => ({ lastRemindedAt: NOW.toISOString(), nextRemindDate: "2026-12-12", leaseId }),
  };
}

async function renderPage(api: LeaseApi, extra: Record<string, unknown> = {}) {
  const utils = render(
    <ExpiringLeasesPage api={api} now={NOW} pageSize={50} download={() => undefined} navigate={() => undefined} {...extra} />,
  );
  // 等待首次列表加载完成（Select 初始化等内部状态更新都已收尾）
  await waitFor(() => expect(screen.getByTestId("result-count")).not.toHaveAttribute("data-count", "0"), { timeout: 3000 });
  expect(screen.getByTestId("lease-table")).toBeInTheDocument();
  return utils;
}

describe("AC1 剩余天数 7 / 8 / 16 天分别显示红 / 橙 / 默认色", () => {
  it("三行分别带 due-days--red / due-days--orange / due-days--default", async () => {
    await renderPage(fixedApi(AC1_ROWS));

    const red = screen.getByTestId("days-l7");
    const orange = screen.getByTestId("days-l8");
    const plain = screen.getByTestId("days-l16");

    expect(red).toHaveTextContent("7 天");
    expect(red).toHaveAttribute("data-days", "7");
    expect(red).toHaveAttribute("data-tone", "red");
    expect(red).toHaveClass("due-days--red");

    expect(orange).toHaveTextContent("8 天");
    expect(orange).toHaveAttribute("data-tone", "orange");
    expect(orange).toHaveClass("due-days--orange");

    expect(plain).toHaveTextContent("16 天");
    expect(plain).toHaveAttribute("data-tone", "default");
    expect(plain).toHaveClass("due-days--default");
    expect(plain).not.toHaveClass("due-days--red");
    expect(plain).not.toHaveClass("due-days--orange");
  });


  it("边界：已过期与今天到期都按红色", async () => {
    await renderPage(
      fixedApi([
        lease({ leaseId: "expired", leaseEndDate: "2026-12-07" }),
        lease({ leaseId: "today", leaseEndDate: "2026-12-09" }),
      ]),
    );
    expect(screen.getByTestId("days-expired")).toHaveAttribute("data-tone", "red");
    expect(screen.getByTestId("days-expired")).toHaveTextContent("已过期 2 天");
    expect(screen.getByTestId("days-today")).toHaveTextContent("今天到期");
  });
});

describe("AC2 3 天内已提醒 -> 按钮禁用并显示下次可提醒日期", () => {
  it("冷却中的行按钮 disabled，Tooltip 文案含下次可提醒日期；超出 3 天的行可点", async () => {
    await renderPage(
      fixedApi([
        lease({ leaseId: "cool", leaseEndDate: "2026-12-14", lastRemindedAt: "2026-12-08T21:30:00+08:00" }),
        lease({ leaseId: "free", leaseEndDate: "2026-12-15", lastRemindedAt: "2026-12-01T09:00:00+08:00" }),
      ]),
    );

    const coolBtn = screen.getByTestId("remind-btn-cool");
    expect(screen.getByTestId("remind-hint-cool")).toHaveTextContent("可于 2026-12-11 再次提醒");
    expect(coolBtn).toHaveAttribute("disabled");
    expect(screen.getByTestId("remind-tip-cool")).toHaveAttribute("title", "可于 2026-12-11 再次提醒");

    const freeBtn = screen.getByTestId("remind-btn-free");
    expect(freeBtn).not.toHaveAttribute("disabled");
    expect(screen.queryByTestId("remind-hint-free")).toBeNull();
  });

  it("点击提醒：调用接口成功后立即更新最近提醒时间并进入冷却", async () => {
    const user = userEvent.setup();
    const api = fixedApi([lease({ leaseId: "ok", leaseEndDate: "2026-12-14" })]);
    const spy = vi.spyOn(api, "remindMemberManager");
    await renderPage(api);

    await user.click(screen.getByTestId("remind-btn-ok"));

    await waitFor(() => expect(spy).toHaveBeenCalledWith("ok", NOW));
    await waitFor(() => expect(screen.getByTestId("remind-time-ok")).toHaveTextContent("2026-12-09 10:00"));
    expect(screen.getByTestId("remind-btn-ok")).toHaveAttribute("disabled");
    expect(screen.getByTestId("remind-hint-ok")).toHaveTextContent("可于 2026-12-12 再次提醒");
  });

  it("接口返回 429：显示同样的「可于 … 再次提醒」提示并禁用按钮", async () => {
    const user = userEvent.setup();
    const api: LeaseApi = {
      listExpiringLeases: async () => ({ items: [lease({ leaseId: "limited", leaseEndDate: "2026-12-14" })], total: 1 }),
      remindMemberManager: async () => {
        throw new RateLimitedError("2026-12-11");
      },
    };
    await renderPage(api);

    await user.click(screen.getByTestId("remind-btn-limited"));

    await waitFor(() => expect(screen.getByTestId("remind-hint-limited")).toHaveTextContent("可于 2026-12-11 再次提醒"));
    expect(screen.getByTestId("remind-btn-limited")).toHaveAttribute("disabled");
    expect(screen.getByTestId("remind-tip-limited")).toHaveAttribute("title", "可于 2026-12-11 再次提醒");
    expect(screen.getByTestId("remind-hint-limited")).toHaveTextContent("可于 2026-12-11 再次提醒");
    expect(screen.getByTestId("remind-time-limited")).toHaveTextContent("未提醒");
  });

  it("mock 适配层：冷却期内再次提醒返回 429", async () => {
    const api = createMockLeaseApi({ latencyMs: 0 });
    const { items } = await api.listExpiringLeases();
    const target = items[0];
    await api.remindMemberManager(target.leaseId, NOW);
    await expect(api.remindMemberManager(target.leaseId, new Date(NOW.getTime() + 60 * 60 * 1000))).rejects.toBeInstanceOf(
      RateLimitedError,
    );
  });
});

describe("AC3 导出 CSV：BOM、中文表头、行数等于筛选结果数", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("导出内容以 EF BB BF 开头、中文表头、行数 = 筛选结果数", async () => {
    const user = userEvent.setup();
    const downloads: Array<{ fileName: string; text: string }> = [];
    await renderPage(createMockLeaseApi({ latencyMs: 0 }), {
      download: (fileName: string, text: string) => downloads.push({ fileName, text }),
    });

    const expected = Number(screen.getByTestId("result-count").getAttribute("data-count"));
    expect(expected).toBeGreaterThanOrEqual(25);

    await user.click(screen.getByTestId("export-csv"));

    expect(downloads).toHaveLength(1);
    const { fileName, text } = downloads[0];
    expect(fileName).toBe("到期租约_ALL_20261209.csv");

    const bytes = new TextEncoder().encode(text);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(text.startsWith(UTF8_BOM + "企业名,空间单元,工位数,租约到期日,剩余天数,合同编号")).toBe(true);

    // 末行不带结束符：段数 = 数据行数 + 1，CRLF 数 = 数据行数
    const lines = text.replace(UTF8_BOM, "").split("\r\n");
    expect(lines.length).toBe(expected + 1);
    expect(text.endsWith("\r\n")).toBe(false);
    expect(countCsvCrlf(text)).toBe(expected);
    expect(countCsvDataRows(text)).toBe(expected);
  });

  it("先按会所筛选再导出：行数等于筛选结果数，文件名含会所代号", async () => {
    const user = userEvent.setup();
    const downloads: Array<{ fileName: string; text: string }> = [];
    await renderPage(createMockLeaseApi({ latencyMs: 0 }), {
      download: (fileName: string, text: string) => downloads.push({ fileName, text }),
      initialFilters: { siteCode: "CQ-02", expiryWindow: 15 },
    });

    const expected = Number(screen.getByTestId("result-count").getAttribute("data-count"));
    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(25);

    await user.click(screen.getByTestId("export-csv"));
    const { fileName, text } = downloads[0];
    expect(fileName).toBe("到期租约_CQ-02_20261209.csv");
    expect(text.replace(UTF8_BOM, "").split("\r\n").length).toBe(expected + 1);
    expect(countCsvCrlf(text)).toBe(expected);
    expect(text.endsWith("\r\n")).toBe(false);
    expect(text).not.toContain("青禾数字科技(虚构)");
  });
});

describe("AC4 无数据时显示空状态", () => {
  it("默认 30 天窗口：逐字显示「30 天内没有到期租约」，隐藏表格且导出按钮 disabled", async () => {
    render(
      <ExpiringLeasesPage
        api={fixedApi([])}
        now={NOW}
        download={() => undefined}
        navigate={() => undefined}
      />,
    );
    const empty = await screen.findByTestId("empty-state", {}, { timeout: 5000 });
    expect(empty).toHaveTextContent(EMPTY_TEXT);
    expect(EMPTY_TEXT).toBe("30 天内没有到期租约");
    expect(emptyText(empty)).toBe("30 天内没有到期租约");
    expect(screen.getByTestId("empty-window")).toHaveAttribute("data-window", "30");
    expect(screen.queryByTestId("lease-table")).toBeNull();
    expect(screen.getByTestId("export-csv")).toHaveAttribute("disabled");
  });

  it("7 天窗口：主文案为「7 天内没有到期租约」，与当前窗口一致", async () => {
    render(
      <ExpiringLeasesPage
        api={fixedApi([lease({ leaseId: "far", leaseEndDate: "2027-06-30" })])}
        now={NOW}
        download={() => undefined}
        navigate={() => undefined}
        initialFilters={{ expiryWindow: 7 }}
      />,
    );
    const empty = await screen.findByTestId("empty-state", {}, { timeout: 5000 });
    expect(emptyText(empty)).toBe("7 天内没有到期租约");
    expect(screen.getByTestId("empty-window")).toHaveAttribute("data-window", "7");
    expect(screen.queryByTestId("empty-window-hint")).toBeNull();
    expect(screen.queryByTestId("lease-table")).toBeNull();
    expect(screen.getByTestId("export-csv")).toHaveAttribute("disabled");
  });

  it("15 天窗口：主文案为「15 天内没有到期租约」", async () => {
    render(
      <ExpiringLeasesPage
        api={fixedApi([lease({ leaseId: "far", leaseEndDate: "2027-06-30" })])}
        now={NOW}
        download={() => undefined}
        navigate={() => undefined}
        initialFilters={{ expiryWindow: 15 }}
      />,
    );
    const empty = await screen.findByTestId("empty-state", {}, { timeout: 5000 });
    expect(emptyText(empty)).toBe("15 天内没有到期租约");
    expect(screen.getByTestId("empty-window")).toHaveAttribute("data-window", "15");
    expect(screen.queryByTestId("lease-table")).toBeNull();
    expect(screen.getByTestId("export-csv")).toHaveAttribute("disabled");
  });

  it("会所 CQ-03 + 7 天窗口无命中：显示「7 天内没有到期租约」，表格不渲染、导出按钮 disabled", async () => {
    render(
      <ExpiringLeasesPage
        api={fixedApi([
          lease({ leaseId: "cq01-near", siteCode: "CQ-01", leaseEndDate: "2026-12-12" }),
          lease({ leaseId: "cq03-far", siteCode: "CQ-03", leaseEndDate: "2027-06-30" }),
        ])}
        now={NOW}
        download={() => undefined}
        navigate={() => undefined}
        initialFilters={{ siteCode: "CQ-03", expiryWindow: 7 }}
      />,
    );
    const empty = await screen.findByTestId("empty-state", {}, { timeout: 5000 });
    expect(emptyText(empty)).toBe("7 天内没有到期租约");
    expect(screen.getByTestId("empty-window")).toHaveAttribute("data-window", "7");
    expect(screen.queryByTestId("lease-table")).toBeNull();
    expect(screen.getByTestId("export-csv")).toHaveAttribute("disabled");
  });

  it.each([
    { win: 30 as const, text: "30 天内没有到期租约" },
    { win: 7 as const, text: "7 天内没有到期租约" },
    { win: 15 as const, text: "15 天内没有到期租约" },
  ])("窗口 $win 天：主文案全等「$text」", async ({ win, text }) => {
    render(
      <ExpiringLeasesPage
        api={fixedApi([lease({ leaseId: "far", leaseEndDate: "2027-06-30" })])}
        now={NOW}
        download={() => undefined}
        navigate={() => undefined}
        initialFilters={{ expiryWindow: win }}
      />,
    );
    const empty = await screen.findByTestId("empty-state", {}, { timeout: 5000 });
    expect(emptyText(empty)).toBe(text);
    expect(screen.getByTestId("empty-window")).toHaveAttribute("data-window", String(win));
    expect(screen.queryByTestId("empty-window-hint")).toBeNull();
    expect(screen.queryByTestId("lease-table")).toBeNull();
    expect(screen.getByTestId("export-csv")).toHaveAttribute("disabled");
  });

  it("有数据但筛选无命中：同样显示工单原文", async () => {
    const user = userEvent.setup();
    await renderPage(fixedApi(AC1_ROWS));
    const keyword = screen.getByTestId("filter-keyword");
    await user.type(keyword, "不存在的企业");
    await waitFor(() => expect(screen.getByTestId("empty-state")).toHaveTextContent(EMPTY_TEXT));
    expect(screen.queryByTestId("lease-table")).toBeNull();
  });
});

describe("加载失败：页面只显示中文提示，不暴露堆栈", () => {
  it("列表接口抛 ApiError 时显示其文案", async () => {
    const api: LeaseApi = {
      listExpiringLeases: async () => {
        throw new ApiError(500, "租约列表加载失败（HTTP 500）");
      },
      remindMemberManager: async () => ({ lastRemindedAt: "", nextRemindDate: null }),
    };
    render(<ExpiringLeasesPage api={api} now={NOW} download={() => undefined} navigate={() => undefined} />);
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("租约列表加载失败（HTTP 500）");
    expect(alert.textContent).not.toMatch(/at \w+/);
  });

  it("未知异常（非 ApiError）走兜底文案", async () => {
    const api: LeaseApi = {
      listExpiringLeases: async () => {
        throw new TypeError("Cannot read properties of undefined");
      },
      remindMemberManager: async () => ({ lastRemindedAt: "", nextRemindDate: null }),
    };
    render(<ExpiringLeasesPage api={api} now={NOW} download={() => undefined} navigate={() => undefined} />);
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent(UNKNOWN_LOAD_ERROR);
    expect(alert.textContent).not.toContain("Cannot read properties");
  });
});

describe("筛选与其他列", () => {
  it("默认到期窗口 30 天，30 天以外的租约不出现", async () => {
    await renderPage(
      fixedApi([
        lease({ leaseId: "in", leaseEndDate: "2026-12-25" }),
        lease({ leaseId: "out", leaseEndDate: "2027-02-20" }),
      ]),
    );
    const table = screen.getByTestId("lease-table");
    expect(within(table).getByText("测试企业(虚构)")).toBeInTheDocument();
    expect(within(table).queryByTestId("days-out")).toBeNull();
    expect(screen.getByTestId("result-count")).toHaveTextContent("共 1 条");
    expect(screen.getByTestId("result-count")).toHaveAttribute("data-count", "1");
    expect(screen.getByRole("radio", { name: /30 天内/ })).toBeChecked();
  });

  it("合同编号可点击跳转合同详情", async () => {
    const user = userEvent.setup();
    const nav = vi.fn();
    await renderPage(fixedApi([lease({ leaseId: "c1", contractNo: "HT-2025-9001" })]), { navigate: nav });
    await user.click(screen.getByTestId("contract-c1"));
    expect(nav).toHaveBeenCalledWith("/sales/contracts/HT-2025-9001");
  });
});