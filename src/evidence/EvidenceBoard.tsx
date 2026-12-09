import { useMemo } from "react";
import { ExpiringLeasesPage } from "../pages/sales/leases/expiring";
import { createMockLeaseApi, RateLimitedError, type LeaseApi, type RemindResult } from "../api/leaseApi";
import { formatDate } from "../utils/date";
import "./evidence.css";

/**
 * 证据页：只用于生成验收截图与样例 CSV（VITE_EVIDENCE=1 构建，地址 /evidence.html）。
 * 页面组件、mock 适配层、导出工具与正式交付完全相同，数据全部虚构。
 */
const NOW = new Date();

export interface EvidenceCapture {
  fileName: string;
  text: string;
}

declare global {
  interface Window {
    __evidence?: {
      captures: Array<{ fileName: string; text: string; bytes: number[]; crlfCount: number; endsWithCrlf: boolean }>;
    };
  }
}

if (typeof window !== "undefined") {
  window.__evidence = window.__evidence ?? { captures: [] };
}

const DEMO_429_ID = "lease-y-demo429";

/** 在正式 mock 之上追加一条固定“接口返回 429”的演示行，并把冷却实例固定为昨天的 09:30。 */
function demoApi(): LeaseApi {
  const real = createMockLeaseApi({ latencyMs: 20 });
  const limited = formatDate(new Date(NOW.getTime() + 4 * 86400000));
  const yesterday = new Date(NOW.getTime() - 86400000);
  yesterday.setHours(9, 30, 0, 0);
  return {
    async listExpiringLeases() {
      const res = await real.listExpiringLeases();
      const demo = {
        leaseId: DEMO_429_ID,
        siteCode: "CQ-01",
        siteName: "青川会所",
        floor: "5F",
        unitCode: "5F-D08",
        productType: "独立办公室",
        companyName: "演示限流企业(虚构)",
        seatCount: 6,
        leaseEndDate: limited,
        contractNo: "HT-2025-0990",
        originalConsultant: "林岚",
        memberManager: "周祺",
        lastRemindedAt: null,
      };
      const items = res.items.map((row) =>
        row.leaseId === "lease-y-03" ? { ...row, lastRemindedAt: yesterday.toISOString() } : row,
      );
      return { items: [demo, ...items], total: items.length + 1 };
    },
    async remindMemberManager(leaseId: string, now?: Date): Promise<RemindResult> {
      if (leaseId === DEMO_429_ID) throw new RateLimitedError("2026-12-11");
      return real.remindMemberManager(leaseId, now);
    },
  };
}

/** 记录导出：同时保留文本、真实 UTF-8 字节（含 BOM）与换行符实况，供取证脚本落盘为样例 CSV。 */
function capture(panel: string, fileName: string, text: string) {
  const bytes = Array.from(new TextEncoder().encode(text));
  window.__evidence?.captures.push({
    fileName: `${panel}-${fileName}`,
    text,
    bytes,
    // 落盘前后的换行符口径必须一致：这里记浏览器侧的真实 CRLF 数，落盘后再由脚本独立复算一次
    crlfCount: text.split("\r\n").length - 1,
    endsWithCrlf: text.endsWith("\r\n"),
  });
}

const EMPTY_API: LeaseApi = {
  listExpiringLeases: async () => ({ items: [], total: 0 }),
  remindMemberManager: async () => ({ lastRemindedAt: "", nextRemindDate: null }),
};

export function EvidenceBoard({ panel }: { panel: string }) {
  const api = useMemo(() => demoApi(), []);
  const download = (fileName: string, text: string) => capture(panel, fileName, text);

  if (panel === "empty") {
    // 空状态取证：按 URL 上的 window 参数切 7 / 15 / 30 天窗口，验证主文案恒为工单原文、辅助行随窗口变化
    const windowParam = Number(new URLSearchParams(window.location.search).get("window") ?? "30");
    const expiryWindow = windowParam === 7 || windowParam === 15 ? windowParam : 30;
    return (
      <div className="evidence-frame">
        <div className="evidence-caption">AC4 · 无到期租约时的空状态（{expiryWindow} 天窗口，主文案恒为工单原文，辅助行说明当前窗口）</div>
        <ExpiringLeasesPage api={EMPTY_API} now={NOW} initialFilters={{ expiryWindow }} navigate={() => undefined} />
      </div>
    );
  }

  return (
    <div className="evidence-frame">
      <div className="evidence-caption">
        AC1 / AC2 / AC3 · 三档剩余天数着色、提醒冷却与 429 提示、导出 CSV（最后一行「演示限流企业(虚构)」为 429 用例）
      </div>
      <ExpiringLeasesPage
        api={api}
        now={NOW}
        download={download}
        navigate={() => undefined}
        pageSize={30}
      />
    </div>
  );
}