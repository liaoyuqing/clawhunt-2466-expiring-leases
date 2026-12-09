/** 路由常量集中一处：合同详情页由其他工单实现（S3-CONTRACT），本页只做跳转。 */
export const ROUTES = {
  expiringLeases: "/sales/leases/expiring",
  contractDetail: (contractNo: string) => `/sales/contracts/${encodeURIComponent(contractNo)}`,
};

/** 本页接口路径（集中在此，后端就绪后只改这里与 api 适配层）。 */
export const API = {
  listExpiringLeases: "/api/sales/leases/expiring",
  remindMemberManager: (leaseId: string) => `/api/sales/leases/${encodeURIComponent(leaseId)}/remind-member-manager`,
};
