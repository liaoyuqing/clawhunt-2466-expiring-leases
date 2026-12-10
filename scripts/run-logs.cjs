const fs = require("fs");
const path = require("path");
const cp = require("child_process");
// 用绝对 cmd.exe：PATH 里的 cmd 可能不是系统 cmd
const CMD = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "cmd.exe");
const JOBS = [
  ["install", "=== npm ci ===", "npm ci", "INSTALL_EXIT"],
  ["test", "=== npm run test ===", "npm run test", "TEST_EXIT"],
  ["check-csv", "=== npm run check:csv ===", "npm run check:csv", "CHECK_CSV_EXIT"],
  ["typecheck", "=== npx tsc --noEmit ===", "npx tsc --noEmit", "TSC_EXIT"],
  ["build", "=== npm run build ===", "npm run build", "BUILD_EXIT"],
  ["build-evidence", "=== npm run build:evidence ===", "npm run build:evidence", "EVIDENCE_BUILD_EXIT"],
  ["evidence", "=== npm run evidence ===", "npm run evidence", "EVIDENCE_EXIT"],
];
const OUT = {
  install: "docs/install.log",
  test: "docs/test.log",
  "check-csv": "docs/check-csv.log",
  typecheck: "docs/typecheck.log",
  build: "docs/build.log",
  "build-evidence": "docs/build.log",
  evidence: "docs/evidence.log",
};
const tmpDir = path.join(__dirname, "..", ".tmp-logs");
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir);
const report = [];
for (const [key, title, cmd, tag] of JOBS) {
  const raw = path.join(tmpDir, key + ".raw");
  // 先直接 spawn 捕获，避免 cmd 重定向按控制台代码页转码
  let buf = Buffer.alloc(0);
  let status = 1;
  try {
    const r = cp.spawnSync(CMD, ["/d", "/s", "/c", cmd], { encoding: "buffer", windowsHide: true, windowsVerbatimArguments: true });
    buf = Buffer.concat([r.stdout || Buffer.alloc(0), r.stderr || Buffer.alloc(0)]);
    status = r.status == null ? 1 : r.status;
  } catch (e) {
    buf = Buffer.from(String(e && e.stack ? e.stack : e), "utf8");
  }
  fs.writeFileSync(raw, buf);
  if (status !== 0) console.error("[" + key + "] " + cmd + " exit=" + status);
  report.push(key + " -> " + cmd + " exit " + status);
  fs.writeFileSync(path.join(tmpDir, key + ".json"), JSON.stringify({ title, tag, out: OUT[key], status }));
}
console.log(report.join("\n"));

// 第二步：把 .raw 解码成 UTF-8、清洗本机路径后写进 docs/*.log
const cwd = process.cwd().replace(/\\/g, "/");
const cwdBs = cwd.replace(/\//g, "\\");
function bestDecode(buf) {
  const utf8 = buf.toString("utf8");
  if (!utf8.includes("\uFFFD")) return { text: utf8, enc: "utf8" };
  const latin = buf.toString("latin1");
  // 用 TextDecoder 按 chcp 代码页解码
  let best = null;
  for (const enc of ["gb18030", "gbk", "big5"]) {
    try {
      const t = new TextDecoder(enc, { fatal: false }).decode(buf);
      const bad = (t.match(/\uFFFD/g) || []).length;
      const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
      const score = cjk - bad * 3;
      if (!best || score > best.score) best = { text: t, enc, score };
    } catch (e) { /* 引擎不支持该编码 */ }
  }
  if (best && best.score > 0) return best;
  // 中文字符被按 cp437 等 OEM 代码页转成了符号：用 cp437 反查字节后再按 cp936 解
  const CP437 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0";
  const bytes = Buffer.alloc(latin.length);
  for (let i = 0; i < latin.length; i++) {
    const ch = latin[i];
    const code = ch.charCodeAt(0);
    if (code < 0x80) { bytes[i] = code; continue; }
    const idx = CP437.indexOf(ch);
    bytes[i] = idx >= 0 ? idx : code & 0xff;
  }
  for (const enc of ["gb18030", "gbk"]) {
    try {
      const t = new TextDecoder(enc).decode(bytes);
      const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
      if (cjk > 0) return { text: t, enc: "cp437->" + enc };
    } catch (e) { /* ignore */ }
  }
  return { text: utf8, enc: "utf8-lossy" };
}
const dir = path.join(__dirname, "..", ".tmp-logs");
const ANSI = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");

const order = ["install", "test", "check-csv", "typecheck", "build", "build-evidence", "evidence"];
const lines = [];
for (const key of order) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, key + ".json"), "utf8"));
  const raw = fs.readFileSync(path.join(dir, key + ".raw"));
  const dec = bestDecode(raw);
  let text = dec.text.replace(/\r\n/g, "\n").replace(ANSI, "").trimEnd();
  text = text.split(cwd).join("./").split(cwdBs).join("./");
  // 只清洗本机路径式写法（盘符 + 斜杠/反斜杠），保留 https:// 之类的 URL
  text = text.replace(/(^|[\s("\x27`])([A-Za-z]):[\\/][^\s"\x27`)]*/g, "$1<abs>");
  console.log("[log] " + key + " encoding=" + dec.enc);
  lines.push({ out: meta.out, append: key === "build-evidence", block: meta.title + "\n" + text + "\n" + meta.tag + "=" + meta.status + "\n" });
}
for (const item of lines) {
  if (item.append) fs.appendFileSync(item.out, item.block, "utf8");
  else fs.writeFileSync(item.out, item.block, "utf8");
}
