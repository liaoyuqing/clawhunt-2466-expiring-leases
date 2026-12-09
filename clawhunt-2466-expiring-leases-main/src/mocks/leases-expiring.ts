import type { LeaseRow } from "../types/lease";
import { formatDate } from "../utils/date";

/**
 * 虚构 mock 租约（全部企业名、人名、编号均为虚构，无真实个人信息或企业信息）。
 * 到期日相对「运行时刻」生成，保证任何时候运行都覆盖三档颜色：
 *   红色 <=7 天（含已过期与今天到期）、橙色 8-15 天、默认 16-30 天；
 * 另有 lastRemindedAt 在 3 天内的行（提醒按钮冷却）与超过 30 天的行（验证筛选生效）。
 */
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const NOW = Date.now();

function addDays(dayOffset: number): string {
  return formatDate(new Date(NOW + dayOffset * DAY));
}

function addHours(hourOffset: number): string {
  return new Date(NOW + hourOffset * HOUR).toISOString();
}

const SITES: Record<string, string> = {
  "CQ-01": "青川会所",
  "CQ-02": "云岫会所",
  "CQ-03": "木隰会所",
};

export const MOCK_SITES = Object.entries(SITES).map(([code, name]) => ({ code, name }));

const RAW: LeaseRow[] = [
  { leaseId: "lease-y-01", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "5F", unitCode: "5F-A01", productType: "独立办公室", companyName: "青禾数字科技(虚构)", seatCount: 6, leaseEndDate: addDays(5), contractNo: "HT-2025-0301", originalConsultant: "林岚", memberManager: "周祺", lastRemindedAt: null },
  { leaseId: "lease-y-02", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "5F", unitCode: "5F-A02", productType: "独立办公室", companyName: "远帆供应链(虚构)", seatCount: 8, leaseEndDate: addDays(12), contractNo: "HT-2025-0312", originalConsultant: "林岚", memberManager: "周祺", lastRemindedAt: null },
  { leaseId: "lease-y-03", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "6F", unitCode: "6F-B01", productType: "开放工位区", companyName: "星桥出行(虚构)", seatCount: 24, leaseEndDate: addDays(2), contractNo: "HT-2025-0328", originalConsultant: "沈屿", memberManager: "唐婉", lastRemindedAt: addHours(-30) },
  { leaseId: "lease-y-04", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "6F", unitCode: "6F-B02", productType: "服务式办公室", companyName: "木棉教育(虚构)", seatCount: 10, leaseEndDate: addDays(14), contractNo: "HT-2025-0345", originalConsultant: "沈屿", memberManager: "唐婉", lastRemindedAt: null },
  { leaseId: "lease-y-05", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "2F", unitCode: "2F-C01", productType: "会议室会员", companyName: "云鲸医疗(虚构)", seatCount: 4, leaseEndDate: addDays(-1), contractNo: "HT-2025-0352", originalConsultant: "沈屿", memberManager: "唐婉", lastRemindedAt: null },
  { leaseId: "lease-y-06", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "3F", unitCode: "3F-A03", productType: "独立办公室", companyName: "极岛文创(虚构)", seatCount: 5, leaseEndDate: addDays(18), contractNo: "HT-2025-0360", originalConsultant: "林岚", memberManager: "周祺", lastRemindedAt: null },
  { leaseId: "lease-y-07", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "3F", unitCode: "3F-A05", productType: "独立办公室", companyName: "青柠餐饮(虚构)", seatCount: 3, leaseEndDate: addDays(8), contractNo: "HT-2025-0377", originalConsultant: "殷澄", memberManager: "唐婉", lastRemindedAt: null },
  { leaseId: "lease-y-08", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "7F", unitCode: "7F-D01", productType: "开放工位区", companyName: "拓步物联网(虚构)", seatCount: 16, leaseEndDate: addDays(22), contractNo: "HT-2025-0384", originalConsultant: "沈屿", memberManager: "周祺", lastRemindedAt: null },
  { leaseId: "lease-y-09", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "6F", unitCode: "6F-C01", productType: "独立办公室", companyName: "白鹭咨询(虚构)", seatCount: 7, leaseEndDate: addDays(6), contractNo: "HT-2025-0396", originalConsultant: "殷澄", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-10", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "6F", unitCode: "6F-C02", productType: "独立办公室", companyName: "长风物流(虚构)", seatCount: 12, leaseEndDate: addDays(16), contractNo: "HT-2025-0403", originalConsultant: "林岚", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-11", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "8F", unitCode: "8F-A01", productType: "服务式办公室", companyName: "栖山民宿(虚构)", seatCount: 9, leaseEndDate: addDays(9), contractNo: "HT-2025-0418", originalConsultant: "殷澄", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-12", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "8F", unitCode: "8F-A02", productType: "独立办公室", companyName: "弦月音频(虚构)", seatCount: 4, leaseEndDate: addDays(0), contractNo: "HT-2025-0425", originalConsultant: "沈屿", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-13", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "9F", unitCode: "9F-B01", productType: "开放工位区", companyName: "岚野能源(虚构)", seatCount: 20, leaseEndDate: addDays(27), contractNo: "HT-2025-0433", originalConsultant: "林岚", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-14", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "9F", unitCode: "9F-B02", productType: "开放工位区", companyName: "风筝实验室(虚构)", seatCount: 12, leaseEndDate: addDays(15), contractNo: "HT-2025-0441", originalConsultant: "殷澄", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-15", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "2F", unitCode: "2F-A01", productType: "独立办公室", companyName: "橙田贸易(虚构)", seatCount: 6, leaseEndDate: addDays(3), contractNo: "HT-2025-0457", originalConsultant: "沈屿", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-16", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "4F", unitCode: "4F-A01", productType: "独立办公室", companyName: "砚台设计(虚构)", seatCount: 5, leaseEndDate: addDays(10), contractNo: "HT-2025-0462", originalConsultant: "林岚", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-17", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "4F", unitCode: "4F-A02", productType: "独立办公室", companyName: "陆离软件(虚构)", seatCount: 14, leaseEndDate: addDays(20), contractNo: "HT-2025-0470", originalConsultant: "殷澄", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-18", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "4F", unitCode: "4F-A03", productType: "服务式办公室", companyName: "拾光影像(虚构)", seatCount: 3, leaseEndDate: addDays(7), contractNo: "HT-2025-0488", originalConsultant: "沈屿", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-19", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "5F", unitCode: "5F-B01", productType: "开放工位区", companyName: "踏浪机器人(虚构)", seatCount: 30, leaseEndDate: addDays(25), contractNo: "HT-2025-0495", originalConsultant: "林岚", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-20", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "5F", unitCode: "5F-B02", productType: "开放工位区", companyName: "简木家居(虚构)", seatCount: 10, leaseEndDate: addDays(13), contractNo: "HT-2025-0502", originalConsultant: "殷澄", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-21", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "6F", unitCode: "6F-A01", productType: "独立办公室", companyName: "麦田理财(虚构)", seatCount: 8, leaseEndDate: addDays(-6), contractNo: "HT-2025-0517", originalConsultant: "沈屿", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-22", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "6F", unitCode: "6F-A02", productType: "独立办公室", companyName: "滨海民宿(虚构)", seatCount: 6, leaseEndDate: addDays(17), contractNo: "HT-2025-0524", originalConsultant: "林岚", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-23", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "4F", unitCode: "4F-A01", productType: "独立办公室", companyName: "回声教育(虚构)", seatCount: 7, leaseEndDate: addDays(11), contractNo: "HT-2025-0531", originalConsultant: "殷澄", memberManager: "唐婉", lastRemindedAt: null },
  { leaseId: "lease-y-24", siteCode: "CQ-01", siteName: SITES["CQ-01"], floor: "4F", unitCode: "4F-A02", productType: "开放工位区", companyName: "风车文创(虚构)", seatCount: 18, leaseEndDate: addDays(24), contractNo: "HT-2025-0549", originalConsultant: "沈屿", memberManager: "周祺", lastRemindedAt: null },
  { leaseId: "lease-y-25", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "3F", unitCode: "3F-A01", productType: "服务式办公室", companyName: "禾下农业(虚构)", seatCount: 5, leaseEndDate: addDays(29), contractNo: "HT-2025-0556", originalConsultant: "林岚", memberManager: "罗辰", lastRemindedAt: null },
  { leaseId: "lease-y-26", siteCode: "CQ-02", siteName: SITES["CQ-02"], floor: "3F", unitCode: "3F-A02", productType: "独立办公室", companyName: "一苇咨询(虚构)", seatCount: 4, leaseEndDate: addDays(1), contractNo: "HT-2025-0563", originalConsultant: "殷澄", memberManager: "罗辰", lastRemindedAt: addHours(-48) },
  { leaseId: "lease-y-27", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "3F", unitCode: "3F-A01", productType: "独立办公室", companyName: "星野宠物(虚构)", seatCount: 3, leaseEndDate: addDays(28), contractNo: "HT-2025-0578", originalConsultant: "沈屿", memberManager: "蒋澄", lastRemindedAt: null },
  { leaseId: "lease-y-28", siteCode: "CQ-03", siteName: SITES["CQ-03"], floor: "3F", unitCode: "3F-A02", productType: "开放工位区", companyName: "远山测绘(虚构)", seatCount: 15, leaseEndDate: addDays(45), contractNo: "HT-2025-0585", originalConsultant: "林岚", memberManager: "蒋澄", lastRemindedAt: null },
];

/** 每次请求返回新对象，避免提醒后更新行时污染模块常量。 */
export function cloneMockLeases(): LeaseRow[] {
  return RAW.map((row) => ({ ...row }));
}

export const MOCK_NOW = NOW;
