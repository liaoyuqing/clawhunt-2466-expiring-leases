const fs = require("fs");
const cp = require("child_process");
function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return b.toString("utf16le");
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return b.slice(3).toString("utf8");
  return b.toString("utf8");
}
const plain = cp.spawnSync("node", ["-e", "process.stdout.write(JSON.stringify(process.env))"], { encoding: "buffer" });
const env = Object.assign({}, process.env, { DSH_LOG_UTF8: "1", NODE_OPTIONS: (process.env.NODE_OPTIONS || "") });
const jobs = [
  { out: "docs/install.log", quiet: "docs/install.raw.log", title: "=== npm ci ===", cmd: "npm ci", tag: "INSTALL_EXIT" },
  { out: "docs/test.log", quiet: "docs/test.raw.log", title: "=== npm run test ===", cmd: "npm run test", tag: "TEST_EXIT" },
  { out: "docs/typecheck.log", quiet: "docs/typecheck.raw.log", title: "=== npx tsc --noEmit ===", cmd: "npx tsc --noEmit", tag: "TSC_EXIT" },
  { out: "docs/build.log", quiet: "docs/build.raw.log", title: "=== npm run build ===", cmd: "npm run build", tag: "BUILD_EXIT" },
  { out: "docs/build.log", quiet: "docs/build-evidence.raw.log", title: "=== npm run build:evidence ===", cmd: "npm run build:evidence", tag: "EVIDENCE_BUILD_EXIT", append: true },
  { out: "docs/evidence.log", quiet: "docs/evidence.raw.log", title: "=== npm run evidence ===", cmd: "npm run evidence", tag: "EVIDENCE_EXIT" },
];
const report = [];
for (const j of jobs) {
  const r = cp.spawnSync("cmd", ["/c", j.cmd], { encoding: "buffer", env });
  const text = (decode(r.stdout || Buffer.alloc(0)) + decode(r.stderr || Buffer.alloc(0))).replace(/\r\n/g, "\n").replace(/\u001b\[[0-9;]*m/g, "").trimEnd();
  fs.writeFileSync(j.quiet, text, "utf8");
  const block = j.title + "\n" + text + "\n" + j.tag + "=" + r.status + "\n";
  if (j.append) fs.appendFileSync(j.out, block, "utf8"); else fs.writeFileSync(j.out, block, "utf8");
  report.push(j.cmd + " -> " + j.tag + "=" + r.status + " (stdout_chars=" + text.length + ")");
}
console.log(report.join("\n"));
process.exit(0);