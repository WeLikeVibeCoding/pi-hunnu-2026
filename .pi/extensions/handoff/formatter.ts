import type { HandoffFileRecord, HandoffSnapshot } from "./types.ts";

function formatOpSummary(file: HandoffFileRecord): string {
	const parts: string[] = [];
	if (file.counts.read > 0) parts.push(`read ×${file.counts.read}`);
	if (file.counts.edit > 0) parts.push(`edit ×${file.counts.edit}`);
	if (file.counts.write > 0) parts.push(`write ×${file.counts.write}`);
	return parts.join(", ") || file.lastOp;
}

function escapeTableCell(text: string): string {
	return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/**
 * Render a full UTF-8 Markdown handoff document suitable for Git review and cross-session loading.
 */
export function formatHandoffMarkdown(snapshot: HandoffSnapshot): string {
	const gitSummary = snapshot.gitBranch
		? `${snapshot.gitBranch}${snapshot.gitHeadShort ? ` @ ${snapshot.gitHeadShort}` : ""}`
		: "N/A";
	const titleSuffix = snapshot.sessionName ? ` — ${snapshot.sessionName}` : "";

	const lines: string[] = [
		`# Pi 会话结构化交接单${titleSuffix}`,
		"",
		"## 1. 会话与工作区元信息",
		"",
		"| 字段 | 内容 |",
		"| :--- | :--- |",
		`| 会话 ID | \`${escapeTableCell(snapshot.sessionId)}\` |`,
		`| 生成时间 (UTC) | \`${snapshot.generatedAt}\` |`,
		`| 工作目录 (脱敏) | \`${escapeTableCell(snapshot.cwdDisplay)}\` |`,
		`| Git 分支与版本 | \`${escapeTableCell(gitSummary)}\` |`,
		`| 模型配置 | \`${escapeTableCell(snapshot.modelDisplay)}\` |`,
		`| 活动分支统计 | 用户提问 ${snapshot.stats.userTurns} 轮 · 助手响应 ${snapshot.stats.assistantTurns} 轮 · 工具调用 ${snapshot.stats.toolCalls} 次 |`,
		"",
		"## 2. 用户阶段目标与诉求",
		"",
	];

	if (snapshot.userGoals.length === 0) {
		lines.push("- （当前分支暂无用户提问记录）");
	} else {
		for (const [idx, goal] of snapshot.userGoals.entries()) {
			lines.push(`${idx + 1}. ${goal}`);
		}
	}

	lines.push("", "## 3. 涉及文件台账 (Touched Files)", "");
	if (snapshot.touchedFiles.length === 0) {
		lines.push("- （当前分支未调用 `read` / `edit` / `write` 文件工具）");
	} else {
		lines.push("| 文件路径 | 操作明细 | 执行状态 |", "| :--- | :--- | :--- |");
		for (const file of snapshot.touchedFiles) {
			const statusText = file.hasError ? "含失败调用 (isError)" : "正常";
			lines.push(`| \`${escapeTableCell(file.path)}\` | ${formatOpSummary(file)} | ${statusText} |`);
		}
	}

	lines.push("", "## 4. 已执行命令记录 (Executed Commands)", "");
	if (snapshot.commands.length === 0) {
		lines.push("- （当前分支未执行 Shell 命令）");
	} else {
		for (const cmd of snapshot.commands) {
			const tag = cmd.source === "user_bash" ? "[!bash]" : "[tool]";
			const errTag = cmd.isError ? " (exit error)" : "";
			lines.push(`- ${tag}${errTag} \`${cmd.command.replace(/`/g, "'")}\``);
		}
	}

	lines.push("", "## 5. 关键阶段结论与最新进展", "");
	if (snapshot.latestConclusions.length === 0) {
		lines.push("- （暂无已完成的助手文本结论）");
	} else {
		for (const item of snapshot.latestConclusions) {
			lines.push(`- ${item}`);
		}
	}

	lines.push("");
	return lines.join("\n");
}

/**
 * Render a concise TUI preview card for `/handoff` and `/handoff status`.
 */
export function formatHandoffPreviewCard(snapshot: HandoffSnapshot, savedRelPath?: string): string {
	const headerLine = savedRelPath
		? `### [Handoff] 会话交接单已保存至 \`${savedRelPath}\``
		: "### [Handoff] 当前会话活动分支工作足迹预览";

	const fileSummary =
		snapshot.touchedFiles.length === 0
			? "无"
			: snapshot.touchedFiles.map((f) => `\`${f.path}\` (${formatOpSummary(f)}${f.hasError ? ", error" : ""})`).join("、");

	const cmdSummary =
		snapshot.commands.length === 0
			? "无"
			: snapshot.commands.map((c) => `\`${c.command}\`${c.isError ? " (error)" : ""}`).join("；");

	const latestGoal = snapshot.userGoals.at(-1) ?? "（暂无用户提问）";
	const latestReply = snapshot.latestConclusions.at(-1) ?? "（暂无助手结论）";

	return [
		headerLine,
		`- **分支统计**：用户 ${snapshot.stats.userTurns} 轮 / 助手 ${snapshot.stats.assistantTurns} 轮 / 工具 ${snapshot.stats.toolCalls} 次（模型：\`${snapshot.modelDisplay}\`）`,
		`- **最近诉求**：${latestGoal}`,
		`- **涉及文件 (${snapshot.touchedFiles.length})**：${fileSummary}`,
		`- **执行命令 (${snapshot.commands.length})**：${cmdSummary}`,
		`- **最新结论**：${latestReply}`,
	].join("\n");
}

/**
 * Wrap a loaded handoff Markdown file as a concise context carry-over block for LLM turns.
 */
export function buildCarryOverContextMessage(markdown: string, relPath: string): string {
	return [
		`### [Handoff Context Loaded] 已从 \`${relPath}\` 载入上一阶段会话交接单`,
		"",
		"以下为前序会话落盘的结构化交接记录，后续回答可直接引用其中的阶段目标、涉及文件、命令与结论：",
		"",
		markdown.trim(),
	].join("\n");
}
