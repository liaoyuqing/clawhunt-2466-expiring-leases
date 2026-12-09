/** CSV 导出工具：文本核心来自 ./csv-core（浏览器与 Node 离线判据共用），本文件只补浏览器下载能力。 */
export {
  UTF8_BOM,
  CSV_EOL,
  guardFormulaInjection,
  escapeCsvField,
  toCsvCell,
  buildCsv,
  countCsvCrlf,
  countCsvDataRows,
  buildCsvFileName,
} from "./csv-core";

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
