const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 把各种时间输入统一成毫秒时间戳。 */
export function toMillis(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/** 按「自然日」计算 from 到 to 相差的天数（忽略时分秒）。 */
export function diffInCalendarDays(to: string | Date, from: string | Date): number {
  const a = new Date(toMillis(to));
  const b = new Date(toMillis(from));
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((da - db) / MS_PER_DAY);
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** YYYY-MM-DD（本地时区）。 */
export function formatDate(value: string | Date): string {
  const d = new Date(toMillis(value));
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** YYYY-MM-DD HH:mm（本地时区）。 */
export function formatDateTime(value: string | Date): string {
  const d = new Date(toMillis(value));
  return `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 在某个时间上增加若干天（保留时分秒）。 */
export function addDays(value: string | Date, days: number): Date {
  return new Date(toMillis(value) + days * MS_PER_DAY);
}

/** 原样返回工具栏类名（TDesign 1.x 在受控组件上的取属性兼容点）。 */
export function toolbarClass(className?: string): string {
  return className ?? "";
}
