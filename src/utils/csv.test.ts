import { describe, expect, it } from "vitest";
import {
  buildCsv,
  buildCsvFileName,
  countCsvCrlf,
  countCsvDataRows,
  escapeCsvField,
  guardFormulaInjection,
  UTF8_BOM,
} from "../utils/csv";

describe("CSV 导出工具（AC3）", () => {
  it("UTF8_BOM 就是字节 EF BB BF", () => {
    expect(UTF8_BOM).toBe("\uFEFF");
    expect(Array.from(new TextEncoder().encode(UTF8_BOM))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("buildCsv 以 BOM 开头并使用中文表头", () => {
    const text = buildCsv(["企业名", "空间单元"], [["青禾数字科技(虚构)", "CQ-01 5F-A01"]]);
    const bytes = new TextEncoder().encode(text);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(text.startsWith(UTF8_BOM + "企业名,空间单元")).toBe(true);
  });

  it("数据行数 = 表头之外的记录数", () => {
    const text = buildCsv(["a", "b"], [["1", "2"], ["3", "4"], ["5", "6"]]);
    expect(countCsvDataRows(text)).toBe(3);
    expect(buildCsv(["a"], []).replace(UTF8_BOM, "").trim()).toBe("a");
    expect(countCsvDataRows(buildCsv(["a"], []))).toBe(0);
  });

  it("末行不带结束符：CRLF 数 = 数据行数，按换行切分段数 = 数据行数 + 1", () => {
    const text = buildCsv(["企业名", "单元"], [["甲(虚构)", "CQ-01"], ["乙(虚构)", "CQ-02"], ["丙(虚构)", "CQ-03"]]);
    expect(text.endsWith("\r\n")).toBe(false);
    expect(text.endsWith("CQ-03")).toBe(true);
    expect(countCsvCrlf(text)).toBe(3);
    expect(text.split("\r\n")).toHaveLength(4);
    expect(text.split("\r\n")).toHaveLength(countCsvDataRows(text) + 1);
    // 单行表头且无数据：0 个 CRLF，1 段
    const onlyHeader = buildCsv(["a", "b"], []);
    expect(countCsvCrlf(onlyHeader)).toBe(0);
    expect(onlyHeader.split("\r\n")).toHaveLength(1);
  });

  it("RFC 4180 转义：逗号、双引号、换行", () => {
    expect(escapeCsvField("普通")).toBe("普通");
    expect(escapeCsvField("甲,乙")).toBe('"甲,乙"');
    expect(escapeCsvField('说"好"')).toBe('"说""好"""');
    expect(escapeCsvField("第一行\n第二行")).toBe('"第一行\n第二行"');
    expect(escapeCsvField(null)).toBe("");
  });

  it("公式注入防护：以 = + - @ 开头的单元格前置单引号", () => {
    expect(guardFormulaInjection("=1+1")).toBe("'=1+1");
    expect(guardFormulaInjection("+86-10-0000")).toBe("'+86-10-0000");
    expect(guardFormulaInjection("-5")).toBe("'-5");
    expect(guardFormulaInjection("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(guardFormulaInjection("青禾数字科技(虚构)")).toBe("青禾数字科技(虚构)");
    // 正常数字与日期不改变
    expect(guardFormulaInjection(6)).toBe(6);
    expect(guardFormulaInjection("2026-12-16")).toBe("2026-12-16");
  });

  it("buildCsv 组合防护：公式前缀被中和，逗号字段仍按 RFC 4180 加引号", () => {
    const text = buildCsv(["企业名", "备注"], [["=HYPERLINK(\"(虚构)\")", "甲,乙"]]);
    const rows = text.replace(UTF8_BOM, "").split("\r\n");
    expect(rows).toHaveLength(2);
    const line = rows[1];
    expect(line.startsWith('"\'=HYPERLINK(""(虚构)"")",')).toBe(true);
    expect(line).toContain('"甲,乙"');
  });

  it("文件名包含会所代号与导出日期", () => {
    expect(buildCsvFileName("CQ-01", "2026-12-09")).toBe("到期租约_CQ-01_20261209.csv");
  });
});
