import fs from "node:fs";
import path from "node:path";
import type { AnnotationSeverity, ReviewAnnotation, ReviewSessionState, VerificationItem } from "./types.ts";

const SEVERITY_META: Record<AnnotationSeverity, { badge: string; title: string; instruction: string }> = {
	must: {
		badge: "[必改]",
		title: "必改项（必须逐条落实）",
		instruction: "以下问题必须严格修改到位，不可跳过。",
	},
	suggest: {
		badge: "[建议]",
		title: "优化建议（请结合上下文酌情改进）",
		instruction: "以下为结构或表达优化建议，如采纳请同步体现在新版本中。",
	},
	keep: {
		badge: "[保留]",
		title: "保留约束（严禁随意改动以下部分）",
		instruction: "以下位置已确认满意，修订时请保持原意或原实现不变。",
	},
};

const CN_NUMS = ["一", "二", "三", "四", "五"];

export function redactSensitiveText(input: string): string {
	return input
		.replace(/\b(sk-[A-Za-z0-9_-]{12,})\b/g, "sk-***REDACTED***")
		.replace(/\b(ghp_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,})\b/g, "***REDACTED***")
		.replace(/(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, "$1***REDACTED***")
		.replace(/\/Users\/[^/\s"'`]+/g, "~")
		.replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, "~");
}

function formatLocation(ann: ReviewAnnotation): string {
	const parts: string[] = [];
	if (ann.filePath) parts.push(`文件 \`${ann.filePath}\``);
	if (typeof ann.lineStart === "number") {
		if (typeof ann.lineEnd === "number" && ann.lineEnd > ann.lineStart) {
			parts.push(`第 ${ann.lineStart}-${ann.lineEnd} 行`);
		} else {
			parts.push(`第 ${ann.lineStart} 行`);
		}
	}
	return parts.length > 0 ? parts.join(" · ") : `V${ann.version} 选区`;
}

export function compileStructuredFeedback(params: {
	mode: ReviewSessionState["mode"];
	title: string;
	targetPath?: string;
	currentVersion: number;
	annotations: ReviewAnnotation[];
	reopenedItems?: VerificationItem[];
	generalNote?: string;
}): string {
	const { mode, title, targetPath, currentVersion, annotations, reopenedItems = [], generalNote } = params;

	const headerLines = [
		`[Pi 审阅反馈 · V${currentVersion}]`,
		`审阅对象：${title}${targetPath ? `（\`${targetPath}\`）` : ""}`,
	];

	if (mode === "last") {
		headerLines.push("请基于以下逐条批注，重新输出完整修订版内容（以便审阅台自动对比 V1→V2 差异）。");
	} else if (mode === "file" && targetPath) {
		headerLines.push(`请直接修改文件 \`${targetPath}\` 以落实以下批注，并在回复末尾简述每条批注的落实结果。`);
	} else {
		headerLines.push("请根据以下逐行代码审阅意见直接修改对应源码文件，并在回复末尾列出每条批注的落实情况。");
	}

	const sections: string[] = [headerLines.join("\n")];
	let secIndex = 0;

	if (generalNote && generalNote.trim()) {
		sections.push(`### 总体说明\n${generalNote.trim()}`);
	}

	const activeReopens = reopenedItems.filter((item) => item.status === "reopen");
	if (activeReopens.length > 0) {
		const num = CN_NUMS[secIndex++] ?? String(secIndex);
		const reopenBody = activeReopens
			.map((item, idx) => {
				const ann = item.annotation;
				const quote = ann.quote.trim().replace(/\s+/g, " ").slice(0, 140);
				const extra = item.reopenNote?.trim() ? `\n   - 复核补充：${item.reopenNote.trim()}` : "";
				return `${idx + 1}. **上轮未落实（原 #${ann.index} · ${formatLocation(ann)}）**\n   - 原文摘录：> ${quote}\n   - 原批注：${ann.comment}${extra}`;
			})
			.join("\n");
		sections.push(`### ${num}、上轮复核未到位（优先补齐）\n${reopenBody}`);
	}

	for (const severity of ["must", "suggest", "keep"] as const) {
		const list = annotations.filter((a) => a.severity === severity);
		if (list.length === 0) continue;
		const num = CN_NUMS[secIndex++] ?? String(secIndex);
		const meta = SEVERITY_META[severity];
		const body = list
			.map((ann) => {
				const quote = ann.quote.trim().replace(/\s+/g, " ").slice(0, 180);
				return `- **#${ann.index} ${meta.badge}**（${formatLocation(ann)}）\n  - 对应原文：> ${quote}\n  - 批注要求：${ann.comment.trim()}`;
			})
			.join("\n");
		sections.push(`### ${num}、${meta.title}\n${meta.instruction}\n${body}`);
	}

	return sections.join("\n\n").trim();
}

function formatPrSummaryText(text: string): string {
	return redactSensitiveText(text.trim().replace(/\s+/g, " ")).replace(/[\\`*_[\]<>]/g, "\\$&");
}

/** Format a redacted Markdown summary of the current review for a GitHub PR comment. */
export function formatPrReviewSummary(state: ReviewSessionState): string {
	const { title, targetPath, versions, currentVersion, annotations, verificationList } = state;
	const target = formatPrSummaryText(title);
	const location = targetPath && targetPath !== title ? `（${formatPrSummaryText(targetPath)}）` : "";
	const statusLabels: Record<VerificationItem["status"], string> = {
		verified: "已核销",
		pending: "待核对",
		reopen: "待返工",
	};
	const counts = { verified: 0, pending: 0, reopen: 0 };
	const verificationLines = verificationList.map(({ annotation, status, reopenNote }) => {
		counts[status]++;
		const note = status === "reopen" && reopenNote?.trim() ? `（复核：${formatPrSummaryText(reopenNote)}）` : "";
		return `- ${statusLabels[status]} #${annotation.index} ${formatPrSummaryText(annotation.comment)}${note}`;
	});
	const lines = [
		"## Pi PR 审阅摘要",
		"",
		`- 审阅对象：${target}${location}`,
		`- 版本：共 ${versions.length} 个版本${versions.length ? `（当前 V${currentVersion}）` : ""}`,
		`- 核销：已核销 ${counts.verified} 项 · 待核对 ${counts.pending} 项 · 待返工 ${counts.reopen} 项`,
	];
	if (verificationLines.length) {
		lines.push("", "### 核销明细", "", verificationLines.join("\n"));
	}
	lines.push("", `### 当前批注（${annotations.length} 条）`, "");
	if (annotations.length === 0) {
		lines.push("暂无批注。");
	}
	for (const annotation of annotations) {
		const annotationLocation = redactSensitiveText(formatLocation(annotation).replace(/\s+/g, " "));
		lines.push(
			`- #${annotation.index} ${SEVERITY_META[annotation.severity].badge}（${annotationLocation}）：${formatPrSummaryText(annotation.comment)}`,
		);
	}
	return lines.join("\n");
}

export function exportReviewSnapshotMarkdown(cwd: string, state: ReviewSessionState): { relPath: string; bytes: number } {
	const dir = path.join(cwd, ".pi", "reviews");
	fs.mkdirSync(dir, { recursive: true });

	const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
	const slug =
		(state.targetPath || state.mode)
			.replace(/[^A-Za-z0-9_-]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 36) || "review";
	const fileName = `${stamp}-${slug}.md`;
	const absPath = path.join(dir, fileName);
	const relPath = `.pi/reviews/${fileName}`;

	const latest = state.versions[state.versions.length - 1];
	const lines: string[] = [
		`# Pi 审阅与批注核销记录`,
		"",
		`- **工作区**：\`${state.workspaceName}\``,
		`- **审阅对象**：${state.title}${state.targetPath ? `（\`${state.targetPath}\`）` : ""}`,
		`- **版本演进**：共 ${state.versions.length} 个版本（当前 V${state.currentVersion}）`,
		`- **导出时间**：${new Date().toISOString()}`,
		"",
	];

	if (state.verificationList.length > 0) {
		lines.push("## 上轮批注核销结果", "");
		for (const item of state.verificationList) {
			const label = item.status === "verified" ? "[已落实]" : item.status === "reopen" ? "[待返工]" : "[待核对]";
			lines.push(
				`- ${label} **#${item.annotation.index} [${item.annotation.severity}]**：${item.annotation.comment}（原文：\`${item.annotation.quote.slice(0, 80).replace(/\s+/g, " ")}\`）`,
			);
		}
		lines.push("");
	}

	if (state.annotations.length > 0) {
		lines.push("## 当前轮次批注", "");
		for (const ann of state.annotations) {
			const shortQuote = ann.quote.slice(0, 80).replace(/\s+/g, " ");
			lines.push(`- **#${ann.index} [${ann.severity}]**（${formatLocation(ann)}）：${ann.comment}（原文：\`${shortQuote}\`）`);
		}
		lines.push("");
	}

	if (latest) {
		lines.push(`## 当前审阅版本摘要（V${latest.version}）`, "");
		lines.push(`- 总行数：${latest.stats.lines}，字符数：${latest.stats.chars}`);
		if (typeof latest.stats.added === "number" || typeof latest.stats.removed === "number") {
			lines.push(`- 较上一版本变更：+${latest.stats.added ?? 0} / -${latest.stats.removed ?? 0} 行`);
		}
		lines.push("");
	}

	const redacted = redactSensitiveText(lines.join("\n"));
	fs.writeFileSync(absPath, redacted, "utf8");
	return {
		relPath,
		bytes: Buffer.byteLength(redacted, "utf8"),
	};
}
