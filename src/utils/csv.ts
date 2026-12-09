/** UTF-8 BOM 字节 EF BB BF：Excel 据此按 UTF-8 解码中文，否则会按本地 ANSI 解码而乱码。 */
export const UTF8_BOM = "\uFEFF";

/** 公式注入防护：以 = + - @ 开头的文本前置单引号，避免 Excel 把它当公式执行。 */
const FORMULA_PREFIX = /^[=+\-@]/;

/**
 * 对单元格做公式注入防护。
 * 数字（工位数、剩余天数）保持数字类型；日期等正常文本不含前导符号，原样返回。
 */
export function guardFormulaInjection(value: unknown): string | number {
  if (typeof value === "number") return value;
  const text = value === null || value === undefined ? "" : String(value);
  return FORMULA_PREFIX.test(text) ? `'${text}` : text;
}

/** RFC 4180 转义：字段含逗号、双引号或换行时用双引号包裹，内部双引号翻倍。 */
export function escapeCsvField(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** 单元格 = 公式防护 + RFC 4180 转义。 */
function toCell(value: unknown): string {
  return escapeCsvField(guardFormulaInjection(value));
}

/**
 * 生成 CSV 文本（行内口径唯一，便于按字节核对）：
 * - 首部写入 BOM（\uFEFF），Excel 双击打开不乱码；
 * - 表头与数据行用 CRLF 连接（Windows Excel 兼容），**末行不追加结束符**；
 * - 因此「1 表头 + N 数据行」= N+1 个记录、N 个 CRLF、按换行切分正好 N+1 段；
 * - 每个单元格先做公式注入防护，再按 RFC 4180 转义。
 */
export function buildCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  const lines = [headers, ...rows].map((row) => row.map(toCell).join(","));
  return UTF8_BOM + lines.join("\r\n");
}

/** 统计 CSV 文本里的 CRLF 个数（末行无结束符，故 = 数据行数）。 */
export function countCsvCrlf(text: string): number {
  return text.split("\r\n").length - 1;
}

/** 统计 CSV 文本中的数据行数（不含表头与空行）；口径与 countCsvCrlf 一致。 */
export function countCsvDataRows(text: string): number {
  const body = text.replace(UTF8_BOM, "");
  if (body === "") return 0;
  return body.split(/\r\n|\n/).length - 1;
}

/** 导出文件名：包含会所代号与导出日期。 */
export function buildCsvFileName(siteCode: string, exportDate: string): string {
  const compactDate = exportDate.replace(/-/g, "");
  return `到期租约_${siteCode}_${compactDate}.csv`;
}

/** 触发浏览器下载；组件里通过注入的 download 函数调用，测试可替换。 */
export function downloadTextFile(fileName: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
