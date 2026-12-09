/** 到期窗口（天）：7 / 15 / 30，默认 30。 */
export type ExpiryWindow = 7 | 15 | 30;

/** 剩余天数着色档位：<=7 红、8-15 橙、16-30 默认。 */
export type DueTone = "red" | "orange" | "default";

export interface LeaseRow {
  /** 租约 id（业务表 id，UUID 形态的虚构值） */
  leaseId: string;
  /** 会所代号，如 CQ-01 */
  siteCode: string;
  siteName: string;
  floor: string;
  /** 空间单元 */
  unitCode: string;
  /** 产品类型，如 独立办公室 / 开放工位 */
  productType: string;
  companyName: string;
  /** 工位数 */
  seatCount: number;
  /** 租约到期日，ISO 日期字符串 YYYY-MM-DD */
  leaseEndDate: string;
  /** 合同编号 */
  contractNo: string;
  /** 原签约顾问 */
  originalConsultant: string;
  /** 交接后的会员经理 */
  memberManager: string;
  /** 最近一次提醒会员经理的时间，ISO 时间字符串；从未提醒为 null */
  lastRemindedAt: string | null;
}

export interface LeaseFilters {
  siteCode: string | null;
  expiryWindow: ExpiryWindow;
  floor: string | null;
  productType: string | null;
  /** 关键词，匹配企业名 */
  keyword: string;
}

/** 列表接口返回体（GET /api/sales/leases/expiring）。 */
export interface LeaseListResponse {
  items: LeaseRow[];
  total: number;
}
