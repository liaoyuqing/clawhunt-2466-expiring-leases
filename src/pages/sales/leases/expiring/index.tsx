import { useEffect, useMemo, useRef, useState } from "react";
import { Button, MessagePlugin, Pagination, Table, Tag } from "tdesign-react";
import type { PrimaryTableCol, TableRowData } from "tdesign-react";
import { ApiError, createLeaseApi, type LeaseApi } from "../../../../api/leaseApi";
import { ROUTES } from "../../../../config/routes";
import type { ExpiryWindow, LeaseFilters, LeaseRow } from "../../../../types/lease";
import { buildCsv, buildCsvFileName, countCsvDataRows, downloadTextFile } from "../../../../utils/csv";
import { formatDate } from "../../../../utils/date";
import { DEFAULT_FILTERS, filterLeases, windowLabel } from "../../../../utils/filters";
import { dueTone, getRemindState, remainingDays } from "../../../../utils/lease-days";
import type { DueTone } from "../../../../types/lease";
import { ExpiringFilters } from "./ExpiringFilters";
import { RemindButton } from "./RemindButton";
import "./index.css";

/** 默认 30 天窗口的空状态文案（工单原文，逐字保留）。 */
export const EMPTY_TEXT = "30 天内没有到期租约";

/** 空状态文案随当前到期窗口动态生成：7/15/30 天窗口分别得到「N 天内没有到期租约」。 */
export function emptyStateText(expiryWindow: ExpiryWindow): string {
  return `${expiryWindow} 天内没有到期租约`;
}

/** 加载失败的兜底文案：不把异常堆栈展示给用户。 */
export const UNKNOWN_LOAD_ERROR = "租约列表加载失败，请稍后重试";

export const TONE_CLASS: Record<DueTone, string> = {
  red: "due-days due-days--red",
  orange: "due-days due-days--orange",
  default: "due-days due-days--default",
};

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

export interface ExpiringLeasesPageProps {
  /** 注入接口实现（测试与截图均可替换）；缺省走 api 适配层 */
  api?: LeaseApi;
  /** 注入当前时间，便于确定性测试 */
  now?: Date;
  /** 注入下载实现，便于测试捕获 CSV 内容 */
  download?: (fileName: string, text: string) => void;
  /** 注入跳转实现，默认使用 location.assign */
  navigate?: (path: string) => void;
  initialFilters?: Partial<LeaseFilters>;
  pageSize?: number;
}

export function ExpiringLeasesPage(props: ExpiringLeasesPageProps) {
  const api = useMemo(() => props.api ?? createLeaseApi(), [props.api]);
  const nowRef = useRef(props.now ?? new Date());
  const now = nowRef.current;
  const pageSize = props.pageSize ?? 10;
  const download = props.download ?? downloadTextFile;
  const navigate = props.navigate ?? ((path: string) => window.location.assign(path));

  const [rows, setRows] = useState<LeaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<LeaseFilters>({ ...DEFAULT_FILTERS, ...props.initialFilters });
  const [page, setPage] = useState(1);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .listExpiringLeases()
      .then((res) => {
        if (alive) {
          setRows(res.items);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        // 具名错误（ApiError，带 status 与中文文案）只展示文案；未知异常统一兜底，不泄漏堆栈
        if (!alive) return;
        setError(err instanceof ApiError ? err.message : UNKNOWN_LOAD_ERROR);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api]);

  /** 当前筛选结果（导出 CSV 的行集合 = 该数组）。 */
  const filtered = useMemo(() => filterLeases(rows, filters, now), [rows, filters, now]);
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const updateFilters = (next: LeaseFilters) => {
    setFilters(next);
    setPage(1);
  };

  const remindCell = (row: LeaseRow) => {
    const state = getRemindState(row, now);
    return (
      <RemindButton
        row={row}
        now={now}
        api={api}
        cooling={state.cooling}
        hint={state.hint}
        onReminded={(leaseId, lastRemindedAt) =>
          setRows((prev) => prev.map((item) => (item.leaseId === leaseId ? { ...item, lastRemindedAt } : item)))
        }
      />
    );
  };

  const columns: PrimaryTableCol<TableRowData>[] = [
    { colKey: "companyName", title: "企业名", width: 190 },
    {
      colKey: "unitCode",
      title: "空间单元",
      width: 200,
      cell: ({ row }) => {
        const r = row as unknown as LeaseRow;
        return (
          <span>
            <span className="unit-site">{r.siteCode}</span> {r.unitCode}
            <span className="unit-floor">{r.floor}</span>
          </span>
        );
      },
    },
    { colKey: "seatCount", title: "工位数", width: 80 },
    { colKey: "leaseEndDate", title: "租约到期日", width: 120 },
    {
      colKey: "remainingDays",
      title: "剩余天数",
      width: 100,
      cell: ({ row }) => {
        const r = row as unknown as LeaseRow;
        const days = remainingDays(r.leaseEndDate, now);
        const tone = dueTone(days);
        const text = days < 0 ? `已过期 ${Math.abs(days)} 天` : days === 0 ? "今天到期" : `${days} 天`;
        return (
          <span className={TONE_CLASS[tone]} data-tone={tone} data-days={days} data-testid={`days-${r.leaseId}`}>
            {text}
          </span>
        );
      },
    },
    {
      colKey: "contractNo",
      title: "合同编号",
      width: 130,
      cell: ({ row }) => {
        const r = row as unknown as LeaseRow;
        return (
          <a
            className="contract-link"
            href={ROUTES.contractDetail(r.contractNo)}
            data-testid={`contract-${r.leaseId}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(ROUTES.contractDetail(r.contractNo));
            }}
          >
            {r.contractNo}
          </a>
        );
      },
    },
    { colKey: "originalConsultant", title: "原签约顾问", width: 110 },
    {
      colKey: "memberManager",
      title: "交接的会员经理",
      width: 120,
      cell: ({ row }) => {
        const r = row as unknown as LeaseRow;
        return (
          <span>
            {r.memberManager}
            <Tag size="small" variant="light" theme="primary" className="manager-tag">
              已交接
            </Tag>
          </span>
        );
      },
    },
    {
      colKey: "remind",
      title: "最近一次提醒时间",
      width: 210,
      cell: ({ row }) => remindCell(row as unknown as LeaseRow),
    },
  ];

  const siteCodeForFile = filters.siteCode ?? "ALL";
  const handleExport = () => {
    const exportDate = formatDate(now);
    const csvRows = filtered.map((r) => [
      r.companyName,
      `${r.siteCode} ${r.unitCode}`,
      r.seatCount,
      r.leaseEndDate,
      remainingDays(r.leaseEndDate, now),
      r.contractNo,
      r.originalConsultant,
      r.memberManager,
      r.lastRemindedAt ? r.lastRemindedAt.replace("T", " ").slice(0, 16) : "",
    ]);
    const text = buildCsv(CSV_HEADERS, csvRows);
    const fileName = buildCsvFileName(siteCodeForFile, exportDate);
    download(fileName, text);
    MessagePlugin.success(`已导出 ${countCsvDataRows(text)} 条租约：${fileName}`);
  };

  return (
    <div className="expiring-page" data-testid="expiring-page">
      <header className="page-head">
        <div>
          <h2 className="page-title">30 天内到期租约</h2>
          <p className="page-sub">
            业务员工作台 / 租约管理 / 到期提醒 · 当前窗口：{windowLabel(filters.expiryWindow)}
          </p>
        </div>
        <div className="page-actions">
          <Button
            theme="primary"
            data-testid="export-csv"
            disabled={filtered.length === 0}
            onClick={handleExport}
          >
            导出 CSV
          </Button>
        </div>
      </header>

      <ExpiringFilters rows={rows} filters={filters} onChange={updateFilters} />

      <div className="result-bar">
        <span data-testid="result-count" data-count={filtered.length}>
          共 {filtered.length} 条到期租约（{windowLabel(filters.expiryWindow)}）
        </span>
        <span className="legend">
          <i className="legend__dot legend__dot--red" /> ≤7 天
          <i className="legend__dot legend__dot--orange" /> 8–15 天
          <i className="legend__dot legend__dot--default" /> 16–30 天
        </span>
      </div>

      {error && (
        <div className="error-bar" role="alert">
          {error}
        </div>
      )}

      {filtered.length === 0 && !loading ? (
        <div className="empty-state" data-testid="empty-state" data-window={filters.expiryWindow}>
          <div className="empty-state__icon" aria-hidden="true">
            <svg width="52" height="52" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="7" y="11" width="38" height="34" rx="5" stroke="#b8c1cd" strokeWidth="2.2" />
              <path d="M7 20h38" stroke="#b8c1cd" strokeWidth="2.2" />
              <path d="M17 7v8M35 7v8" stroke="#b8c1cd" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="26" cy="33" r="6" stroke="#0052d9" strokeWidth="2.2" />
              <path d="M31 38l4 4" stroke="#0052d9" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
          <p className="empty-state__text" data-testid="empty-window" data-window={filters.expiryWindow}>
            {emptyStateText(filters.expiryWindow)}
          </p>
        </div>
      ) : (
        <div data-testid="lease-table">
        <Table
          rowKey="leaseId"
          columns={columns}
          data={pageRows}
          loading={loading}
          verticalAlign="middle"
          bordered
        />
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="pager">
          <Pagination
            total={filtered.length}
            pageSize={pageSize}
            current={page}
            showPageSize={false}
            onChange={(info) => setPage(info.current ?? 1)}
          />
        </div>
      )}
    </div>
  );
}

export default ExpiringLeasesPage;