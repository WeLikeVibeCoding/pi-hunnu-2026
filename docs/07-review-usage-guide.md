# Pi 审阅台运行与演示指南

适用于第 26 组实践课 08 的独立复验和课堂演示。下文的终端命令均从仓库根目录运行，`/review` 命令在 Pi 交互界面中输入。

## 一、环境要求

- macOS、Linux 或 Windows。安装 Node.js 22.19.0 或更新版本（仓库 `engines.node`）、随 Node.js 提供的 npm、Git，以及支持 JavaScript 的浏览器。Windows 使用 PowerShell。
- 初次克隆、安装依赖和标准构建需要联网。构建完成后，Pi 可用 `--offline` 跳过启动时的网络操作。本地文件和 Git Diff 审阅、已有会话回复的查看、添加批注、预览指令、查看已有版本差异、核销、导出 `.md` 与 PR 摘要均可离线操作。
- 生成 AI 回复、行内追问以及将批注发回 Pi 并生成修订版，需要 Pi 中已经选定的可用模型。内置在线提供商可以按 Pi 的说明配置鉴权并用 `/model` 选择模型。使用自定义兼容端点（包括自建或本地模型服务）时，在 Pi 的用户配置目录创建 `models.json`，填写 provider、API 类型、地址与模型 ID，具体字段见[模型配置说明](../packages/coding-agent/docs/models.md)。在线模型还需要访问其服务。课堂演示和提交截图均应遮住凭证及审阅台令牌。

## 二、从固定提交安装、构建并运行单测

使用交付方提供的完整 commit SHA 替换说明中的 `git checkout <固定交付SHA>` 占位符。下面的命令会提示输入 SHA。含本指南的提交可通过 `git log -1 --format=%H -- docs/07-review-usage-guide.md` 查询。

**macOS / Linux**

```sh
git clone https://github.com/WeLikeVibeCoding/pi-hunnu-2026.git pi-hunnu-2026-review
cd pi-hunnu-2026-review
printf '固定交付 SHA：'
read -r release_sha
git checkout --detach "$release_sha"
node --version
npm --version
git --version
npm install --ignore-scripts
npm run build
node ./packages/coding-agent/dist/cli.js --version
./node_modules/.bin/vitest run .pi/extensions/review/review.test.ts
```

**Windows PowerShell**

```powershell
git clone https://github.com/WeLikeVibeCoding/pi-hunnu-2026.git pi-hunnu-2026-review
Set-Location pi-hunnu-2026-review
$releaseSha = Read-Host '固定交付 SHA'
git checkout --detach $releaseSha
node --version
npm.cmd --version
git --version
npm.cmd install --ignore-scripts
npm.cmd run build
node ./packages/coding-agent/dist/cli.js --version
& .\node_modules\.bin\vitest.cmd run .pi/extensions/review/review.test.ts
```

预期输出包含 Pi 的版本号和 Vitest 的 `3 passed`。严格类型检查可以在三种平台上直接通过 Node.js 运行：

```sh
node ./node_modules/typescript/bin/tsc --ignoreConfig --noEmit --strict --types node --allowImportingTsExtensions --target ES2022 --module NodeNext --moduleResolution NodeNext --skipLibCheck .pi/extensions/review/types.ts .pi/extensions/review/collector.ts .pi/extensions/review/compiler.ts .pi/extensions/review/ui.ts .pi/extensions/review/server.ts
```

## 三、启动 Pi，确认扩展加载

从仓库根目录任选一种启动方式。只做本地复验时，可在相应命令末尾加 `--offline --no-session`。

| 启动方式 | 命令 |
| --- | --- |
| macOS / Linux 源码启动 | `./pi-test.sh` |
| Windows PowerShell 源码启动 | `.\pi-test.bat` |
| 三种平台均可，使用构建产物 | `node ./packages/coding-agent/dist/cli.js` |

首次启动时，如果 Pi 询问是否信任项目目录，核对目录与检出的 SHA 后确认信任，以加载项目扩展。进入 Pi 后输入 `/review help`。看到「Pi HTML 交互审阅台」及下表的子命令即表示已加载。若 Pi 未识别该命令，检查当前目录和检出的 SHA，确认 `.pi/extensions/review/index.ts` 存在。打开审阅对象时，Pi 会启动只绑定 `127.0.0.1` 的服务。浏览器未自动打开时，在 Pi 输入 `/review status` 并在本机浏览器打开显示的完整地址。

## 四、课堂演示与验收

| Pi 命令 | 行为 |
| --- | --- |
| `/review` | 有 AI 回复时打开最新回复，否则打开当前 Git Diff。 |
| `/review last` | 打开本会话的 AI 最新回复。 |
| `/review diff` | 查看工作区未提交的 Git 变更，包括已暂存和未暂存的 diff。 |
| `/review file <路径>` | 查看仓库内的文本文件，例如 `/review file docs/06-feature-proposal.md`。 |
| `/review status` | 查看当前地址、模式、版本及批注数。 |
| `/review close` | 停止本地审阅服务。需要保留结果时先导出。 |
| `/review help` | 查看帮助。 |

### 先做离线复验

1. 输入 `/review file docs/06-feature-proposal.md`。在浏览器划选一段文字，选择「必改」，输入 `请补充一条可验证的验收结果` 并保存。预期右栏出现一条批注并标明选择的位置。
2. 点击「预览结构化指令」，确认出现审阅对象、批注原文和修改要求。此时可以导出 `.md` 和查询 PR 摘要。点击「导出 .md」后，在仓库的 `.pi/reviews/` 中打开页面提示的文件，确认含当前批注。
3. 为验证 `/review diff`，可先用另一个终端在仓库内建立名为 `review-demo.txt` 的临时文件并写一行 `初版：使用轮询`，再在 Pi 中切换到 Diff 模式。预期可见新增行。演示后删除自己创建的临时文件。

### 回传 Pi 并核销 V1 → V2

1. 在已选定模型的 Pi 会话中先发一条练习指令，例如「写一份三行的演示方案，包含标题、一项使用轮询的实现和一句验收标准」。回复到达后输入 `/review last`，确认浏览器显示 V1。
2. 划选「使用轮询」，添加「必改」批注 `改为 SSE 推送并说明验收方法`。可再对标题添加「保留」批注。预览指令后点击「发送给 Pi」按钮。Pi 应收到结构化反馈并生成修订稿。内容发生变化后，V2 会推送到审阅台。
3. 打开「修订对比」，切到右栏「核销」。将已完成的项点为「已落实」，需要补做的点为「未到位」并填写说明。此时导出 `.md` 和 PR 摘要，可以看到核销状态。未到位的批注会进入下一轮结构化指令。

### 获取可粘贴的 PR 摘要

使用 `/review status` 显示的本机端口和 `token`。以下命令会提示输入信息，使用 `X-Review-Token` 请求头鉴权，并只输出 Markdown 正文。

**macOS / Linux**

```sh
printf '本机审阅端口：'
read -r review_port
printf '审阅台令牌：'
read -rs review_token
printf '\n'
curl -fsS -H "X-Review-Token: $review_token" "http://127.0.0.1:$review_port/api/pr-summary" \
  | node -e 'process.stdin.setEncoding("utf8"); let json = ""; process.stdin.on("data", chunk => json += chunk); process.stdin.on("end", () => console.log(JSON.parse(json).summary));'
unset review_token
```

**Windows PowerShell**

```powershell
$reviewPort = Read-Host '本机审阅端口'
$reviewToken = (Get-Credential -UserName 'review' -Message '将审阅台 token 填入密码栏').GetNetworkCredential().Password
$result = Invoke-RestMethod -Uri "http://127.0.0.1:$reviewPort/api/pr-summary" -Headers @{ 'X-Review-Token' = $reviewToken }
$result.summary
Remove-Variable reviewToken
```

预期 HTTP 200，响应为 `{ "summary": "…" }`。正文包含审阅对象、版本数、已核销 / 待核对 / 待返工计数和当前批注，可复制到 GitHub PR 评论框预览。GitHub 登录及发布评论需要联网。

| 复验情景 | 预期结果 |
| --- | --- |
| V1 刚打开，尚未添加批注 | 摘要显示 1 个版本、核销各项为 0，当前批注为「暂无批注」。 |
| 在临时文件上添加批注，然后切换到 `/review diff` 并返回原文件 | 各审阅对象的状态彼此独立，返回原文件后可看到原批注。 |
| 令牌省略或填错 | `GET /api/pr-summary` 返回 HTTP 401。 |
| 仅使用虚构占位字符串验证脱敏 | 摘要正文遮盖符合现有规则的占位令牌与用户目录，当前批注和核销明细仍可阅读。 |
| 对同一状态连续读取两次摘要 | 正文相同，版本和批注不变，`.pi/reviews/` 不新增文件。 |

## 五、本机实跑复核记录

- 日期为 2026-12-13。系统为 macOS 26.6.2（arm64），Node.js `v25.9.0`，npm `11.12.1`，Git `2.50.1`。
- `npm install --ignore-scripts` 和 `npm run build` 均成功。`node ./packages/coding-agent/dist/cli.js --version` 与 `./pi-test.sh --offline --version` 均输出 `1.5.2`。
- Vitest `v4.1.12` 输出 `Test Files  1 passed (1)` 和 `Tests  3 passed (3)`。审阅扩展的 `tsc --strict --noEmit` 退出码为 `0`。
- 构建版 Pi 离线交互运行验证了 `/review help`、`file`、`status`、`close`，文件审阅台页面和 PR 摘要均成功响应。用本地测试数据模拟模型回调，复验了批注回传、V1 → V2、三种核销状态、`.md` 导出、摘要脱敏、带令牌读取和缺少或使用错误令牌时的 HTTP 401。连续读取摘要不会改变审阅状态或创建导出文件。
- `npm run check` 和 `./test.sh` 另有仓库级失败。核心测试引用了当前模型目录中缺失的模型 ID，例如 `gpt-5-mini`。全量测试中还有用例需要本机未安装的 `fd` 或 `cargo`。上述审阅专项验证均通过。
- Windows 和 Linux 命令供独立复验。本次实跑使用 macOS 和本地测试数据，在线模型的行内追问与修订留给课堂演示环境。
