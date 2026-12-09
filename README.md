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
  utils/csv.ts                          # CSV 导出工具：BOM、RFC4180 转义、文件名、下载
  utils/date.ts, utils/lease-days.ts, utils/filters.ts
  evidence/                             # 取证页（只用于截图与样例导出，不参与业务页面）
scripts/run-evidence.mjs                # 起静态服务 + Playwright 截图 + 落盘样例 CSV + Excel 解析校验
scripts/run-logs.cjs                    # 依次执行命令行并原样写入 docs/*.log（不改写输出）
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
npm run test         # 组件测试，34 个用例
npm run build        # tsc --noEmit + vite build，产物 dist/
npm run build:evidence   # 取证页构建，产物 dist-evidence/，入口 /evidence.html
npm run evidence     # 依赖 dist-evidence/，Playwright 截图 + 生成样例 CSV 与 ac-states.log
```

一条命令跑完：`npm run check`（test → tsc → build → evidence）。

预期输出（本机实测，原始输出见 docs/*.log）：

- `npm ci` → `added 217 packages`，`INSTALL_EXIT=0`；
- `npm run test` → `Test Files 4 passed (4)` / `Tests 34 passed (34)`，`TEST_EXIT=0`；
- `npx tsc --noEmit` → 无输出，`TSC_EXIT=0`；
- `npm run build` → `✓ built in ...`，dist/ 下 index.html + assets，`BUILD_EXIT=0`；
- `npm run evidence` → `[evidence] ALL PASS`，`EVIDENCE_EXIT=0`，生成 evidence/ac1–ac4.png、samples/leases-expiring-sample.csv、docs/checks/ac-states.log。

## 3. mock 与对接点

- 列表：`GET /api/sales/leases/expiring` → `{ items: LeaseRow[], total: number }`。
- 提醒：`POST /api/sales/leases/{lease_id}/remind-member-manager`
  - 成功 200：`{ lastRemindedAt: string, nextRemindDate: string }`；
  - 3 天内已提醒 429：`{ code: "REMIND_COOLDOWN", nextRemindDate: "YYYY-MM-DD" }` → 页面显示「可于 YYYY-MM-DD 再次提醒」并禁用按钮。
- 替换位置：`src/api/leaseApi.ts` 的 `createLeaseApi()`。默认走 `createMockLeaseApi()`；
  设置环境变量 `VITE_USE_MOCK=0` 即改用其中的 fetch 实现，页面代码无需改动。接口路径集中在 `src/config/routes.ts`。
- 合同详情跳转：`/sales/contracts/{合同编号}`（路由常量 `ROUTES.contractDetail`），合同详情页由其他工单提供，本页只做跳转。
- 无外部账号、无第三方 SDK、无后端依赖即可运行。

## 4. 验收逐条

| AC | 判据 | 组件测试 | 证据 |
| --- | --- | --- | --- |
| AC1 剩余 7/8/16 天分别红/橙/默认色 | className `due-days--red` / `--orange` / `--default`，计算色值 `#d54941` / `#ed7b2f` / `#1f2733` | `index.test.tsx` AC1 两个用例 + `lease-days.test.ts` 档位表 | evidence/ac1.png，docs/checks/ac-states.log |
| AC2 3 天内已提醒：按钮禁用 + 下次可提醒日期 | 按钮带 disabled；提示「可于 YYYY-MM-DD 再次提醒」；429 同提示 | `index.test.tsx` AC2 四个用例 | evidence/ac2.png |
| AC3 导出 CSV 用 Excel 打开不乱码、行数 = 筛选结果数 | 前 3 字节 EF BB BF、中文表头、行数 = 筛选结果数 | `csv.test.ts` + `index.test.tsx` AC3 | samples/leases-expiring-sample.csv、evidence/ac3.png |
| AC4 无数据空状态 | 文案「30 天内没有到期租约」 | `index.test.tsx` AC4 两个用例 | evidence/ac4.png |

### AC3 「用 Excel 打开不乱码」的验证方法

1. 字节层面：文件前 3 个字节必须是 `EF BB BF`（UTF-8 BOM），Excel 见到 BOM 才按 UTF-8 解码中文；
   没有 BOM 的 CSV 会被按本地 ANSI 代码页打开，中文变乱码。可用 `Format-Hex samples/leases-expiring-sample.csv` 查看首行。
2. 表头为中文：企业名、空间单元、工位数、租约到期日、剩余天数、合同编号、原签约顾问、交接的会员经理、最近一次提醒时间。
3. Excel 可读：`scripts/run-evidence.mjs` 用 SheetJS（xlsx）按二进制读取样例文件，断言解析出的表头与中文企业名无乱码、
   数据行数等于页面上的筛选结果数（实测 28 = 28）。Windows 上也可双击该文件，Excel 直接显示中文表头与中文企业名。
4. 行数：`CSV 数据行数 = 当前筛选结果数`，不导出全表；样例为「全部会所 · 30 天窗口」共 28 条。
   文件名形如 `到期租约_ALL_20261210.csv`（`到期租约_{会所代号}_{导出日期}.csv`；全部会所时代号为 ALL）。

## 5. 截图（evidence/）

| 文件 | 画面 |
| --- | --- |
| ac1.png | 完整页面：三档剩余天数同屏（7 天红、8 天橙、16 天默认色），表格列齐全 |
| ac2.png | 冷却行按钮置灰并显示「可于 … 再次提醒」，悬浮显示 Tooltip；「演示限流企业」行点击后 429 同提示 |
| ac3.png | 点击「导出 CSV」后的页面与导出提示（28 行已导出） |
| ac4.png | 会所 CQ-03 + 7 天窗口的筛选结果为空：显示「30 天内没有到期租约」，导出按钮禁用 |

## 6. 文件约定

- 金额与数量：工位数为整数；本页无金额字段，全部由数据层按整数传递。
- 时间：到期日 `YYYY-MM-DD`，最近提醒时间展示为 `YYYY-MM-DD HH:mm`。
- mock 中 28 条租约的到期日按运行时刻相对生成，任何时候运行都覆盖红 / 橙 / 默认三档与冷却行。
