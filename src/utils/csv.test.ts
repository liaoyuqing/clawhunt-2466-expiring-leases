import { describe, expect, it } from "vitest";
import { buildCsv, buildCsvFileName, countCsvDataRows, escapeCsvField, UTF8_BOM } from "../utils/csv";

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

  it("RFC 4180 转义：逗号、双引号、换行", () => {
    expect(escapeCsvField("普通")).toBe("普通");
    expect(escapeCsvField("甲,乙")).toBe('"甲,乙"');
    expect(escapeCsvField('说"好"')).toBe('"说""好"""');
    expect(escapeCsvField("第一行\n第二行")).toBe('"第一行\n第二行"');
    expect(escapeCsvField(null)).toBe("");
  });

  it("文件名包含会所代号与导出日期", () => {
    expect(buildCsvFileName("CQ-01", "2026-12-09")).toBe("到期租约_CQ-01_20261209.csv");
  });
});
