# clawhunt-2466 · 30 天内到期租约清单页（/sales/leases/expiring）

会员空间平台「业务员工作台 v1」的到期租约页：按会所 / 到期窗口 / 楼层 / 产品类型 / 企业名筛选，剩余天数按
≤7 天红、8–15 天橙、16–30 天默认色三档着色，行内可「提醒会员经理」（3 天冷却 + 429 提示），顶部可导出当前筛选结果为
UTF-8 BOM 中文表头 CSV。全部数据为虚构 mock，无真实企业或个人信息。

技术栈：React 18 + TypeScript + TDesign（tdesign-react 1.19）+ Vite 5；组件测试 Vitest 2 + Testing Library；
截图 Playwright（Chromium）。

## 1. 目录结构

```text
src/
  api/leaseApi.ts                       # 适配层：mock 实现 + 真实后端 fetch 实现（对接点只在这里）
  config/routes.ts                      # 路由常量与接口路径常量
  mocks/leases-expiring.ts              # 28 条虚构租约，覆盖三档颜色 / 冷却行 / 超窗口行
  pages/sales/leases/expiring/
    index.tsx                           # 页面：筛选、表格、行操作、空状态、导出
    ExpiringFilters.tsx                 # 筛选条
    RemindButton.tsx                    # 「提醒会员经理」按钮（冷却 / 429 / loading）
    index.css                           # 三档着色等样式
    index.test.tsx                      # 页面组件测试（AC1–AC4）
  utils/csv-core.ts                     # CSV 纯函数（无 DOM）：BOM、公式注入防护、RFC4180 转义、行数统计、文件名
  utils/csv.ts                          # = csv-core 的转出 + downloadTextFile（唯一浏览器依赖）
  utils/export-csv.ts                   # 表格行 → CSV 列（9 列中文表头），页面与离线判据共用
  utils/date.ts, utils/lease-days.ts, utils/filters.ts
  evidence/                             # 取证页（只用于截图与样例导出，不参与业务页面）
scripts/run-evidence.mjs                # 起静态服务 + Playwright 截图 + 落盘样例 CSV + Excel 解析校验
scripts/run-logs.cjs                    # 依次执行命令行并原样写入 docs/*.log（不改写输出）
scripts/csv-offline-check.mjs           # 离线确定性判据（npm run check:csv）：不启浏览器，逐条断言 CSV 字节口径
evidence/ac1.png … ac4.png              # 四个 AC 的截图
samples/leases-expiring-sample.csv      # 真实导出的样例 CSV（含 BOM）
docs/checks/ac-states.log               # 机器可读证据日志（AC | 状态项 | 期望值 | 实测值 | 证据文件）
docs/install.log, docs/test.log, docs/typecheck.log, docs/build.log, docs/evidence.log
                                        # 安装 / 测试 / 类型检查 / 构建 / 截图的原始输出与退出码
```

## 2. 依赖与运行

需要 Node 18+（实测 Node 26.13.1 / npm 11.20）。

```bash
npm ci               # 或 npm install，按 package-lock.json 安装
npm run dev          # 开发服务器，端口 5186，浏览器打开 /sales/leases/expiring
npm run demo         # 独立演示入口（mock，无后端无登录），打开 /demo.html
npm run test         # 组件测试与单元测试，55 个用例
npm run check:csv    # 离线确定性判据（纯 Node，不启浏览器），18 条断言
npm run build        # tsc --noEmit + vite build，产物 dist/
npm run build:evidence   # 取证页构建，产物 dist-evidence/，入口 /evidence.html
npm run evidence     # 依赖 dist-evidence/，Playwright 截图 + 生成样例 CSV 与 ac-states.log
```

一条命令跑完：`npm run check`（test → tsc → check:csv → build → evidence）。

预期输出（本机实测，原始输出见 docs/*.log）：

- `npm ci` → `added 208 packages`，`INSTALL_EXIT=0`；
- `npm run test` → `Test Files 5 passed (5)` / `Tests 55 passed (55)`，`TEST_EXIT=0`；
- `npm run check:csv` → 18 条 `PASS` + `[check:csv] ALL PASS 18 / 18`，`CHECK_CSV_EXIT=0`；
- `npx tsc --noEmit` → 无输出，`TSC_EXIT=0`；
- `npm run build` → `✓ built in ...`，dist/ 下 index.html + assets，`BUILD_EXIT=0`；
- `npm run evidence` → `[evidence] ALL PASS`，`EVIDENCE_EXIT=0`，生成 evidence/ac1–ac4.png、samples/leases-expiring-sample.csv、docs/checks/ac-states.log。

## 3. mock 与对接点

- 列表：`GET /api/sales/leases/expiring` → `{ items: LeaseRow[], total: number }`。
- 提醒：`POST /api/sales/leases/{lease_id}/remind-member-manager`
  - 成功 200：`{ lastRemindedAt: string, nextRemindDate: string }`；
  - 3 天内已提醒 429：`{ code: "REMIND_COOLDOWN", nextRemindDate: "YYYY-MM-DD" }` → 页面显示「可于 YYYY-MM-DD 再次提醒」并禁用按钮。
- 替换位置：`src/api/leaseApi.ts` 的 `createLeaseApi()`。默认走 `createMockLeaseApi()`；
  设置环境变量 `VITE_USE_MOCK=0` 即改用 `createHttpLeaseApi()` 的 fetch 实现，页面代码无需改动。接口路径集中在 `src/config/routes.ts`。
- fetch 路径的防御性处理（`src/api/leaseApi.ts`）：
  - 关键词（企业名）只在浏览器内存里过滤（`filterLeases()` 的 `companyName.toLowerCase().includes(kw)`），**不进入任何请求**：`listExpiringLeases()` 无入参、URL 只有常量 `API.listExpiringLeases`、没有查询串；提醒接口只把后端返回的租约主键 `lease_id` 拼进路径。`leaseApi.test.ts` 有 2 条测试守住：`listExpiringLeases.length === 0`；含 `a&b=c d/#?` 的关键词过滤不抛错且 fetcher 收到的 URL 恒为 `[API.listExpiringLeases]`（不含 `&`、`#`、`?`）。
- 响应体统一经 `readBody()` 安全解析：先 `res.json()`，失败再 `res.text()`，都失败回落到空对象，**不会抛解析异常**；
  - 非 2xx 一律抛具名 `ApiError`（带 `status` 与中文文案，文案优先取后端 `message`，否则「…（HTTP 状态码）」）；
  - 429 单独映射为 `RateLimitedError`（`status=429`，带 `nextRemindDate`），页面显示与冷却期一致的「可于 … 再次提醒」；
  - `fetch` 网络异常转成 `ApiError(status=0)`；页面层只展示 `ApiError.message`，未知异常走兜底文案，不显示堆栈、不产生未捕获 rejection。
- CSV 导出侧（`src/utils/csv.ts`）：字段先做公式注入防护（以 `=`、`+`、`-`、`@` 开头的文本前置单引号），
  再按 RFC 4180 转义（含逗号 / 双引号 / 换行的字段加引号并双写引号）。
- 合同详情跳转：`/sales/contracts/{合同编号}`（路由常量 `ROUTES.contractDetail`），合同详情页由其他工单提供，本页只做跳转。
- 无外部账号、无第三方 SDK、无后端依赖即可运行。

## 4. 验收逐条

| AC | 判据 | 组件测试 | 证据 |
| --- | --- | --- | --- |
| AC1 剩余 7/8/16 天分别红/橙/默认色 | className `due-days--red` / `--orange` / `--default`，计算色值 `#d54941` / `#ed7b2f` / `#1f2733` | `index.test.tsx` AC1 两个用例 + `lease-days.test.ts` 档位表 | evidence/ac1.png，docs/checks/ac-states.log |
| AC2 3 天内已提醒：按钮禁用 + 下次可提醒日期 | 按钮带 disabled；提示「可于 YYYY-MM-DD 再次提醒」；429 同提示 | `index.test.tsx` AC2 四个用例 | evidence/ac2.png |
| AC3 导出 CSV 用 Excel 打开不乱码、行数 = 筛选结果数 | 前 3 字节 EF BB BF、中文表头、行数 = 筛选结果数 | `csv.test.ts` 8 个用例（含末行不带结束符的 CRLF 口径）+ `index.test.tsx` AC3 两个用例 + `npm run check:csv` 18 条离线断言 | samples/leases-expiring-sample.csv、evidence/ac3.png、docs/checks/ac-states.log |
| 加载失败兜底（附加用例） | 只显示中文提示 / 兜底文案，不含堆栈 | `index.test.tsx` 2 个用例 + `api/leaseApi.test.ts` 7 个用例 | docs/test.log |
| AC4 无数据空状态 | 主文案随当前到期窗口生成：30 天窗口逐字为工单原文「30 天内没有到期租约」，7 天「7 天内没有到期租约」，15 天「15 天内没有到期租约」（无辅助提示行） | `index.test.tsx` AC4 八例（默认 30 天、7 天、15 天、会所 CQ-03 + 7 天无命中各 1 例，`it.each` 30/7/15 三例参数化，关键词无命中 1 例） | evidence/ac4.png，docs/checks/ac-states.log |

### AC3 「用 Excel 打开不乱码」的验证方法

1. 字节层面：文件前 3 个字节必须是 `EF BB BF`（UTF-8 BOM），Excel 见到 BOM 才按 UTF-8 解码中文；
   没有 BOM 的 CSV 会被按本地 ANSI 代码页打开，中文变乱码。可用 `Format-Hex samples/leases-expiring-sample.csv` 查看首行。
2. 表头为中文：企业名、空间单元、工位数、租约到期日、剩余天数、合同编号、原签约顾问、交接的会员经理、最近一次提醒时间。
3. Excel 可读：`scripts/run-evidence.mjs` 用纯 Node 读字节后按 UTF-8 解码（不依赖任何第三方解析库），断言首行等于 9 列中文表头、无替换字符 U+FFFD、企业名可读、
   数据行数等于页面上的筛选结果数（实测 28 = 28）。Windows 上也可双击该文件，Excel 直接显示中文表头与中文企业名。
4. 行数：`CSV 数据行数 = 当前筛选结果数`，不导出全表；样例为「全部会所 · 30 天窗口」共 28 条。
   行尾口径：每行 `\r\n` 结尾、末行不追加结束符，故 `CRLF 个数 = 数据行数 28`，按 CRLF 切分段数 `= 29`；`docs/checks/ac-states.log` 里同时记录浏览器侧与落盘后再读的 CRLF 数，二者必须一致。
   文件名规则 `到期租约_{会所代号}_{导出日期}.csv`：选中具体会所时用该会所代号（如 `到期租约_CQ-02_20261209.csv`，组件测试断言）；选中「全部会所」时没有单一会所代号，用 `ALL` 表示不限定会所，形如 `到期租约_ALL_20261210.csv`；日期部分恒为导出当日 `YYYYMMDD`。

### AC3 的离线确定性判据（不需要浏览器）

上面第 1–4 步里有一步是浏览器导出；为了在没有浏览器的机器上也能确定性复现同一口径，另有一条纯 Node 判据：

```bash
npm ci && npm run check:csv     # 等价于 node scripts/csv-offline-check.mjs
```

- 它用工程自带 devDependency `typescript` 把 `src/utils` 下的 `date.ts / lease-days.ts / filters.ts / csv-core.ts / export-csv.ts`
  转译到 `scripts/.cache-csv-offline/`（已 gitignore）后直接 import —— **与页面共用同一份实现**，脚本里没有复制业务逻辑；
- 用与页面相同的 `filterLeases` + `toCsvRows` + `buildCsv` 生成 CSV，并把仓库里的 `samples/leases-expiring-sample.csv` 一起按字节核对；
- 18 条断言逐条打印 `PASS/FAIL | 期望 | 实测`，全部通过时打印 `[check:csv] ALL PASS 18 / 18` 并以退出码 0 结束；
  任一断言失败退出码 1，缺少 typescript 或源码缺失退出码 2，不会静默跳过。
- 覆盖：BOM 前 3 字节 `EF BB BF`、CRLF 数 = 数据行数、按 CRLF 切分段数 = 数据行数 + 1、末行无结束符、9 列中文表头、
  数据行数 = 筛选结果数、31 天的行被 30 天窗口筛掉、文件名含会所代号与导出日期、RFC 4180 转义、公式注入防护，
  以及样例 CSV 的 BOM / CRLF 28 / 切分 29 / 末行无结束符 / 28 行 / 表头与 `CSV_HEADERS` 完全一致。
- 关于 BOM 与表头比对：样例 CSV 以 `EF BB BF` 开头，首格原始值是 `"\uFEFF企业名"`，直接和 `"企业名"` 比会不等。
  所以脚本在比对表头前先 `replace(UTF8_BOM, "")`，并把这一步做成两条**可见的自证**断言：
  第 15 条「样例 CSV 未去 BOM 时首格与 CSV_HEADERS 不等（证明比对前必须去 BOM）」实测打印「带 BOM 首格首字符为 U+FEFF，末尾为 U+95F4（“间”），与 CSV_HEADERS 首格不相等」且断言成立；
  第 16 条「样例 CSV 表头（去除 U+FEFF BOM 后）与 CSV_HEADERS 逐字一致」同时打印去 BOM 后首格与 `CSV_HEADERS` 两个值。
  因此 `ALL PASS 18 / 18` 不依赖任何隐含假设。
- `npm run test` 里的 `src/utils/csv.test.ts` 与 `src/pages/sales/leases/expiring/index.test.tsx` 也跑在纯 Node（jsdom）下，
  已包含 BOM / CRLF / 行数等于筛选结果数的字节级断言，所以 `npm ci && npm run test` 同样能在无浏览器环境覆盖 AC3 的判据。

## 5. 截图（evidence/）

| 文件 | 画面 |
| --- | --- |
| ac1.png | 三档剩余天数同行的一片（1600×698，由 `npm run evidence` 生成）：第 10 行 7 天红 `#d54941`、第 11 行 8 天橙 `#ed7b2f`、第 19 行 16 天默认色 `#1f2733`，虚线框 + 浅蓝底标出这三行 |
| ac2.png | 冷却行按钮置灰并显示「可于 … 再次提醒」，悬浮显示 Tooltip；「演示限流企业」行点击后 429 同提示 |
| ac3.png | 点击「导出 CSV」后的页面与导出提示（28 行已导出） |
| ac4.png | 会所 CQ-03 + 7 天窗口的筛选结果为空：主文案「7 天内没有到期租约」（与当前窗口一致），导出按钮禁用 |

## 6. 文件约定

- 金额与数量：工位数为整数；本页无金额字段，全部由数据层按整数传递。
- 时间：到期日 `YYYY-MM-DD`，最近提醒时间展示为 `YYYY-MM-DD HH:mm`。
- mock 共 28 条租约（`src/mocks/leases-expiring.ts`，工单要求至少 25 条），到期日按运行时刻相对生成，任何时候运行都覆盖红 / 橙 / 默认三档与冷却行；
  按实测分布：7 天窗口 10 条、15 天窗口 18 条、30 天窗口 28 条（超出 30 天的 2 条用于验证筛选），
  颜色档位为红 10 条（≤7 天）、橙 8 条（8–15 天）、默认 10 条（16–30 天），另 2 条超出 30 天（默认色，仅用于验证筛选不展示）。
