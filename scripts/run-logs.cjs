const fs = require("fs");
const cp = require("child_process");
const jobs = [
  { out: "docs/install.log", title: "=== npm ci ===", cmd: "npm ci", tag: "INSTALL_EXIT" },
  { out: "docs/test.log", title: "=== npm run test ===", cmd: "npm run test", tag: "TEST_EXIT" },
  { out: "docs/check-csv.log", title: "=== npm run check:csv ===", cmd: "npm run check:csv", tag: "CHECK_CSV_EXIT" },
  { out: "docs/typecheck.log", title: "=== npx tsc --noEmit ===", cmd: "npx tsc --noEmit", tag: "TSC_EXIT" },
  { out: "docs/build.log", title: "=== npm run build ===", cmd: "npm run build", tag: "BUILD_EXIT" },
  { out: "docs/build.log", title: "=== npm run build:evidence ===", cmd: "npm run build:evidence", tag: "EVIDENCE_BUILD_EXIT", append: true },
  { out: "docs/evidence.log", title: "=== npm run evidence ===", cmd: "npm run evidence", tag: "EVIDENCE_EXIT" },
];
const ANSI = /\u001b\[[0-9;]*m/g;
const report = [];
for (const j of jobs) {
  fs.writeFileSync("scripts/_tmp.out", "", "utf8");
  const r = cp.spawnSync("cmd.exe", ["/d", "/s", "/c", j.cmd + " > scripts\\_tmp.out 2>&1"], { stdio: "inherit", windowsVerbatimArguments: true });
  const code = r.status == null ? 1 : r.status;
  const body = fs.readFileSync("scripts/_tmp.out", "utf8").replace(/\r\n/g, "\n").replace(ANSI, "").trimEnd();
  const block = j.title + "\n" + body + "\n" + j.tag + "=" + code + "\n";
  if (j.append) fs.appendFileSync(j.out, block, "utf8"); else fs.writeFileSync(j.out, block, "utf8");
  report.push(j.cmd + " -> " + j.tag + "=" + code);
}
fs.unlinkSync("scripts/_tmp.out");
console.log(report.join("\n"));
process.exit(0);