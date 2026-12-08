# 实践 06｜Pi Agent 已有功能分析与小组需求设计：结构化会话交接扩展（`/handoff`）

- **小组编号与组织**：第 26 组 · [`WeLikeVibeCoding`](https://github.com/WeLikeVibeCoding)
- **小组仓库**：[`WeLikeVibeCoding/pi-hunnu-2026`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026)
- **课程版 Pi 基线提交号（`git rev-parse HEAD`）**：`c3cc91632d0a1950fb122605b190233f2aa0006e`
- **课程版 Pi 版本号**：`1.5.2`（`node ./packages/coding-agent/dist/cli.js --version`）
- **需求汇总负责人**：组长 刘力阁（[`um-rs`](https://github.com/um-rs)）
- **小组成员**：刘力阁（`um-rs`）、罗伟城（`xiangsi-max`）、付国瑞（`fugory`）、李首冲（`seteor-re`）、钟潇（`CirnoNine9`）

---

## 一、任务一：运行原版课程版 Pi，记录现状与等价能力核查

### 1.1 基线环境与启动验证

在小组仓库默认分支 `main` 上核对课程版基线提交号，并按实践 03 本地编译方法启动交互式客户端：

```bash
git rev-parse HEAD
# c3cc91632d0a1950fb122605b190233f2aa0006e

node ./packages/coding-agent/dist/cli.js --version
# 1.5.2

node ./packages/coding-agent/dist/cli.js --model vita/gpt-6-astra:low
```

### 1.2 核心使用场景与原版实测现状分析表

在多人协作开发与长周期编码任务中（延续实践 05 中 `handoff.txt` 会话恢复与新建会话对比实验发现的真实痛点），开发者在一个会话内通过 `read`、`edit`、`write`、`bash` 完成一轮排查或阶段开发后，经常面临**“阶段交接与低成本续接”**需求：
1. 需要一键查看并导出**当前分支究竟读改了哪些文件、执行了哪些命令、达成了哪些阶段结论**，生成一份干净脱敏、可直接放入 Git 评审或交接给组员的 Markdown 结构化交接单；
2. 希望在开启 `/new` 新会话（避免旧会话数万 Token 的原始工具输出持续挤占上下文）或由另一位组员接手时，**无需调用远程大模型压缩、无需重读全部文件**，即可把上一阶段的结构化交接摘要注入新会话继续工作。

围绕该场景，我们在基线版本 `c3cc91632d0a1950fb122605b190233f2aa0006e`（Pi `1.5.2`）中进行了逐项实测：

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 哪些需求还无法完成，遇到了什么问题 |
| :--- | :--- | :--- |
| **1. 查看当前会话已触达的文件与执行命令清单**，快速确认阶段改动范围 | 在完成 `read handoff-demo.txt`（含标识 `grp26-handoff-902`）的会话中输入 `/session`。实际仅输出会话文件路径、UUID 及 `Messages: Total: 5, Tools: 1 calls`、`Tokens: Input: 10,926` 等汇总数字（见图 1）。 | **无法列出任何具体文件路径、读写类型或执行过的 Shell 命令**。用户只能人工向上翻阅冗长的历史流或退出终端去查 `git status`（且 `read` 过但未修改的关键参考文件在 `git status` 中完全不可见）。 |
| **2. 将当前会话导出为轻量、可读、可放入仓库评审的 Markdown 交接单** | 在会话中执行 `/export /tmp/p6-baseline-note.md`。终端提示 `Session exported to: /tmp/p6-baseline-note.md`，但检查落盘文件发现其大小为 **349,746 字节**，首行为 `<!DOCTYPE html>`（内嵌 Base64 会话 JSON 的完整网页阅读器）；若改用 `.jsonl` 后缀则导出底层原始事件流。 | **原版不存在结构化 Markdown 交接单生成能力**：`.html` 体积达数百 KB 且无法在 Git Diff 或编辑器中直接审阅关键待办与文件台账；`.jsonl` 暴露本机绝对路径（`cwd`）及全量原始 `toolResult`，既难阅读又存在敏感凭据泄露风险。 |
| **3. 开启干净的 `/new` 新会话并低成本承接上一阶段关键上下文** | 在同一工作目录输入 `/new`（显示 `✓ New session started`），再询问上一会话读取过的文件名与验证标识 `grp26-handoff-902`。模型明确回复：`当前会话没有提供上一个会话的交接上下文，因此无法确认上一个会话读取过的文件名和验证标识`（见图 2）。 | **`-c` / `/fork` 与 `/new` 之间缺少折中桥梁**：用 `-c` 或 `/fork` 会把旧会话上万 Token 的历史 `toolResult` 原封不动带入；用 `/new` 则 100% 丢失前序阶段目标与已读线索；用 `/compact` 必须额外请求一次远程大模型并在原地改写当前会话，离线或跨成员交接时无法使用。 |

### 1.3 既有命令、配置与内置扩展的等价能力核对

在确定立项前，我们结合 `packages/coding-agent/src/core/slash-commands.ts`、`session-export.ts` 及 `.pi/extensions/` 逐一核对了课程版 Pi 的现有能力：

| 既有能力 / 源码位置 | 实测与源码核查结论 | 与本组需求的实测差距 |
| :--- | :--- | :--- |
| `/session`（`interactive-mode.ts`） | 仅统计消息条数、工具调用总次数与 Token 累计值 | 不提取 `read`/`write`/`edit` 文件路径、操作次数、失败状态与 `bash` 命令列表 |
| `/export`（`session-export.ts`） | 仅识别 `.jsonl`，其余后缀一律导出单页 HTML 查看器 | 导出的是完整原始对话归档而非提炼后的工程交接卡片，且不含凭据/主目录路径自动脱敏 |
| `/compact`（`core/compaction/`） | 调用远程 LLM 对旧消息做上下文压缩并写回原会话 | 强依赖在线模型调用（消耗额外 Token 与时间），不产出磁盘交接文件，也不能跨会话或跨组员复用 |
| `/new`、`-c`、`/fork`、`/clone` | 分别为清空上下文、原样续接旧会话、完整复制分支历史 | 缺少“保存结构化交接单 → 开启干净新会话 → 按需注入几百 Token 交接摘要”的闭环能力 |
| `.pi/extensions/import-repro.ts`（`/ir`） | 从 GitHub Gist 或 `.jsonl`/`.html` 导入完整复现会话并改写 `cwd` | 面向线上 Issue 全量会话搬运，不提炼文件/命令台账，也不做轻量交接注入 |

### 1.4 原版实测截图证据

![图 1：课程基线版 Pi 1.5.2 实测——/session 仅展示数字统计，/export 导出 .md 后缀实为 349KB HTML 文件](images/06-baseline-session-export.png)

![图 2：课程基线版 Pi 1.5.2 实测——/new 开启新会话后完全丢失上一阶段的交接文件与验证标识上下文](images/06-baseline-new-no-handoff.png)

---

## 二、任务二：小组需求分析与功能设计

### 2.1 目标用户、使用场景与触发交互

- **目标用户与场景**：使用 Pi Agent 进行多阶段开发或团队协作（如本组 5 名成员在同一仓库分工协作）的开发者。当完成一轮代码阅读、命令验证或文件修改后，希望快速盘点当前分支的工作足迹、落盘一份脱敏的 Markdown 交接单，并在 `/new` 新会话或另一名组员本地会话中一键加载续接。
- **功能触发方式与用户可见结果**（统一通过斜杠命令 `/handoff` 触发，支持 Tab 子命令补全）：

| 命令形式 | 触发动作 | 用户在终端界面或磁盘上看到的结果 |
| :--- | :--- | :--- |
| `/handoff` 或 `/handoff status` | 扫描当前活动会话分支（`sessionManager.getBranch()`）与 Git 状态 | 在聊天区即时渲染结构化交接预览卡片（不触发远程模型请求），展示用户目标、涉及文件台账（`read`/`write`/`edit` 次数与异常标记）、执行命令列表与最新结论；底部状态栏更新 `Handoff: N files · M cmds`。 |
| `/handoff save [相对路径.md]` | 将当前分支交接快照序列化为 UTF-8 Markdown 并落盘（默认 `.pi/handoff/latest.md`） | 自动创建父目录，对 `sk-*` / `ghp_*` / `Bearer` 等敏感凭据及个人主目录 `/Users/<name>`、`C:\Users\<name>` 做脱敏替换（统一转为 `~`），写入标准 Markdown 文件并在界面提示相对路径与字节数。 |
| `/handoff load [相对路径.md]` | 读取指定交接单（默认 `.pi/handoff/latest.md`）并作为 `custom_message` 注入当前会话上下文 | 不立即消耗模型请求（`triggerTurn: false`），在界面显示已加载的交接摘要卡片并更新底部状态栏 `Handoff loaded: <path>`；随后用户直接提问即可基于交接单作答，无需重跑工具。 |
| `/handoff new [相对路径.md]` | 一键执行“保存当前会话交接单 → 开启全新 `/new` 会话 → 自动注入交接摘要” | 自动完成旧会话交接归档并切换到干净新会话，新会话首屏即带有上一阶段的结构化交接卡片，Token 占用从上万降至数百。 |
| `/handoff clear` / `/handoff help` | 清除底部交接状态栏提示 / 查看子命令帮助说明 | 状态栏恢复清爽，或展示完整命令参数说明与示例。 |

- **本次交付范围与边界约定**：
  1. **只采集当前活动分支**：基于 `sessionManager.getBranch()` 提取从根节点到当前叶子节点的有效链路，通过 `/tree` 切走并废弃的历史分支不混入交接单。
  2. **确定性本地提取、零额外模型开销**：交接单的生成、脱敏、保存与加载全部在本地确定性完成，离线或未配置 API Key 时同样可用。
  3. **工作区路径安全边界**：`save` 与 `load` 的文件参数严格限制在当前工作区（`cwd`）内部，拒绝 `../` 越界写入工作区外部目录，拒绝超过 `64 KB` 的异常大文件注入上下文。

---

## 三、初步实现思路与五人协作分工规划（衔接实践 07 & 08）

### 3.1 技术路线选型：基于 Pi 扩展接口（`.pi/extensions/handoff/`）

本组选择**完全通过 Pi 官方扩展接口（`ExtensionAPI`）实现**，在项目级扩展目录新增 `.pi/extensions/handoff/`，**不侵入修改 `packages/` 下的任何 Pi 核心源码**。选型理由如下：
1. **零核心耦合与高可复现性**：Pi 启动时通过内置 `jiti` 加载器自动发现 `.pi/extensions/handoff/index.ts`，组员检出代码后直接启动 `./pi-test.sh` / `.\pi-test.bat` 或 `node ./packages/coding-agent/dist/cli.js` 即可生效，且保证 `--version`、`/session`、`/export`、`--no-extensions` 等原版能力 100% 零回归。
2. **模块边界清晰，便于单元测试与多人并行协作**：将扩展拆分为纯函数数据提取层、脱敏层、Markdown 渲染层、工作区安全存储层与扩展命令注册层，可直接用仓库自带的 `vitest` 进行毫秒级独立单测。

```mermaid
flowchart LR
    U["用户输入 /handoff 子命令"] --> CMD["index.ts<br/>ExtensionAPI.registerCommand"]
    CMD -->|status / save / new| EXT["extractor.ts<br/>遍历 sessionManager.getBranch()"]
    EXT --> RED["redact.ts<br/>凭据与主目录路径脱敏"]
    RED --> FMT["formatter.ts<br/>生成预览卡片与 UTF-8 Markdown"]
    FMT -->|save / new| STO["storage.ts<br/>工作区路径边界校验与读写"]
    STO -->|load / new| INJ["sendMessage(handoff-context)<br/>注入新会话上下文 + 状态栏提示"]
```

### 3.2 第 26 组五人任务拆解与协作分工（实践 07 看板规划）

本组共 5 名成员，遵循实践 07“每人分配不少于 1 个可检查任务 Issue、通过分支 PR 交叉评审合入、由非主要实现者在实践 08 独立新目录复验”的规则，拆解分工如下：

| 任务编号 | 任务标题规划 | 负责人（GitHub 账号） | 核心交付物与职责 |
| :--- | :--- | :--- | :--- |
| **任务 A** | `实践课7：[任务] 实现会话交接扩展核心模块与 /handoff 命令闭环` | 刘力阁（`um-rs`，组长） | 实现 `.pi/extensions/handoff/` 核心模块（`types.ts`、`redact.ts`、`extractor.ts`、`formatter.ts`、`storage.ts`、`index.ts`）与基础单元测试，完成开发者实机验证 PR；统筹实践 06 立项与实践 08 最终版本固定收尾。 |
| **任务 B** | `实践课7：[任务] 增强交接卡片敏感信息脱敏规则与状态栏交互并评审核心 PR` | 罗伟城（`xiangsi-max`） | 实机运行并交叉评审核心功能 PR（留下实测输入、输出与评审意见）；扩展更多环境变量/连接串脱敏规则或状态栏摘要格式优化并提交独立 PR。 |
| **任务 C** | `实践课7：[任务] 补充 /handoff 边界场景自动化单元测试与异常路径复核` | 付国瑞（`fugory`） | 围绕会话分支切换（`getBranch`）、空会话、工具调用报错（`isError`）、越界路径拦截、UTF-8 中文与代码块保留编写独立 Vitest 边界测试 PR，并参与交叉评审。 |
| **任务 D** | `实践课7：[任务] 编写小组版 Pi 固定版本运行说明与交接场景演示指南` | 李首冲（`seteor-re`） | 编写面向复验人与演示汇报的独立运行说明文档（环境要求、跨平台启动方式、扩展加载核对、示例输入与预期结果），提交文档 PR 并交叉评审。 |
| **任务 E** | `实践课7：[任务] 新目录独立检出复验三类验收用例并输出实践08验收记录` | 钟潇（`CirnoNine9`） | 作为**非主要实现者**，在全新检出目录按运行说明检出固定交付提交号，在真实 Pi `1.5.2` 界面逐条复跑正常、边界、回归三类用例，提交实测截图与实践 08 独立验收报告 PR。 |

---

## 四、三条可操作的验收条件（正常、边界、回归）

实践 08 集成验收时，非主要实现者须在全新检出目录基于固定交付提交号逐项执行以下三类用例并留存证据：

### 1. 正常使用用例（原版 vs 小组版同输入对比）
- **操作与输入**：
  1. 在工作目录准备包含随机标识（如 `grp26-handoff-902`）的测试文件，启动 Pi 后让模型调用 `read` 读取该文件（或配合 `bash` / `edit` 完成一轮操作）；
  2. 依次执行 `/handoff status` 与 `/handoff save .pi/handoff/demo.md`；
  3. 执行 `/handoff new .pi/handoff/demo.md`（或先执行 `/new` 再执行 `/handoff load .pi/handoff/demo.md`），随后发送与基线实验一致的提示词：`不要调用任何工具，直接写出上一个会话读取过的文件名和验证标识。`
- **预期结果**：
  - `/handoff status` 在界面清晰列出该文件（`read ×1`）、用户目标与助手结论；
  - `.pi/handoff/demo.md` 为纯正 UTF-8 Markdown（首行为 `# Pi 会话结构化交接单`，**绝不含** `<!DOCTYPE html>`），且个人主目录前缀已脱敏为 `~`；
  - 在新会话中，模型**不调用任何工具**即可直接根据注入的交接卡片准确回答出文件名与验证标识（对比原版 `/new` 无法回答的结果）。

### 2. 边界情况用例（空会话、缺文件、越界路径、子目录与凭据脱敏）
- **操作与输入**：
  1. **空会话保存**：执行 `/new` 后立即在无任何对话消息时运行 `/handoff save`；
  2. **缺失文件加载**：运行 `/handoff load .pi/handoff/not-exist.md`；
  3. **越界路径拦截**：运行 `/handoff save ../outside-leak.md`；
  4. **深层子目录创建与凭据脱敏**：在包含模拟密钥（如 `api_key=sk-test1234567890abcdef1234`）与中文内容的会话中执行 `/handoff save .pi/handoff/nested/sprint-01.md`。
- **预期结果**：
  - 空会话下不生成无意义的空文件，界面给出明确提示（告知会话为空，支持 `--force` 导出空模板）；
  - 加载不存在文件或传入 `../` 越界路径时，进程不崩溃、不抛出未捕获异常，界面给出清晰的错误原因提示且工作区外无任何文件写入；
  - 深层子目录 `.pi/handoff/nested/` 自动创建，中文无乱码，且模拟密钥在落盘 Markdown 中被自动替换为 `***REDACTED***`。

### 3. 回归验证用例（相关已有内建功能零破坏）
- **操作与输入**：
  1. 执行 `node ./packages/coding-agent/dist/cli.js --version` 与 `-p "请只回复OK"`；
  2. 在交互会话中依次执行 `/session`、`/export /tmp/reg-check.jsonl`、`/export /tmp/reg-check.html`；
  3. 使用 `--no-extensions` 参数启动 Pi（`node ./packages/coding-agent/dist/cli.js --no-extensions`）。
- **预期结果**：
  - `--version` 仍正常输出 `1.5.2`，`-p` 非交互打印模式正常返回；
  - `/session` 统计面板正常显示，`/export` 导出 `.jsonl`（首行含 `"type":"session"`）与 `.html`（首行为 `<!DOCTYPE html>`）的行为与原版完全一致；
  - 加 `--no-extensions` 启动时 `/handoff` 不加载，系统完全退回纯净课程基线行为。
