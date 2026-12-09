import { useState } from "react";
import { Button, Tooltip } from "tdesign-react";
import { RateLimitedError, type LeaseApi } from "../../../../api/leaseApi";
import type { LeaseRow } from "../../../../types/lease";
import { formatDateTime } from "../../../../utils/date";

export interface RemindButtonProps {
  row: LeaseRow;
  now: Date;
  api: LeaseApi;
  /** 冷却期内（3 天内已提醒），由页面用 getRemindState 计算后传入 */
  cooling: boolean;
  hint: string;
  /** 提醒成功：页面据此更新该行最近提醒时间 */
  onReminded: (leaseId: string, lastRemindedAt: string) => void;
}

/**
 * 行操作「提醒会员经理」：
 * - 3 天内已提醒 -> 禁用，Tooltip 显示「可于 YYYY-MM-DD 再次提醒」；
 * - 接口返回 429 -> 显示同一提示，并同样禁用（直到下次可提醒日期）；
 * - 请求中 loading，防重复点击。
 */
export function RemindButton({ row, now, api, cooling, hint, onReminded }: RemindButtonProps) {
  const [loading, setLoading] = useState(false);
  const [lockedDate, setLockedDate] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const disabled = cooling || loading || lockedDate !== null;
  const tip = cooling
    ? hint
    : lockedDate
      ? `可于 ${lockedDate} 再次提醒`
      : "";

  return (
    <span className="remind-cell" data-testid={`remind-cell-${row.leaseId}`}>
      <span className="remind-cell__actions">
        <Tooltip content={tip} theme="light" placement="top" disabled={!tip}>
          <span className="remind-cell__wrap" data-testid={`remind-tip-${row.leaseId}`} title={tip || undefined}>
            <Button
              theme="primary"
              variant="outline"
              size="small"
              loading={loading}
              disabled={disabled}
              data-testid={`remind-btn-${row.leaseId}`}
              onClick={async () => {
                setLoading(true);
                setErrorMsg(null);
                try {
                  const result = await api.remindMemberManager(row.leaseId, now);
                  setLockedDate(result.nextRemindDate);
                  onReminded(row.leaseId, result.lastRemindedAt);
                } catch (err) {
                  if (err instanceof RateLimitedError) {
                    setLockedDate(err.nextRemindDate);
                    setErrorMsg(`可于 ${err.nextRemindDate ?? "稍后"} 再次提醒`);
                  } else {
                    setErrorMsg(err instanceof Error ? err.message : "提醒失败，请重试");
                  }
                } finally {
                  setLoading(false);
                }
              }}
            >
              提醒会员经理
            </Button>
          </span>
        </Tooltip>
      </span>
      <span className="remind-cell__time" data-testid={`remind-time-${row.leaseId}`}>
        {row.lastRemindedAt ? formatDateTime(row.lastRemindedAt) : "未提醒"}
      </span>
      {tip && (
        <span className="remind-cell__hint" data-testid={`remind-hint-${row.leaseId}`} aria-live="polite">
          {tip}
        </span>
      )}
      {errorMsg && !lockedDate && (
        <span className="remind-cell__error" role="alert" data-testid={`remind-error-${row.leaseId}`}>
          {errorMsg}
        </span>
      )}
    </span>
  );
}