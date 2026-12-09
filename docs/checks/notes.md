# 核对说明

- `ac-states.log` 由 `scripts/run-evidence.mjs` 在真实浏览器（Chromium）中读取计算样式生成，字段固定为
  「AC | 状态项 | 期望值 | 实测值 | 证据文件」，LF 换行。
- 颜色取值为 `getComputedStyle` 结果：#d54941（红）、#ed7b2f（橙）、#1f2733（默认）。
- AC3 的 Excel 校验用 SheetJS 以二进制读取 `samples/leases-expiring-sample.csv`，断言 BOM、中文表头与行数。
