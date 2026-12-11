# 实践 06｜Pi Agent 已有功能分析与小组需求设计：本地 HTML 交互审阅与批注核销工作台（`/review`）

- **小组编号与组织**：第 26 组 · [`WeLikeVibeCoding`](https://github.com/WeLikeVibeCoding)
- **小组仓库**：[`WeLikeVibeCoding/pi-hunnu-2026`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026)
- **课程版 Pi 基线提交号（`git rev-parse HEAD`）**：`c3cc91632d0a1950fb122605b190233f2aa0006e`
- **课程版 Pi 版本号**：`1.5.2`（`node ./packages/coding-agent/dist/cli.js --version`）
- **需求汇总负责人**：组长 刘力阁（[`um-rs`](https://github.com/um-rs)）
- **小组成员**：刘力阁（`um-rs`）、罗伟城（`xiangsi-max`）、傅国瑞（`fugory`）、李首冲（`seteor-re`）、钟啸（`CirnoNine9`）

---

## 一、任务一：运行原版课程版 Pi，记录现状与等价能力核查

### 1.1 基线环境与启动验证

在小组仓库默认分支 `main` 上核对课程版基线提交号，并按实践 03 本地编译方法启动交互式客户端：

```bash
git rev-parse HEAD
# c3cc91632d0a1950fb122605b190233f2aa0006e

node ./packages/coding-agent/dist/cli.js --version
# 1.5.2

node ./packages/coding-agent/dist/cli.js
```

### 1.2 核心使用场景与原版实测现状分析表

在使用命令行 Coding Agent（Pi）进行中长篇技术方案讨论、多文件代码重构或文档撰写时，开发者在“阅读 AI 产出 → 精准提修改意见 → 核对 AI 修订版”这一高频闭环中面临明显瓶颈。围绕该场景，我们在基线版本 `c3cc91632d0a1950fb122605b190233f2aa0006e`（Pi `1.5.2`）中逐项实测如下：

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 哪些需求还无法完成，遇到了什么问题 |
| :--- | :--- | :--- |
| **1. 分层级精读 AI 输出的长方案、表格、Mermaid 流程图或多文件代码改动** | 直接在终端滚动查看输出，或运行 `/export` 导出静态 HTML 后再手动打开文件浏览。 | 终端内难以渲染 Mermaid 架构图、复杂表格和目录大纲，也无法标记“已阅”进度；`/export` 导出的是整段只读历史归档（数百 KB），无法针对当前产物或当前 `git diff` 交互审阅。 |
| **2. 对输出中的多处细节分别提出分级修改意见（必改 / 建议 / 保留约束），并直接发回 Pi** | 在终端输入框中手动打字口述位置，例如“把上面第二段第三句改一下，但保留第四条不要动”。 | 纯文本终端无法鼠标划词或逐行打点批注，多处修改极易描述不清；使用外部编辑器或飞书等传统 GUI 批注又与当前 Pi 会话断链，仍需手工整理复制回终端。 |
| **3. 边看边针对某一小段追问原因，且不打乱主会话上下文** | 只能在主会话中直接追问模型，待回答后再继续主线修改。 | 科普或确认性追问会直接写入主对话历史，既增加上下文噪声又消耗后续每轮 Token。 |
| **4. 收到 AI 修订后的 V2 版本，逐条核对上轮批注是否全部落实、有无漏改** | 在终端里肉眼向上翻找 V1 与 V2 的文字差异，逐段比对。 | 原版无 V1→V2 版本修订对比能力，也无“批注逐条核销清单”，AI 回复“已全部改完”时极难发现偷偷漏改或误改了原本满意的部分。 |

### 1.3 既有命令、配置与官方示例核对结论

经核对 `packages/coding-agent/src/core/slash-commands.ts`、`session-export.ts` 与 `packages/coding-agent/examples/extensions/`：

| 既有能力 / 源码位置 | 实测与源码核查结论 | 与本组需求的实测差距 |
| :--- | :--- | :--- |
| `/export`（`session-export.ts`） | 将完整会话导出为静态只读 `.html` 或原始 `.jsonl` | 静态离线文件，不能划词/逐行批注，不能把反馈回传给 Pi，也不能做 V1→V2 核销 |
| `/session`（`interactive-mode.ts`） | 展示消息数、工具调用数与 Token 累计值 | 不提供内容阅读、Diff 审阅或修订追踪功能 |
| 官方 `examples/extensions/handoff.ts` | 提供 `/handoff <goal>` 跨会话上下文迁移示例 | 为官方已有示例，仅解决新会话摘要迁移，不解决本轮可视化精读与批注修订闭环 |
| 传统独立 GUI（VS Code / 网页文档） | 具备富排版和 Diff 查看能力 | 与终端中正在运行的 Pi 会话断链，无法一键编译批注发回 Pi，也无法在 Pi `agent_end` 后自动推送 V2 |

---

## 二、任务二：小组需求分析与功能设计

### 2.1 设计理念：CLI 主控 + 按需弹出的轻量 HTML 审阅面

遵循“80% 高频执行留在终端 CLI，20% 长内容精读与多点批注交给轻量临时 HTML”的设计思路（借鉴社区开源项目 `Plannotator` 的精华并聚焦做深）：
- **零重依赖、用完即走**：通过 Pi 官方 `ExtensionAPI` 在 `.pi/extensions/review/` 实现，**零修改 `packages/` 核心源码**；使用 Node 原生 `http` 模块在 `127.0.0.1` 随机端口起本地服务并配一次性随机 Token 鉴权，直接用系统浏览器打开单页暖纸编辑风审阅台。
- **全场景通用**：同时支持审阅 **AI 最新回复（Markdown / 表格 / Mermaid）**、**本地工作区 `git diff`** 以及 **任意工作区文本文件**，且各模式独立缓存版本与批注状态，切换不丢失。

### 2.2 功能触发方式与用户可见结果

| 命令形式 | 触发动作 | 用户在终端与浏览器中看到的结果 |
| :--- | :--- | :--- |
| `/review` 或 `/review last` | 启动本地安全 HTTP/SSE 服务并自动在浏览器打开当前 AI 最新回复 | 暖纸编辑风三栏审阅台：左栏自动提取目录大纲与已阅进度条；中栏富渲染正文（含语法高亮代码块、一键复制与 Mermaid 流程图）；右栏管理批注与核销清单。 |
| `/review diff` | 采集当前工作区未提交/暂存 `git diff` 并在浏览器打开 | 左栏按改动行数降序展示文件树，中栏逐行红绿 Diff 审阅并支持点击行首 `+` 或划词批注。 |
| `/review file <相对路径>` | 校验工作区路径安全边界后打开指定文本文件 | 安全拒绝 `../` 越界路径、二进制文件及超大文件（>256 KB）；普通 `.md` 文件富渲染，代码文件带行号审阅。 |
| 划词两段式批注 & 行内追问 | 在浏览器正文划选文字或点击行首 `+` | 先弹出极简炭黑迷你工具条（`必改` / `建议` / `保留` / `问 AI`）：选批注可填写意见并实时预览编译后的结构化指令；选“问 AI”调用 Pi 当前模型行内解答（不污染主会话）并支持一键转为批注。 |
| 提交批注 → SSE 自动推 V2 核销 | 点击主按钮将结构化指令发回终端 Pi | 终端 Pi 自动触发下一轮修订；`agent_end` 完成后服务端通过 SSE 自动推入 V2，浏览器自动切至 **富排版修订对比（红删除线 + 绿左线，另可切源码 Diff）** 与右侧 **核销清单（已落实 / 未到位打回）**。 |
| 导出记录 / `/review status` / `/review close` | 导出脱敏审阅快照 / 查看状态 / 关闭本地服务 | 一键将本轮批注与核销结果脱敏保存至 `.pi/reviews/*.md`（自动屏蔽 `sk-*`、Token 与本机用户名路径），支持复制为 PR 审阅摘要。 |

---

## 三、技术架构与五人协作分工规划（衔接实践 07 & 08）

### 3.1 技术架构路线（`.pi/extensions/review/`）

```mermaid
flowchart LR
    U["终端 Pi (/review)"] --> IDX["index.ts<br/>命令注册 / agent_end 钩子"]
    IDX --> COL["collector.ts<br/>回复/文件/Diff 采集 + LCS Diff"]
    IDX --> SRV["server.ts<br/>127.0.0.1 Token HTTP + SSE"]
    SRV --> UI["ui.ts<br/>暖纸编辑风单页 HTML 审阅台"]
    UI -->|划词批注 / 行内追问 / 核销| SRV
    SRV --> CMP["compiler.ts<br/>分级指令编译 + 脱敏导出"]
    CMP -->|sendUserMessage| IDX
```

### 3.2 第 26 组五人任务拆解与协作分工（对应小组仓库 Issues `#2`–`#6`）

| 任务 Issue | 负责人（GitHub 账号） | 核心交付物与职责（文件零冲突） |
| :--- | :--- | :--- |
| [`#2`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/2) | 刘力阁（`um-rs`，组长） | 实现 `.pi/extensions/review/` 核心底座（`types.ts`、`collector.ts`、`compiler.ts`、`server.ts`、`ui.ts`、`index.ts` 与核心冒烟单测）并提交核心 PR；统筹实践 06 立项、合并定版与实践 08 汇总。 |
| [`#3`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/3) | 罗伟城（`xiangsi-max`） | **优先实机评审核心 PR**（留下实测输入、输出与评审意见）；在核心合入后为 `ui.ts` 补充右侧批注按严重度筛选（`全部 / 必改 / 建议 / 保留`）、已有批注行内编辑与 `Esc` 快捷键增强 PR。 |
| [`#4`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/4) | 傅国瑞（`fugory`） | 围绕安全边界与异常路径在 `review.test.ts` 补齐 6 项独立 Vitest 边界单元测试 PR（`../` 越界拦截、二进制/超大文件拒读、无 Token 401 拒绝、导出密钥与主目录脱敏、非 Git 目录兜底、切换模式状态缓存保持），并参与交叉评审。 |
| [`#5`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/5) | 李首冲（`seteor-re`） | 扩展导出与协作分享能力（在 `compiler.ts` / `ui.ts` 增加“复制 PR 审阅摘要”按钮与格式化函数），并编写跨平台运行与演示指南 `docs/07-review-usage-guide.md` 及本机实跑复核 PR。 |
| [`#6`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/6) | 钟啸（`CirnoNine9`） | 作为**非主要实现者**，在全新检出目录检出最终固定交付提交号，严格按运行说明独立复跑正常、边界、回归三类验收用例，提交脱敏实测截图与实践 08 独立验收报告 `docs/08-acceptance-report.md` PR。 |

---

## 四、三条可操作的验收条件（正常、边界、回归）

实践 08 集成验收时，非主要实现者须在全新检出目录基于固定交付提交号逐项执行以下三类用例并留存证据：

### 1. 正常使用用例（原版 vs 小组版同输入对比）
- **操作与输入**：
  1. 在 Pi 会话中让模型生成一段含标题、表格、代码块与 Mermaid 流程图的方案（或修改一个测试文件）；
  2. 执行 `/review` 打开本地 HTML 审阅台，分别划选文本添加 1 条 `必改` 与 1 条 `保留` 批注，展开预览编译后的结构化指令，再点击提交按钮发回 Pi；
  3. 等待 Pi 完成修订后观察浏览器自动切换的 V1→V2 富排版修订对比与右侧「核销」清单，点击 `已落实` 并导出 `.md` 审阅记录。
- **预期结果**：
  - 对比原版只能纯文本滚动且需手工口述修改位置，小组版在暖纸编辑风网页中完整渲染目录、表格、高亮代码与 Mermaid 图；
  - 提交批注后 Pi 自动开始修订，修订结束通过 SSE 自动推入 V2 并高亮红删除线/绿左线变更；右侧核销清单保留上轮批注与严重度标签，支持逐条核销并导出脱敏 `.md` 记录。

### 2. 边界情况用例（越界路径、未鉴权访问、空改动与敏感信息脱敏）
- **操作与输入**：
  1. **越界路径拦截**：在 Pi 中执行 `/review file ../outside.txt`；
  2. **无 Token 鉴权拦截**：不携带 `?token=...` 直接访问 `http://127.0.0.1:<port>/api/state`；
  3. **空工作区 Diff 与模式切换**：在干净工作区切至 `Git Diff`，再切去 `工作区文件` 后切回 `AI 最新回复`；
  4. **敏感信息脱敏导出**：在包含模拟密钥 `sk-test1234567890abcdef` 与本机主目录路径的批注后点击导出 `.md`。
- **预期结果**：
  - 越界路径被安全拦截并提示错误，不崩溃、不读取工作区外文件；
  - 无 Token 请求返回 `401 Unauthorized`；
  - 干净工作区 `Git Diff` 显示清晰空态提示，切回 `AI 最新回复` 时原有 V2 版本与核销清单完好保留；
  - 导出的 `.pi/reviews/*.md` 中模拟密钥被脱敏为 `sk-***REDACTED***`，主目录路径被脱敏为 `~`。

### 3. 回归验证用例（课程版已有内建功能零破坏）
- **操作与输入**：
  1. 执行 `node ./packages/coding-agent/dist/cli.js --version` 与 `-p "请只回复OK"`；
  2. 在交互会话中执行 `/session`、`/export /tmp/reg-check.jsonl`、`/export /tmp/reg-check.html`；
  3. 使用 `--no-extensions` 参数启动 Pi（`node ./packages/coding-agent/dist/cli.js --no-extensions`）。
- **预期结果**：
  - `--version` 正常输出 `1.5.2`，`-p` 正常返回；
  - `/session` 与 `/export` 行为与原版完全一致；
  - 加 `--no-extensions` 启动时 `/review` 不加载，系统完全退回纯净课程基线行为。
