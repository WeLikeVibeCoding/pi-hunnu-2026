# 实践 08｜第 26 组小组版 Pi Agent（`/handoff`）集成验收与复验模板

- **小组编号与组织**：第 26 组 · [`WeLikeVibeCoding`](https://github.com/WeLikeVibeCoding)
- **小组仓库**：[`WeLikeVibeCoding/pi-hunnu-2026`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026)
- **实践 06 需求立项 Issue**：[`WeLikeVibeCoding/pi-hunnu-2026#1`](https://github.com/WeLikeVibeCoding/pi-hunnu-2026/issues/1)
- **运行说明与扩展示例文档**：[`docs/07-handoff-usage-guide.md`](07-handoff-usage-guide.md)

---

## 一、固定版本信息表

| 版本项 | 完整提交号（Commit SHA）与说明 |
| :--- | :--- |
| **课程原版基线提交号** | `c3cc91632d0a1950fb122605b190233f2aa0006e`（课程版 Pi `1.5.2`） |
| **需求立项文档提交号** | `4349e62a2`（合入 `docs/06-feature-proposal.md` 与原版基线实测截图） |
| **小组功能交付固定版本** | `<待核心功能 PR 经组员交叉评审合并后填入完整 40 位 SHA 或 Tag>` |
| **实践 08 独立验收材料版本** | `<待非主要实现者提交独立复验记录 PR 合并后填入完整 40 位 SHA>` |

---

## 二、非主要实现者新检出目录独立复验指南（对应任务 `#6`）

> 根据课程《实践 08｜集成验收与演示小组版 Pi Agent》要求，本节由**非主要代码实现者**（如任务 `#6` 负责人 `CirnoNine9`，或未参与核心提取器编码的组员）在**全新的检出目录**独立执行并填写署名结论。

### 1. 独立新目录准备与洁净度核验

```bash
git clone https://github.com/WeLikeVibeCoding/pi-hunnu-2026.git pi-hunnu-2026-acceptance
cd pi-hunnu-2026-acceptance
git checkout <小组功能交付固定版本完整SHA>

npm install --ignore-scripts
npm run build
node ./packages/coding-agent/dist/cli.js --version
# 预期输出：1.5.2

./node_modules/.bin/vitest run .pi/extensions/handoff/handoff.test.ts
# 预期输出：全部单测通过
```

### 2. 三类验收用例对照核验表

| 用例类别 | 操作步骤与输入 | 原版 vs 小组版实测结果记录 | 结论与截图/日志证据 |
| :--- | :--- | :--- | :--- |
| **1. 正常使用对比** | 在目录创建含随机标识的测试文件并让 Pi `read`；依次运行 `/handoff status`、`/handoff save .pi/handoff/accept.md`、`/handoff new .pi/handoff/accept.md`，随后不调用工具询问原文件名与标识 | **原版**：`/export *.md` 首行为 `<!DOCTYPE html>`，`/new` 后无法回答前序文件名与标识。<br>**小组版**：生成首行为 `# Pi 会话结构化交接单` 的脱敏 UTF-8 Markdown；`/handoff new` 后新会话 **0 工具调用**准确回答文件名与标识。 | `[ ] 通过`（附复验人实测截图） |
| **2. 边界情况验证** | 1) `/new` 空会话立即执行 `/handoff save`；<br>2) 执行 `/handoff load .pi/handoff/not-exist.md`；<br>3) 执行 `/handoff save ../outside-leak.md --force`；<br>4) 含模拟 `sk-...` 密钥与深层子目录 `.pi/handoff/sub/card.md` 保存 | 1) 空会话弹出黄色提示，不生成空文件；<br>2) 缺失文件给出清晰报错且不崩溃；<br>3) `../` 越界路径被安全边界拦截，外部无文件生成；<br>4) 子目录自动创建，中文无乱码，密钥被替换为 `***REDACTED***`，主目录脱敏为 `~`。 | `[ ] 通过`（附复验人实测截图） |
| **3. 回归验证** | 1) `node ./packages/coding-agent/dist/cli.js --version`；<br>2) 交互界面执行 `/session`、`/export out.jsonl`、`/export out.html`；<br>3) 加 `--no-extensions` 启动 | 1) 版本号仍为 `1.5.2`；<br>2) `/session` 正常，`.jsonl` 首行含 `"type":"session"`，`.html` 首行为 `<!DOCTYPE html>`；<br>3) `--no-extensions` 下扩展不加载，回退纯净原版行为。 | `[ ] 通过`（附复验人实测截图） |

---

## 三、验收完成收尾清单（组长核对）

- [ ] 核心功能 PR 已由至少 1 位组员在真实 Pi `1.5.2` 中实跑评审，作者已回应评审意见并合入 `main`；
- [ ] 非主要实现者已在全新检出目录基于固定交付提交号跑完上述三类用例，提交署名复验记录与脱敏截图；
- [ ] 在小组需求 Issue `#1` 下留下最终验收结论、固定版本提交链接与验收报告链接，在 GitHub Projects 看板将需求与已完成任务移至 **Done**，并将需求 Issue `#1` 按 `completed` 关闭；
- [ ] 由组长在课程作业仓库 `hunnuOpenSourceSoftware2026/assignments` 提交 `实践课8：Pi Agent 小组功能验收 [第26组]`。
