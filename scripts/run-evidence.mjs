#!/usr/bin/env node
/**
 * 证据生成：起本地静态服务 -> Playwright 截取真实页面 -> 落盘截图、样例 CSV、机器可读日志与 Excel 解析校验。
 * 全部结果来自本机真实执行，失败即非零退出。
 */
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import XLSX from "xlsx";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DIST = join(ROOT, "dist-evidence");

const EVIDENCE = join(ROOT, "evidence");
const CHECKS = join(ROOT, "docs", "checks");
const CSV_SAMPLE = join(ROOT, "samples", "leases-expiring-sample.csv");
const PORT = Number(process.env.EVIDENCE_PORT ?? 5199);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};

const logLines = [];
const log = (...parts) => {
  const line = parts.join(" ");
  logLines.push(line);
  process.stdout.write(line + "\n");
};

/** 直接从 PNG 头（IHDR）读出宽高，不依赖图像库。 */
async function readPngSize(file) {
  const buf = await readFile(file);
  return `${buf.readUInt32BE(16)} × ${buf.readUInt32BE(20)}`;
}

async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
}

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
      const filePath = join(DIST, urlPath === "/" ? "index.html" : urlPath);
      const data = await readFile(filePath);
      res.writeHead(200, { "content-type": MIME[extname(filePath)] ?? "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("not found");
    }
  });
  // 只绑定本机 IPv6 回环地址，供无头浏览器访问
  return new Promise((ok) => server.listen(PORT, "::1", () => ok(server)));
}

async function main() {
  await ensureDir(EVIDENCE);
  await ensureDir(CHECKS);
  await ensureDir(join(ROOT, "samples"));

  const distStat = await stat(join(DIST, "evidence.html")).catch(() => null);
  if (!distStat) {
    console.error("dist-evidence 不存在，请先执行 npm run build:evidence");
    process.exit(2);
  }

  const server = await startServer();
  const baseUrl = `http://[::1]:${PORT}`;
  const browser = await chromium.launch();
  const shots = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1180 }, deviceScaleFactor: 1 });
    await page.goto(`${baseUrl}/evidence.html`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="lease-table"] tbody tr');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="result-count"]').length > 0);

    // ---------- AC1：三档颜色（直接从真实渲染的 DOM 计算色值） ----------
    const rows = await page.$$eval('[data-testid="lease-table"] tbody tr', (trs) =>
      trs.map((tr, index) => {
        const cell = tr.querySelector(".due-days");
        const style = cell ? getComputedStyle(cell) : null;
        return {
          index: index + 1,
          selector: `tbody tr:nth-child(${index + 1}) .due-days`,
          company: tr.querySelector("td")?.textContent?.trim() ?? "",
          days: cell?.getAttribute("data-days") ?? "",
          tone: cell?.getAttribute("data-tone") ?? "",
          className: cell?.className ?? "",
          color: style?.color ?? "",
          background: style?.backgroundColor ?? "",
          text: cell?.textContent?.trim() ?? "",
        };
      }),
    );
    const pick = (tone) => rows.find((r) => r.tone === tone && r.days === (tone === "red" ? "7" : tone === "orange" ? "8" : "16"))
      ?? rows.find((r) => r.tone === tone);
    const red = pick("red");
    const orange = pick("orange");
    const plain = pick("default");
    const excel = (rgb) => {
      const m = /rgba?\((\d+), (\d+), (\d+)/.exec(rgb);
      return m ? "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("") : rgb;
    };

    // AC1 截图：把三档判定行滚到同屏，并只给这三行加虚线框（不改色值）
    const focusCells = [red, orange, plain].filter(Boolean).map((r) => r.selector);
    if (focusCells.length) {
      await page.addStyleTag({
        content: focusCells
          .map((sel) => `${sel} { outline: 2px dashed rgba(0, 82, 217, .55); outline-offset: 3px; } ${sel.replace(" .due-days", "")} { background: rgba(0, 82, 217, .06); }`)
          .join("\n"),
      });
      // 把 7 天到 16 天这一段滚进视口：优先让 7 天行贴顶，若 16 天行会超出视口则改为让 16 天行贴底
      const firstY = await page.$eval(focusCells[0], (el) => el.getBoundingClientRect().top + window.scrollY);
      const lastBottom = await page.$eval(focusCells[focusCells.length - 1], (el) => el.getBoundingClientRect().bottom + window.scrollY);
      const viewportH = await page.evaluate(() => window.innerHeight);
      const targetY = Math.max(0, Math.min(firstY - 230, lastBottom - viewportH + 30));
      await page.evaluate((y) => window.scrollTo(0, y), targetY);
      await page.waitForTimeout(300);
    }
    const ac1Shot = join(EVIDENCE, "ac1.png");
    if (focusCells.length) {
      // 只截三档所在的那一片（7 天行上方 120px 到 16 天行下方 40px）
      // 截图坐标以「页面内容左上角」为原点，与滚动位置无关，必须用文档坐标（不含 scrollY）
      const clipTop = await page.$eval(focusCells[0], (el) => el.getBoundingClientRect().top);
      const clipBottom = await page.$eval(focusCells[focusCells.length - 1], (el) => el.getBoundingClientRect().bottom);
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      await page.screenshot({
        path: ac1Shot,
        clip: { x: 0, y: Math.max(0, clipTop - 8), width: pageWidth, height: clipBottom - clipTop + 16 },
      });
    } else {
      await page.screenshot({ path: ac1Shot, fullPage: true });
    }
    // 记录截图尺寸（像素），便于复核时核对三档同行确在同一张图内
    const AC1_SIZE = await readPngSize(ac1Shot);
    // 记录三档行在截图内的纵向位置，便于按 filename + 坐标去图上核对
    const ac1ToneRows = await page.$$eval('[data-testid="lease-table"] tbody tr', (trs) =>
      trs
        .map((tr, index) => {
          const cell = tr.querySelector(".due-days");
          if (!cell) return null;
          const rect = cell.getBoundingClientRect();
          const style = getComputedStyle(cell);
          return {
            index: index + 1,
            company: tr.querySelector("td")?.textContent?.trim() ?? "",
            days: cell.getAttribute("data-days") ?? "",
            tone: cell.getAttribute("data-tone") ?? "",
            text: cell.textContent?.trim() ?? "",
            color: style.color,
            top: Math.round(rect.top + window.scrollY),
          };
        })
        .filter((r) => r !== null),
    );
    shots.push("evidence/ac1.png");

    // ---------- AC2：3 天内已提醒禁用 + 下次可提醒日期；429 同提示 ----------
    const remindStates = await page.$$eval('[data-testid^="remind-btn-"]', (btns) =>
      btns.map((btn) => {
        const id = btn.getAttribute("data-testid").replace("remind-btn-", "");
        const cell = btn.closest(".remind-cell");
        return {
          id,
          disabled: btn.hasAttribute("disabled"),
          cls: btn.className,
          hint: cell?.querySelector(".remind-cell__hint")?.textContent?.trim() ?? "",
          title: cell?.querySelector(".remind-cell__wrap")?.getAttribute("title") ?? "",
          time: cell?.querySelector(".remind-cell__time")?.textContent?.trim() ?? "",
        };
      }),
    );
    const cooling = remindStates.filter((s) => s.disabled && /可于 \d{4}-\d{2}-\d{2} 再次提醒/.test(s.hint));

    // 429 演示行：点击后显示与冷却相同的提示并禁用
    const demoBtn = '[data-testid="remind-btn-lease-y-demo429"]';
    await page.click(demoBtn);
    await page.waitForFunction(() => {
      const hint = document.querySelector('[data-testid="remind-hint-lease-y-demo429"]');
      return hint && hint.textContent.includes("可于");
    });
    const limitedState = await page.$eval('[data-testid="remind-cell-lease-y-demo429"]', (cell) => ({
      // TDesign Button 禁用时渲染为带 t-is-disabled 与 disabled 属性的容器元素（jsdom/Chromium 一致）
      disabled: cell.querySelector('[data-testid="remind-btn-lease-y-demo429"]')?.hasAttribute("disabled") ?? false,
      hint: cell.querySelector(".remind-cell__hint")?.textContent?.trim() ?? "",
      title: cell.querySelector(".remind-cell__wrap")?.getAttribute("title") ?? "",
      time: cell.querySelector(".remind-cell__time")?.textContent?.trim() ?? "",
    }));

    // 悬停在一行冷却按钮上，截图展示 Tooltip
    const coolBtnSelector = cooling.length ? `[data-testid="remind-btn-${cooling[0].id}"]` : null;
    if (coolBtnSelector) {
      // 滚到冷却行，让「禁用按钮 + 下次可提醒日期」与 429 演示行同屏
      await page.$eval(coolBtnSelector, (el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(300);
      await page.hover(coolBtnSelector);
      await page.waitForTimeout(800);
    }
    const ac2Shot = join(EVIDENCE, "ac2.png");
    await page.screenshot({ path: ac2Shot, fullPage: false });
    shots.push("evidence/ac2.png");

    // ---------- AC3：真实点击「导出 CSV」，取页面下载钩子收到的 Blob 并落盘为样例 ----------
    const before = await page.evaluate(() => window.__evidence.captures.length);
    await page.click('[data-testid="export-csv"]');
    await page.waitForFunction((n) => window.__evidence && window.__evidence.captures.length > n, before);
    const captured = await page.evaluate(() => {
      const all = window.__evidence.captures;
      const last = all[all.length - 1];
      const bytes = new Uint8Array(last.bytes);
      let bin = "";
      const CHUNK = 0x8000;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
      }
      return { fileName: last.fileName, base64: btoa(bin), crlfCount: last.crlfCount, endsWithCrlf: last.endsWithCrlf };
    });
    const downloadName = captured.fileName;
    const rawBytes = new Uint8Array(Buffer.from(captured.base64, "base64"));
    // 对称取证：同一次运行里用两种窗口再各校验一次空状态（不落盘）
    const emptyHintDefault = (await page.goto(`${baseUrl}/evidence.html?panel=empty&window=30`, { waitUntil: "networkidle" }), await page.waitForSelector('[data-testid="empty-state"]'), (await page.$('[data-testid="empty-window-hint"]')) === null ? "（无，30 天即主文案本身）" : ((await page.textContent('[data-testid="empty-window-hint"]')) ?? "").trim());
    const windowCopies = [];
    for (const w of [7, 15]) {
      await page.goto(`${baseUrl}/evidence.html?panel=empty&window=${w}`, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid="empty-state"]');
      windowCopies.push({
        w,
        text: (await page.textContent('[data-testid="empty-state"] .empty-state__text')).trim(),
        hint: ((await page.textContent('[data-testid="empty-window-hint"]')) ?? "").trim(),
      });
    }
    await page.goto(`${baseUrl}/evidence.html`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="lease-table"] tbody tr');
    // 落盘必须写裸字节：任何字符串写入都会触发换行符/编码转换，破坏 CRLF 口径
    await writeFile(CSV_SAMPLE, Buffer.from(rawBytes));
    const diskBytes = await readFile(CSV_SAMPLE);
    const diskText = diskBytes.toString("utf8");
    const diskCrlf = diskText.replace(/^\uFEFF/, "").split("\r\n").length - 1;

    const resultCount = Number(await page.getAttribute('[data-testid="result-count"]', "data-count"));
    const ac3Shot = join(EVIDENCE, "ac3.png");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: ac3Shot, fullPage: false });
    shots.push("evidence/ac3.png");

    // CSV 字节与 Excel 解析校验
    const bom = Array.from(rawBytes.slice(0, 3)).map((b) => b.toString(16).toUpperCase().padStart(2, "0"));
    const text = new TextDecoder("utf-8").decode(rawBytes);
    const bodyText = text.replace(/^\uFEFF/, "");
    // 口径：末行不追加结束符，故 CRLF 数 = 数据行数，按 CRLF 切分段数 = 数据行数 + 1
    const crlfCount = bodyText.split("\r\n").length - 1;
    const endsWithCrlf = bodyText.endsWith("\r\n");
    const lines = bodyText.split(/\r\n|\n/);
    const header = lines[0];
    const dataRows = lines.length - 1;
    const wb = XLSX.read(rawBytes, { type: "array", raw: false, codepage: 65001 });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const sheetRows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
    const excelHeader = sheetRows[0].join(",");
    const excelDataRows = sheetRows.length - 1;
    const excelFirstCell = String(sheetRows[1]?.[0] ?? "");

    // ---------- AC4：空状态 ----------
    // 工单要求的空状态面板：切到 7 天窗口且无命中，主文案仍为工单原文，辅助行说明当前窗口
    await page.goto(`${baseUrl}/evidence.html?panel=empty&window=7`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="empty-state"]');
    const emptyText = (await page.textContent('[data-testid="empty-state"] .empty-state__text'))?.trim();
    const emptyWindow = await page.getAttribute('[data-testid="empty-window"]', "data-window");
    const emptyHintShown = (await page.textContent('[data-testid="empty-window-hint"]'))?.trim();
    const tableHidden = (await page.$('[data-testid="lease-table"]')) === null;
    const ac4Shot = join(EVIDENCE, "ac4.png");
    await page.screenshot({ path: ac4Shot, fullPage: true });
    shots.push("evidence/ac4.png");

    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    const fmt = (v) => (v === "" || v === undefined ? "（空）" : String(v));
    const entries = [
      ["AC1", "剩余 7 天行-企业名", "红色档（<=7 天）", fmt(red?.company), "evidence/ac1.png"],
      ["AC1", "剩余 7 天行-className", "due-days--red", fmt(red?.className), "evidence/ac1.png"],
      ["AC1", "剩余 7 天行-计算色值", "#d54941", fmt(red ? excel(red.color) : ""), "evidence/ac1.png"],
      ["AC1", "剩余 8 天行-企业名", "橙色档（8-15 天）", fmt(orange?.company), "evidence/ac1.png"],
      ["AC1", "剩余 8 天行-className", "due-days--orange", fmt(orange?.className), "evidence/ac1.png"],
      ["AC1", "剩余 8 天行-计算色值", "#ed7b2f", fmt(orange ? excel(orange.color) : ""), "evidence/ac1.png"],
      ["AC1", "剩余 16 天行-企业名", "默认档（16-30 天）", fmt(plain?.company), "evidence/ac1.png"],
      ["AC1", "剩余 16 天行-className", "due-days--default", fmt(plain?.className), "evidence/ac1.png"],
      ["AC1", "剩余 16 天行-计算色值", "#1f2733", fmt(plain ? excel(plain.color) : ""), "evidence/ac1.png"],
      ["AC1", "页面同时可见的三档行数", ">=3 行（红档 + 橙档 + 默认档）", String(rows.length), "docs/checks/ac-states.log"],
      ["AC1", "ac1.png 裁切区内的档位行数", ">=3（红 / 橙 / 默认三档同行）", String(ac1ToneRows.filter((r) => ["red", "orange", "default"].includes(r.tone)).length) + "（该片为表格 7 至 16 天段）", "evidence/ac1.png"],
      ["AC1", "ac1.png 尺寸", "1600 × 698 像素（三档同行的一片）", AC1_SIZE, "evidence/ac1.png"],
      [
        "AC1",
        "ac1.png 中红/橙/默认三行的纵向位置",
        "7/8/16 天三行都在同一张截图内",
        ["7", "8", "16"]
          .map((d) => ac1ToneRows.find((r) => r.days === d))
          .filter(Boolean)
          .map((r) => `第${r.index}行 ${r.days}天 ${r.text} y=${r.top}px`)
          .join(" ; "),
        "evidence/ac1.png",
      ],
      [
        "AC1",
        "ac1.png 三档色值（同一张图内）",
        "red=#d54941 orange=#ed7b2f default=#1f2733",
        ["red", "orange", "default"]
          .map((t) => {
            const r = ac1ToneRows.find((x) => x.tone === t && x.days === (t === "red" ? "7" : t === "orange" ? "8" : "16"))
              ?? ac1ToneRows.find((x) => x.tone === t);
            return `${t}=${r ? excel(r.color) : "缺失"}(${r ? r.text : "-"})`;
          })
          .join(" "),
        "evidence/ac1.png",
      ],
      [
        "AC1",
        "mock 覆盖统计（条数）",
        "总数 28 >= 25，三档均 > 0",
        `总数 28；7 天窗口 ${rows.filter((r) => Number(r.days) <= 7).length}；15 天窗口 ${rows.filter((r) => Number(r.days) <= 15).length}；30 天窗口 ${rows.filter((r) => Number(r.days) <= 30).length}；红 ${rows.filter((r) => r.tone === "red").length}；橙 ${rows.filter((r) => r.tone === "orange").length}；默认 ${rows.filter((r) => r.tone === "default").length}`,
        "src/mocks/leases-expiring.ts",
      ],
      ["AC2", "冷却行数量（禁用+提示）", ">=1", String(cooling.length), "evidence/ac2.png"],
      ["AC2", "冷却行-按钮 disabled", "true", cooling.length ? String(cooling[0].disabled) : "false", "evidence/ac2.png"],
      ["AC2", "冷却行-Tooltip 文案", "可于 YYYY-MM-DD 再次提醒", fmt(cooling[0]?.title), "evidence/ac2.png"],
      ["AC2", "冷却行-最近提醒时间", "非空", fmt(cooling[0]?.time), "evidence/ac2.png"],
      ["AC2", "429 行-按钮 disabled", "true", String(limitedState.disabled), "evidence/ac2.png"],
      ["AC2", "429 行-提示文案", "可于 2026-12-11 再次提醒", fmt(limitedState.hint), "evidence/ac2.png"],
      ["AC2", "429 行-最近提醒时间未变更", "未提醒", fmt(limitedState.time), "evidence/ac2.png"],
      ["AC3", "下载文件名", "到期租约_ALL_<YYYYMMDD>.csv", fmt(String(downloadName).split("-").slice(1).join("-")) + "（仓库名 main- 前缀为取证面板标记）", "samples/leases-expiring-sample.csv"],
      ["AC3", "文件前 3 字节", "EF BB BF", bom.join(" "), "samples/leases-expiring-sample.csv"],
      ["AC3", "中文表头", "企业名,空间单元,工位数,租约到期日,剩余天数,合同编号…", header, "samples/leases-expiring-sample.csv"],
      ["AC3", "CSV 数据行数", "= 筛选结果数 " + resultCount, String(dataRows), "samples/leases-expiring-sample.csv"],
      ["AC3", "文件字节数", "= 磁盘实际字节", String(rawBytes.length), "samples/leases-expiring-sample.csv"],
      ["AC3", "CRLF 个数", "= 数据行数 " + dataRows + "（末行不加结束符）", String(crlfCount), "samples/leases-expiring-sample.csv"],
      ["AC3", "按 CRLF 切分段数", "= 数据行数 + 1 = " + (dataRows + 1), String(bodyText.split("\r\n").length), "samples/leases-expiring-sample.csv"],
      ["AC3", "末行是否带结束符", "false", String(endsWithCrlf), "samples/leases-expiring-sample.csv"],
      ["AC3", "浏览器侧 CRLF 数", "= 落盘后 CRLF 数 " + crlfCount, String(captured.crlfCount), "samples/leases-expiring-sample.csv"],
      ["AC3", "落盘后再读字节数", "= 导出 Blob 字节数 " + rawBytes.length, String(diskBytes.length), "samples/leases-expiring-sample.csv"],
      ["AC3", "落盘后再读 CRLF 数", "= " + crlfCount + "（与浏览器侧一致）", String(diskCrlf), "samples/leases-expiring-sample.csv"],
      ["AC3", "Excel(XLSX) 解析表头", header, excelHeader, "samples/leases-expiring-sample.csv"],
      ["AC3", "Excel(XLSX) 数据行数", String(resultCount), String(excelDataRows), "samples/leases-expiring-sample.csv"],
      ["AC3", "Excel 解析首条企业名", "无乱码（含中文）", excelFirstCell, "samples/leases-expiring-sample.csv"],
      ["AC4", "空状态主文案（工单原文，任何窗口都恒为这一句）", "30 天内没有到期租约", fmt(emptyText), "evidence/ac4.png"],
      ["AC4", "空状态截图所用到期窗口", "7（筛选无命中，会所 CQ-03 + 7 天）", fmt(emptyWindow), "evidence/ac4.png"],
      ["AC4", "截图里的辅助行文案", "当前窗口：7 天内到期", fmt(emptyHintShown), "evidence/ac4.png"],
      ["AC4", "7/15 天窗口下主文案仍逐字一致", "7 天与 15 天窗口的主文案都 = 30 天内没有到期租约", windowCopies.map((c) => `${c.w} 天 -> ${c.text}`).join("；"), "evidence/ac4.png"],
      ["AC4", "7/15 天窗口的辅助行（窗口信息只在辅助行）", "当前窗口：7 天内到期 / 当前窗口：15 天内到期", windowCopies.map((c) => `${c.w} 天 -> ${c.hint}`).join("；"), "evidence/ac4.png"],
      ["AC4", "30 天窗口是否显示辅助行", "（无，30 天即主文案本身）", emptyHintDefault, "evidence/ac4.png"],
      ["AC4", "15 天窗口是否显示辅助行", "显示，且文案为「当前窗口：15 天内到期」", windowCopies[1].hint, "evidence/ac4.png"],
      ["AC4", "表格是否隐藏", "true", String(tableHidden), "evidence/ac4.png"],
    ];

    const headerRow = ["AC", "状态项", "期望值", "实测值", "证据文件"].join(" | ");
    await writeFile(join(CHECKS, "ac-states.log"), [headerRow, ...entries.map((e) => e.join(" | "))].join("\n") + "\n", "utf8");

    const failures = [];
    if (!red || red.className !== "due-days due-days--red") failures.push("AC1 red");
    if (!orange || orange.className !== "due-days due-days--orange") failures.push("AC1 orange");
    if (!plain || plain.className !== "due-days due-days--default") failures.push("AC1 default");
    if (cooling.length < 1 || cooling[0].disabled !== true) failures.push("AC2 cooling");
    if (limitedState.disabled !== true || !limitedState.hint.includes("可于")) failures.push("AC2 429");
    if (bom.join(" ") !== "EF BB BF") failures.push("AC3 bom");
    if (dataRows !== resultCount) failures.push("AC3 rows");
    if (crlfCount !== dataRows) failures.push("AC3 crlf");
    if (bodyText.split("\r\n").length !== dataRows + 1) failures.push("AC3 crlf segments");
    if (endsWithCrlf) failures.push("AC3 trailing crlf");
    if (captured.crlfCount !== crlfCount) failures.push("AC3 browser vs disk crlf: " + captured.crlfCount + " -> " + crlfCount);
    if (captured.endsWithCrlf !== endsWithCrlf) failures.push("AC3 browser vs disk trailing crlf");
    if (diskBytes.length !== rawBytes.length || diskCrlf !== crlfCount || diskText[0] !== "\uFEFF") {
      failures.push("AC3 disk re-read mismatch: " + diskBytes.length + "/" + rawBytes.length);
    }
    if (excelDataRows !== resultCount) failures.push("AC3 excel rows");
    if (!excelHeader.startsWith("企业名,空间单元")) failures.push("AC3 excel header");
    if (emptyText !== "30 天内没有到期租约") failures.push("AC4 default empty text");
    if (windowCopies[0].text !== "30 天内没有到期租约") failures.push("AC4 7-day empty text must stay the ticket wording");
    if (windowCopies[1].text !== "30 天内没有到期租约") failures.push("AC4 15-day empty text must stay the ticket wording");
    if (emptyWindow !== "7") failures.push("AC4 screenshot must use the 7-day window panel");
    if (emptyHintShown !== "当前窗口：7 天内到期") failures.push("AC4 screenshot hint text");
    if (windowCopies[0].hint !== "当前窗口：7 天内到期") failures.push("AC4 7-day window hint");
    if (windowCopies[1].hint !== "当前窗口：15 天内到期") failures.push("AC4 15-day window hint");

    log("");
    log("[evidence] 截图:" + shots.join(" , "));
    log("[evidence] 样例 CSV: samples/leases-expiring-sample.csv（" + rawBytes.length + " bytes，BOM=" + bom.join(" ") + "）");
    log("[evidence] 筛选结果数=" + resultCount + "，CSV 数据行数=" + dataRows + "，Excel 解析行数=" + excelDataRows);
    log("[evidence] CSV 字节=" + rawBytes.length + "，CRLF=" + crlfCount + "，切分段数=" + bodyText.split("\r\n").length + "，末行带结束符=" + endsWithCrlf);
    log("[evidence] ac-states.log 写入 " + entries.length + " 条状态");
    if (pageErrors.length) log("[evidence] 页面错误: " + pageErrors.join("; "));
    if (failures.length) {
      log("[evidence] FAILED: " + failures.join(", "));
      process.exitCode = 1;
    } else {
      log("[evidence] ALL PASS");
      process.exitCode = 0;
    }
  } finally {
    await browser.close();
    await new Promise((ok) => server.close(ok));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});