/**
 * 离线确定性判据（无浏览器、无 jsdom、无 xlsx）：npm run check:csv
 *
 * 用工程自带 devDependency typescript（node_modules/typescript）把 src/utils 下与线上页面同一份纯函数源码
 * 转译成 ESM 到 scripts/.cache-csv-offline/（已进 .gitignore），再 import 编译产物，用与页面完全相同的
 * filterLeases + toCsvRows + buildCsv 生成 CSV，逐条断言字节级口径。全程只用 Node 与本地已装的 typescript：
 * 不启浏览器、不需要 jsdom、不需要 xlsx、不联网。编译失败或断言不过都以非 0 退出码结束，不做静默跳过。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(HERE, ".cache-csv-offline");

/** 参与编译的源码：与页面共用同一份实现，脚本里不复制任何业务逻辑。 */
const SOURCES = [
  "src/utils/date.ts",
  "src/utils/lease-days.ts",
  "src/utils/filters.ts",
  "src/utils/csv-core.ts",
  "src/utils/export-csv.ts",
];

let ts = null;
try {
  ts = (await import("typescript")).default;
} catch (err) {
  console.error("[check:csv] 找不到 typescript：请先 npm ci（或 npm install）再运行 npm run check:csv。");
  process.exit(2);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const compileErrors = [];
for (const rel of SOURCES) {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) {
    compileErrors.push(rel + ": 源文件不存在");
    continue;
  }
  const out = ts.transpileModule(readFileSync(abs, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, isolatedModules: true },
    fileName: abs,
  }).outputText;
  const dest = join(OUT, rel.replace(/^src\//, "").replace(/\.ts$/, ".mjs"));
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, out.replace(/from "(\.\/[^"]+)"/g, "from \"$1.mjs\""), "utf8");
}
if (compileErrors.length) {
  console.error("[check:csv] 源码编译失败，未做断言：");
  for (const e of compileErrors) console.error("  - " + e);
  process.exit(2);
}

// 防伪：确认缓存目录的修改时间是本次运行刷新的，绝不可能是上一次留下的旧编译产物
const cacheMtime = statSync(OUT).mtimeMs;
const load = (f) => import(pathToFileURL(join(OUT, f)).href);
const dateMod = await load("utils/date.mjs");
const daysMod = await load("utils/lease-days.mjs");
const filMod = await load("utils/filters.mjs");
const csvMod = await load("utils/csv-core.mjs");
const expMod = await load("utils/export-csv.mjs");

const { formatDate } = dateMod;
const { remainingDays } = daysMod;
const { filterLeases } = filMod;
const { buildCsv, countCsvCrlf, countCsvDataRows, buildCsvFileName, UTF8_BOM, CSV_EOL } = csvMod;
const { CSV_HEADERS, toCsvRows } = expMod;
const cacheFresh = Date.now() - cacheMtime < 120000;


const now = new Date(2026, 11, 10, 9, 0, 0);

/** 手工构造的确定性 mock 行：与 src/mocks/leases-expiring.ts 同一条拼装约定（合法行即被选中），
 *  唯一的差别是这里的时间基准固定为 now，便于在无浏览器环境复算。 */
function fakeRow(dayOffset, seq) {
  const iso = formatDate(new Date(now.getTime() + dayOffset * 86400000));
  return {
    leaseId: "lease-offline-" + String(seq).padStart(2, "0"),
    siteCode: "CQ-01",
    siteName: "青川会所(虚构)",
    floor: "2F",
    unitCode: "2F-Z" + String(seq).padStart(2, "0"),
    productType: "独立办公室",
    companyName: "离线校验企业" + seq + "(虚构)",
    seatCount: 4,
    leaseEndDate: iso,
    contractNo: "HT-OFFLINE-" + String(seq).padStart(4, "0"),
    originalConsultant: "测试顾问",
    memberManager: "测试经理",
    lastRemindedAt: null,
  };
}


// 30 条落在 1 至 30 天，1 条落在 31 天（必须被 30 天窗口筛掉），故 30 天窗口应筛出 30 条
const rows = [];
for (let i = 1; i <= 30; i += 1) rows.push(fakeRow(i, i));
rows.push(fakeRow(31, 31));

// 过滤用页面同一份筛选函数 filterLeases（窗口 30 天、其它筛选为空），不是手写的 <= 30
const filtered = filterLeases(rows, { clubCode: "", expiryWindow: 30, floor: "", productType: "", keyword: "" }, now);
const csv = buildCsv(CSV_HEADERS, toCsvRows(filtered, now));
const bytes = Buffer.from(csv, "utf8");

const checks = [];
function check(name, expect, actual, pass) {
  checks.push({ name, expect, actual, ok: !!pass });
}

const bom3 = [bytes[0], bytes[1], bytes[2]].map(function (b) { return b.toString(16).toUpperCase().padStart(2, "0"); }).join(" ");
check("文件前 3 字节（UTF-8 BOM）", "EF BB BF", bom3, bom3 === "EF BB BF");

const crlf = countCsvCrlf(csv);
check("CRLF 个数", "= 数据行数 " + filtered.length, String(crlf), crlf === filtered.length);

const segments = csv.replace(UTF8_BOM, "").split("\r\n").length;
check("按 CRLF 切分段数", "= 表头 1 + 数据行 " + filtered.length, String(segments), segments === filtered.length + 1);

check("末行是否带结束符", "false", String(csv.endsWith("\r\n")), csv.endsWith("\r\n") === false);

const header = csv.replace(UTF8_BOM, "").split("\r\n")[0].replace(/^\uFEFF/, "").split(",");
check("表头 9 列且全中文", "企业名,空间单元,工位数,租约到期日,剩余天数,合同编号,原签约顾问,交接的会员经理,最近一次提醒时间", header.join(","), header.length === 9 && header.every(function (h) { return /^[\u4e00-\u9fa5]+$/.test(h); }));

const dataRows = countCsvDataRows(csv);
check("数据行数 = 筛选结果数", String(filtered.length), String(dataRows), dataRows === filtered.length);

check("筛选：31 天的行被 30 天窗口排除", "总行 31 → 筛出 30", rows.length + " → " + filtered.length, rows.length === 31 && filtered.length === 30);

check("导出文件名含会所代号与日期", "到期租约_CQ-01_20261210.csv", buildCsvFileName("CQ-01", "2026-12-10"), buildCsvFileName("CQ-01", "2026-12-10") === "到期租约_CQ-01_20261210.csv");

const quoting = csvMod.escapeCsvField("含,逗号\"与引号");
check("RFC 4180 转义", "\"含,逗号\"\"与引号\"", quoting, quoting === "\"含,逗号\"\"与引号\"");

const guarded = csvMod.guardFormulaInjection("=SUM(A1:A2)");
// 仓库里的真实样例 CSV（由页面导出、evidence 步骤落盘）同样按字节校验，确保样例文件与生成逻辑同源
const samplePath = join(ROOT, "samples", "leases-expiring-sample.csv");
const sampleBytes = readFileSync(samplePath);
const sampleText = sampleBytes.toString("utf8");
const sampleBom = [sampleBytes[0], sampleBytes[1], sampleBytes[2]].map(function (b) { return b.toString(16).toUpperCase().padStart(2, "0"); }).join(" ");
check("样例 CSV 前 3 字节（UTF-8 BOM）", "EF BB BF", sampleBom, sampleBom === "EF BB BF");
const sampleCrlf = countCsvCrlf(sampleText);
const sampleRows = countCsvDataRows(sampleText);
check("样例 CSV CRLF 个数 = 数据行数", "= " + sampleRows, String(sampleCrlf), sampleCrlf === sampleRows);
check("样例 CSV 按 CRLF 切分段数", "= 表头 1 + 数据行 " + sampleRows, String(sampleText.replace(UTF8_BOM, "").split(CSV_EOL).length), sampleText.replace(UTF8_BOM, "").split(CSV_EOL).length === sampleRows + 1);
check("样例 CSV 末行是否带结束符", "false", String(sampleText.endsWith(CSV_EOL)), sampleText.endsWith(CSV_EOL) === false);
check("样例 CSV 数据行数 = 页面筛选结果数 28（默认 30 天窗口）", "28", String(sampleRows), sampleRows === 28);
// 样例 CSV 以 EF BB BF 开头，比对表头前必须去掉 BOM；下面两条断言把这一步做成可见的自证
const sampleHeaderRaw = sampleText.split(CSV_EOL)[0];
const sampleHeaderAfterBomStrip = sampleText.replace(UTF8_BOM, "").split(CSV_EOL)[0];
check(
  "样例 CSV 未去 BOM 时首格与 CSV_HEADERS 不等（证明比对前必须去 BOM）",
  "带 BOM 首格应为 \\uFEFF企业名…，且 !== CSV_HEADERS.join(\",\")",
  "带 BOM 首格首字符为 " + ("U+" + sampleHeaderRaw.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")) + "，末尾为 " + ("U+" + sampleHeaderRaw.slice(-1).charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")) + "，与 CSV_HEADERS 首格" + (sampleHeaderRaw === CSV_HEADERS.join(",") ? "相等" : "不相等"),
  sampleHeaderRaw.charCodeAt(0) === 0xfeff && sampleHeaderRaw !== CSV_HEADERS.join(",")
);
check(
  "样例 CSV 表头（去除 U+FEFF BOM 后）与 CSV_HEADERS 逐字一致",
  "去 BOM 后首格与 CSV_HEADERS 两值相同：" + CSV_HEADERS.join(","),
  "去 BOM 后首格=" + sampleHeaderAfterBomStrip,
  sampleHeaderAfterBomStrip === CSV_HEADERS.join(",")
);

check("转译缓存目录是本次运行刷新的（未复用旧产物）", "距今 < 120000 ms", String(Math.round(Date.now() - cacheMtime)) + " ms", cacheFresh);
check("公式注入防护", "'=SUM(A1:A2)", String(guarded), guarded === "'=SUM(A1:A2)");

const failed = checks.filter(function (c) { return !c.ok; });
console.log("[check:csv] 离线确定性判据（Node " + process.version + " / " + process.platform + "，无浏览器、无 jsdom、无 xlsx）");
console.log("[check:csv] 由 src/utils/{date,lease-days,filters,csv-core,export-csv}.ts 同一份源码（typescript 转译）生成 CSV，共 " + checks.length + " 条断言");
for (const c of checks) {
  console.log("  " + (c.ok ? "PASS" : "FAIL") + "  " + c.name + " | 期望 " + c.expect + " | 实测 " + c.actual);
}
rmSync(OUT, { recursive: true, force: true });
if (failed.length) {
  console.log("[check:csv] FAILED " + failed.length + " / " + checks.length);
  process.exit(1);
}
console.log("[check:csv] 样例文件 samples/leases-expiring-sample.csv 一并按字节校验（同源生成、由 npm run evidence 覆盖落盘）");
console.log("[check:csv] ALL PASS " + checks.length + " / " + checks.length);
process.exit(0);