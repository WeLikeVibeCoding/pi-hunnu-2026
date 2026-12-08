# 小组版 Pi Agent `/handoff` 结构化会话交接扩展运行说明与验证记录

- **小组编号与仓库**：第 26 组 · [`WeLikeVibeCoding/pi-hunnu-2026`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026)
- **关联需求 Issue**：[`WeLikeVibeCoding/pi-hunnu-2026#1`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/1)
- **核心实现任务 Issue**：[`WeLikeVibeCoding/pi-hunnu-2026#2`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/2)
- **课程基线版本**：`c3cc91632d0a1950fb122605b190233f2aa0006e`（课程版 Pi `1.5.2`）
- **扩展加载路径**：`.pi/extensions/handoff/index.ts`（启动项目目录 Pi 时由内置 `jiti` 加载器自动发现，无需修改 `packages/` 核心源码）

---

## 一、环境要求、安装编译与启动方法（供新目录独立复验人照单操作）

### 1. 环境前置要求
- **Node.js**：建议使用 `v22.x` – `v26.x`（课程推荐 `v24+`，本机验证环境 `v26.5.0`）
- **npm**：`v10+`（本机验证环境 `11.17.0`）
- **Git**：`2.30+`
- **模型配置（可选说明）**：
  - `/handoff status`、`/handoff save`、`/handoff load`、`/handoff clear`、`/handoff help` 以及全部边界拦截、单元测试均为**纯本地确定性逻辑**，无需配置在线大模型 API Key 也可运行验证；
  - 验证“新会话零工具调用回答前序交接标识”对话闭环时，请确保 `~/.pi/agent/models.json` 已按实践 01/03 配置可用模型。

### 2. 全新目录检出、安装与构建步骤

独立复验人请使用**全新的本地检出目录**（例如 `pi-hunnu-2026-acceptance`）执行以下命令：

```bash
# 1. 克隆小组仓库到全新目录
git clone https://github.com/WeLikeVibeCoding/pi-hunnu-2026.git pi-hunnu-2026-acceptance
cd pi-hunnu-2026-acceptance

# 2. 若进行实践 08 固定版本验收，请检出最终合并后的固定交付提交号（替换 <DELIVERY_COMMIT_SHA>）
# git checkout <DELIVERY_COMMIT_SHA>

# 3. 安装依赖并编译课程版 Pi
npm install --ignore-scripts
npm run build

# 4. 核对编译产物版本号（预期输出 1.5.2）
node ./packages/coding-agent/dist/cli.js --version

# 5. 运行 /handoff 扩展自动化单元测试（预期全部通过）
./node_modules/.bin/vitest run .pi/extensions/handoff/handoff.test.ts
```

### 3. 启动小组版 Pi 与确认扩展加载

在仓库根目录启动交互式客户端：

- **macOS / Linux**：
  ```bash
  ./pi-test.sh
  # 或直接运行编译产物：
  node ./packages/coding-agent/dist/cli.js
  ```
- **Windows PowerShell**：
  ```powershell
  .\pi-test.bat
  # 或：
  node .\packages\coding-agent\dist\cli.js
  ```

**扩展加载确认方法**：
1. 启动首屏按 `Ctrl+O`（或查看启动资源区 `[Extensions]`），确认列表中出现 `handoff`；
2. 在输入框键入 `/handoff help` 并回车，应显示完整的 6 条子命令帮助说明。

---

## 二、命令速查与示例输入 / 预期结果

| 操作场景 | 示例输入 | 预期结果 |
| :--- | :--- | :--- |
| **查看命令帮助** | `/handoff help` | 在界面打印 `status` / `save` / `load` / `new` / `clear` / `help` 用法列表 |
| **预览当前分支足迹** | `/handoff` 或 `/handoff status` | 不发起远程模型请求，即时展示当前有效分支的用户诉求、`read`/`edit`/`write` 文件台账、执行命令与最新结论，底部状态栏显示 `Handoff: N files · M cmds` |
| **保存脱敏交接单** | `/handoff save .pi/handoff/nested/demo-26.md` | 自动创建嵌套目录，落盘首行为 `# Pi 会话结构化交接单` 的 UTF-8 Markdown（不含 `<!DOCTYPE html>`），自动将 `sk-*`/`ghp_*`/`Bearer` 等密钥替换为 `***REDACTED***`，个人主目录替换为 `~` |
| **一键切换新会话续接** | `/handoff new .pi/handoff/nested/demo-26.md` | 自动归档旧会话交接单、开启 `/new` 空白会话并将交接单作为 `handoff-context` 注入新会话上下文；随后不调用工具追问前序文件名与标识，模型可直接准确作答 |
| **手动载入已有交接单** | `/handoff load .pi/handoff/nested/demo-26.md` | 将磁盘上的交接单注入当前会话上下文，底部状态栏显示 `Handoff loaded: .pi/handoff/nested/demo-26.md` |
| **边界：空会话保存** | `/new` 后立即执行 `/handoff save` | 给出黄色提示“当前会话尚无有效对话记录，未写入空交接单”，不产生垃圾空文件 |
| **边界：缺失文件 / 越界路径** | `/handoff load .pi/handoff/not-exist.md` 或 `/handoff save ../outside-leak.md --force` | 给出明确中文错误提示，进程不崩溃，工作区外部不产生任何文件 |

---

## 三、开发者真机验证证据（课程版 Pi `1.5.2` 实跑截图）

> 全部日志与截图均已核对脱敏，不包含真实第三方密钥或私人会话隐私。

### 1. 正常使用（A）：`/handoff status` 预览工作足迹与 `/handoff save` 嵌套子目录脱敏落盘

在读取包含随机标识 `grp26-handoff-902` 与模拟测试密钥的 `handoff-demo.txt` 后，依次运行 `/handoff status` 与 `/handoff save .pi/handoff/nested/demo-26.md`。落盘文件首行为 `# Pi 会话结构化交接单`，测试密钥被自动脱敏为 `sk-***REDACTED***`，主目录路径脱敏为 `~/OpenSource/pi-hunnu-2026`：

![实测 1：/handoff status 工作足迹预览与 /handoff save 脱敏落盘](images/07-s1-normal-status-save.png)

### 2. 正常使用（B）：`/handoff new` 切换新会话后零工具调用回答前序交接信息（对比原版 `/new`）

执行 `/handoff new .pi/handoff/nested/demo-26.md` 自动开启新会话并注入交接上下文后，输入与实践 06 基线测试完全相同的无工具追问，模型在 **0 次工具调用**下准确答出 `handoff-demo.txt` 与 `grp26-handoff-902`：

![实测 2：/handoff new 一键切换新会话并零工具调用回答前序标识](images/07-s2-normal-handoff-new-carryover.png)

### 3. 边界情况：空会话防误写、缺失文件加载提示与 `../` 工作区越界安全拦截

![实测 3：空会话保护、缺失文件提示与 ../ 工作区越界拦截](images/07-s3-boundary-guards.png)

### 4. 回归验证：`/session`、`/export *.jsonl`、`/export *.html`、`--version` 与 `--no-extensions`

内建 `/session` 统计面板、`/export` 导出 `.jsonl`（首行含 `"type":"session"`）与 `.html`（首行为 `<!DOCTYPE html>`）、CLI `--version`（`1.5.2`）及 `--no-extensions` 模式全部保持原版行为：

![实测 4：/session、/export .jsonl 与 .html 原有功能回归验证](images/07-s4-regression-checks.png)
