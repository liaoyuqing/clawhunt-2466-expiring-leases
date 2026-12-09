/** UTF-8 BOM 字节 EF BB BF：Excel 据此按 UTF-8 解码中文，否则会按本地 ANSI 解码而乱码。 */
export const UTF8_BOM = "\uFEFF";

/** RFC 4180 转义：字段含逗号、双引号或换行时用双引号包裹，内部双引号翻倍。 */
export function escapeCsvField(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** 生成 CSV 文本（含 BOM、CRLF 行尾、中文表头）。 */
export function buildCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvField).join(","));
  return UTF8_BOM + lines.join("\r\n") + "\r\n";
}

/** 统计 CSV 文本中的数据行数（不含表头与空行）。 */
export function countCsvDataRows(text: string): number {
  const body = text.replace(UTF8_BOM, "").trimEnd();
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
