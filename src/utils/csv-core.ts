/**
 * CSV 文本核心：不依赖任何运行时 API（无 DOM、无 Blob、无 Node 内置模块），
 * 浏览器页面与 Node 离线判据（scripts/csv-offline-check.mjs）共用同一份实现。
 */

/** UTF-8 BOM 字符 U+FEFF：写进文件后即 EF BB BF 三字节，Excel 据此按 UTF-8 解码中文。 */
export const UTF8_BOM = "\uFEFF";

/** CRLF：Excel 在 Windows 下兼容的行分隔符。 */
export const CSV_EOL = "\r\n";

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
export function toCsvCell(value: unknown): string {
  return escapeCsvField(guardFormulaInjection(value));
}

/**
 * 生成 CSV 文本（行内口径唯一，便于按字节核对）：
 * - 首部写入 BOM（U+FEFF），Excel 双击打开不乱码；
 * - 表头与数据行用 CRLF 连接（Windows Excel 兼容），**末行不追加结束符**；
 * - 因此「1 表头 + N 数据行」= N+1 个记录、N 个 CRLF、按换行切分正好 N+1 段；
 * - 每个单元格先做公式注入防护，再按 RFC 4180 转义。
 */
export function buildCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  const lines = [headers, ...rows].map((row) => row.map(toCsvCell).join(","));
  return UTF8_BOM + lines.join(CSV_EOL);
}

/** 统计 CSV 文本里的 CRLF 个数（末行无结束符，故 = 数据行数）。 */
export function countCsvCrlf(text: string): number {
  return text.split(CSV_EOL).length - 1;
}

/** 统计 CSV 文本中的数据行数（不含表头与空行）；口径与 countCsvCrlf 一致。 */
export function countCsvDataRows(text: string): number {
  const body = text.replace(UTF8_BOM, "");
  if (body === "") return 0;
  return body.split(/\r\n|\n/).length - 1;
}

/** 导出文件名：包含会所代号与导出日期，如 到期租约_CQ-01_20261210.csv。 */
export function buildCsvFileName(siteCode: string, exportDate: string): string {
  const compactDate = exportDate.replace(/-/g, "");
  return `到期租约_${siteCode}_${compactDate}.csv`;
}
