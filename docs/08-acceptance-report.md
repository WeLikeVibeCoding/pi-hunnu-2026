# 实践 08｜Pi /review 独立验收

第 26 组 · 钟啸（[CirnoNine9](https://github.com/CirnoNine9)） · 非主要代码实现者 · 2026-12-14

[需求 #1](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/1) · [验收任务 #6](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/6) · [需求与验收条件](06-feature-proposal.md) · [运行指南](07-review-usage-guide.md)

**结论：审阅、修订、核销和导出流程通过，CLI 回归通过；实践 06 的完整验收条件仍有两项未满足。** Linux 示例路径导出后还带有用户名；本次浏览器只显示 Mermaid 源码。两项分别见 B5 和 A2。

## 版本与环境

| 对照对象 | 完整提交号 | 新目录 | 检出后 / 构建后工作区变更数 |
| --- | --- | --- | ---: |
| 课程原版 | `c3cc91632d0a1950fb122605b190233f2aa0006e` | `pi-hunnu-2026-baseline` | 0 / 0 |
| 小组交付版 | `5ec6dde08b34f5670e9118b8691554fa6628d0a3` | `pi-hunnu-2026-acceptance` | 0 / 0 |

小组任务 #2–#5 已分别通过 PR #8、#9、#11、#10 合入。测试环境为 Linux、Node.js 24.24.0、npm 11.21.3、Chromium 158.0.8127.0。先独立克隆交付版，再从该仓库另建一份不共用工作树或硬链接的原版副本。

```sh
git clone https://github.com/WeLikeVibeCoding/pi-hunnu-2026.git pi-hunnu-2026-acceptance
git -C pi-hunnu-2026-acceptance checkout --detach 5ec6dde08b34f5670e9118b8691554fa6628d0a3
git clone --local --no-hardlinks pi-hunnu-2026-acceptance pi-hunnu-2026-baseline
git -C pi-hunnu-2026-baseline checkout --detach c3cc91632d0a1950fb122605b190233f2aa0006e
```

两目录各自执行 `git rev-parse HEAD` 和 `git status --porcelain`，再执行 `npm install --ignore-scripts`、`npm run build`，均成功。构建后再次检查工作区，无变更。两提交间 `packages/` 无差异。交付版执行 `./node_modules/.bin/vitest run .pi/extensions/review/review.test.ts`，Vitest 4.1.12 报告 **1 个文件、9 项测试全部通过**。[版本、洁净度与单测输出摘录](images/08-build.png)

**测试方法。** 用脚本操作两个版本的真实 Pi CLI 和 Chromium。模型端在本机回环地址提供固定回复：收到下面的题目返回 V1；收到含“Pi 审阅反馈”“SSE”“保留”的修订请求返回 V2。两版使用独立会话，交互参数均为 `--offline --approve --no-tools --provider local --model acceptance-relay`。这样能逐字比对发出的批注，复查前后端交互；本次没有测试在线模型的自由生成能力。下图中的审阅台为浏览器直接截图，命令和导出内容为脱敏后的运行记录摘录。

## A · 相同输入，比较两版

> 写一个消息通知短方案，标题为通知方案，使用轮询，给出表格、简短的 JS 代码和 Mermaid 流程图。

| 步骤 | 课程原版 | 小组交付版 | 结论 |
| --- | --- | --- | --- |
| A1 输入上面的问题，再输入 `/review` | `/review` 被当作普通消息发送，收到“普通输入已收到。”，未打开审阅台。[输出摘录](images/08-original.png) | 命令没有转发给模型端，生成本地审阅地址。用 Chromium 打开后看到 V1。 | 通过 |
| A2 查看 V1 | 终端显示标题、文字、表格和代码。 | 目录、表格、JS 代码块正常；等待 24 秒后流程图区域仍显示 `graph LR` 源码，没有 SVG。 | 部分通过 |
| A3 划选正文和标题，预览后发送 | 无网页划选、批注入口。 | 第 3 行“每隔五秒轮询一次，有新消息就更新列表。”标为必改：“改为 SSE 推送，明确如何验收。”；第 1 行“通知方案”标为保留：“保留标题。”。预览中两条分组列出，发送一次，模型端收到的消息包含完整预览原文。 | 通过 |
| A4 查看修订对比，逐条点“已落实” | 无对应入口。 | 未手动刷新，SSE 推送后自动切到 V2 修订对比。原轮询句显示红色删除线，新增句为“使用 SSE 推送消息，浏览器收到事件后更新列表。”；表格改为“发布一条通知，页面不刷新也能看到”，代码改用 `EventSource`。标题保留，核销 2/2。 | 通过 |
| A5 点击“导出 .md” | 无审阅记录导出入口。 | 在 `.pi/reviews/2026-12-14T13-23-23-last.md` 读到当前 V2、两条“已落实”和本轮测试批注。详见 B4、B5。 | 通过 |

**V1：两处划选与结构化指令预览。**

![V1 正文、必改与保留批注、结构化指令预览](images/08-v1.png)

**V2：轮询改为推送，两条批注已核销。**

![V2 富排版对比与核销结果](images/08-v2.png)

A2 复测建议：页面从外部 CDN 加载 Mermaid 11（[ui.ts](../.pi/extensions/review/ui.ts#L1713)）。可在能正常加载该模块的网络下再打开相同样本，确认有无流程图。

## B · 边界与状态保持

| 用例 | 实际输入 / 操作 | 实际结果 | 结论 |
| --- | --- | --- | --- |
| B1 越界文件 | `/review file ../outside.txt` | 提示“路径越界：不允许访问工作区外部路径（../outside.txt）。”。同一进程随后能打开 `/review`。 | 通过 |
| B2 匿名访问 | 对本机审阅端口执行 `curl -sS -w ' (%{http_code})' http://127.0.0.1:<端口>/api/state`，不附令牌 | HTTP 401，`Unauthorized: missing or invalid review token.` | 通过 |
| B3 切换模式 | AI 最新回复 → Git Diff → 工作区文件（选 `.pi/prompts/deslop.md`）→ AI 最新回复 → 核销 | 先提示“当前工作区无未提交改动”，再看到选定文件。切回后仍是 V2，两个“已落实”均保留。[空态](images/08-clean.png) · [切回后的清单](images/08-return.png) | 通过 |
| B4 模拟密钥 | 在 V2 新增一条保留批注，含任务指定的 `sk-test…` 虚构样本，再导出 | 文件中只见 `sk-***REDACTED***`，检索不到原样本。 | 通过 |
| B5 主目录 | 同条批注放入两条虚构路径 `/Users/demo/notes` 和 `/home/demo/notes` | 前者变为 `~/notes`，后者仍为 `/home/demo/notes`。 | 部分通过 |

[边界检查运行摘录](images/08-regress.png) · [导出文件摘录](images/08-export.png)

B5 建议：在 [redactSensitiveText](../.pi/extensions/review/compiler.ts#L25) 补上 Linux 主目录处理，并为同一条批注中的多种路径加回归测试。分享 Linux 审阅记录前，需先检查是否还带有用户名。

## C · CLI 回归

两版均使用 `node ./packages/coding-agent/dist/cli.js`。先在各自会话完成 A 的对照，再检查会话信息和导出格式。

| 输入 | 课程原版 | 小组交付版 | 结论 |
| --- | --- | --- | --- |
| `--version` | `1.5.2` | `1.5.2` | 通过 |
| `-p "请只回复OK"` | `OK`，退出码 0 | `OK`，退出码 0 | 通过 |
| `/session` | Session Info；共 5 条，用户 2 条、助手 2 条、工具调用 0 次 | 同左 | 通过 |
| `/export /tmp/reg-check.jsonl` | 18,176 字节，首行 JSON 的 `type` 为 `session` | 19,250 字节，首行 `type` 同为 `session` | 通过 |
| `/export /tmp/reg-check.html` | 330,024 字节，首行 `<!DOCTYPE html>` | 331,472 字节，首行 `<!DOCTYPE html>` | 通过 |
| 回退对照：原版正常启动，小组版加 `--no-extensions`，再输入 `/review` | 作为普通消息发送一次 | 同样发送一次，收到“普通输入已收到。”，无审阅台 | 通过 |

[课程原版会话和导出摘录](images/08-baseline.png) · [小组版会话和导出摘录](images/08-regress.png)

两次会话内容不同，导出比较的是文件是否生成及首行格式。核验后已删除临时会话导出文件。此次验收只提交报告与截图，未修改 `packages/` 或 `.pi/extensions/`。
