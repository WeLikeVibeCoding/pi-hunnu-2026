import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DiffLine, OutlineItem, ReviewVersion } from "./types.ts";

const MAX_FILE_BYTES = 256 * 1024;
const MAX_DIFF_LINES = 1800;

type RawContentBlock = {
	type?: string;
	text?: string;
};

type RawSessionEntry = {
	type?: string;
	message?: {
		role?: string;
		content?: unknown;
	};
};

export function extractTextFromContent(content: unknown): string {
	if (typeof content === "string") {
		return content;
	}
	if (!Array.isArray(content)) {
		return "";
	}
	const parts: string[] = [];
	for (const item of content) {
		if (!item || typeof item !== "object") continue;
		const block = item as RawContentBlock;
		if (block.type === "text" && typeof block.text === "string") {
			parts.push(block.text);
		}
	}
	return parts.join("\n").trim();
}

export function extractLatestAssistantReply(entries: RawSessionEntry[]): string | null {
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i];
		if (entry?.type !== "message" || entry.message?.role !== "assistant") continue;
		const text = extractTextFromContent(entry.message.content);
		if (text.trim().length > 0) {
			return text;
		}
	}
	return null;
}

export function resolveSafeWorkspacePath(cwd: string, relInput: string): { absPath: string; relPath: string } {
	const cleaned = relInput.trim();
	if (!cleaned) {
		throw new Error("文件路径不能为空。");
	}
	const root = path.resolve(cwd);
	const resolved = path.resolve(root, cleaned);
	const relative = path.relative(root, resolved);
	if (relative.startsWith("..") || path.isAbsolute(relative)) {
		throw new Error(`路径越界：不允许访问工作区外部路径（${cleaned}）。`);
	}
	return {
		absPath: resolved,
		relPath: relative.split(path.sep).join("/"),
	};
}

export function readWorkspaceFile(cwd: string, relInput: string): { relPath: string; content: string } {
	const { absPath, relPath } = resolveSafeWorkspacePath(cwd, relInput);
	if (!fs.existsSync(absPath)) {
		throw new Error(`找不到文件：${relPath}`);
	}
	const realRoot = fs.realpathSync(path.resolve(cwd));
	const realTarget = fs.realpathSync(absPath);
	const realRel = path.relative(realRoot, realTarget);
	if (realRel.startsWith("..") || path.isAbsolute(realRel)) {
		throw new Error(`符号链接越界：不允许读取工作区外部目标（${relPath}）。`);
	}
	const stat = fs.statSync(realTarget);
	if (!stat.isFile()) {
		throw new Error(`目标不是普通文件：${relPath}`);
	}
	if (stat.size > MAX_FILE_BYTES) {
		throw new Error(`文件过大（${Math.round(stat.size / 1024)} KB），当前审阅台上限为 256 KB。`);
	}
	const buf = fs.readFileSync(realTarget);
	if (buf.includes(0)) {
		throw new Error(`暂不支持审阅二进制文件：${relPath}`);
	}
	return {
		relPath,
		content: buf.toString("utf8"),
	};
}

export function checkHasGitRepo(cwd: string): boolean {
	try {
		execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
			cwd,
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 3000,
		});
		return true;
	} catch {
		return false;
	}
}

export function collectGitDiff(cwd: string): { content: string; fileCount: number; hasChanges: boolean } {
	if (!checkHasGitRepo(cwd)) {
		return {
			content: "# 当前目录不是 Git 仓库\n\n你可以切换到 **AI 最新回复** 或 **本地文件** 模式进行批注审阅。",
			fileCount: 0,
			hasChanges: false,
		};
	}

	const runGit = (args: string[]): string => {
		try {
			return execFileSync("git", args, {
				cwd,
				encoding: "utf8",
				maxBuffer: 2 * 1024 * 1024,
				timeout: 5000,
			});
		} catch {
			return "";
		}
	};

	const staged = runGit(["diff", "--cached", "--no-color", "-U3"]);
	const unstaged = runGit(["diff", "--no-color", "-U3"]);
	const untrackedRaw = runGit(["ls-files", "--others", "--exclude-standard"]).trim();
	const untrackedFiles = untrackedRaw ? untrackedRaw.split(/\r?\n/).filter(Boolean) : [];

	const sections: string[] = [];
	if (unstaged.trim()) {
		sections.push(unstaged.trimEnd());
	}
	if (staged.trim()) {
		sections.push(staged.trimEnd());
	}

	for (const file of untrackedFiles.slice(0, 12)) {
		try {
			const { content } = readWorkspaceFile(cwd, file);
			const lines = content.split(/\r?\n/).slice(0, 120);
			const fakeDiff = [
				`diff --git a/${file} b/${file}`,
				"new file mode 100644",
				"--- /dev/null",
				`+++ b/${file}`,
				`@@ -0,0 +1,${lines.length} @@`,
				...lines.map((l) => `+${l}`),
			].join("\n");
			sections.push(fakeDiff);
		} catch {
			// Skip binary or oversized untracked files
		}
	}

	const combined = sections.join("\n\n").trim();
	if (!combined) {
		return {
			content: "",
			fileCount: 0,
			hasChanges: false,
		};
	}

	const fileMatches = combined.match(/^diff --git /gm);
	return {
		content: combined,
		fileCount: fileMatches ? fileMatches.length : 1,
		hasChanges: true,
	};
}

export function listSuggestedFiles(cwd: string): string[] {
	const results: string[] = [];
	const ignoreDirs = new Set([".git", "node_modules", "dist", "build", ".next", "coverage"]);
	const walk = (dir: string, depth: number) => {
		if (depth > 3 || results.length >= 40) return;
		let entries: fs.Dirent[];
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			if (results.length >= 40) break;
			if (ignoreDirs.has(entry.name)) continue;
			const full = path.join(dir, entry.name);
			const rel = path.relative(cwd, full).split(path.sep).join("/");
			if (entry.isDirectory()) {
				walk(full, depth + 1);
			} else if (entry.isFile() && /\.(md|ts|tsx|js|jsx|py|json|css|html|sh|yaml|yml)$/i.test(entry.name)) {
				results.push(rel);
			}
		}
	};
	walk(cwd, 0);
	return results.sort((a, b) => {
		const score = (f: string) => (f.endsWith(".md") ? 0 : f.startsWith("docs/") ? 1 : 2);
		return score(a) - score(b) || a.localeCompare(b);
	});
}

export function buildOutline(content: string, mode: "last" | "diff" | "file", sourcePath?: string): OutlineItem[] {
	const lines = content.split(/\r?\n/);
	const items: OutlineItem[] = [];

	if (mode === "diff") {
		let currentFile = "";
		let startLine = 1;
		let added = 0;
		let removed = 0;

		const flush = () => {
			if (!currentFile) return;
			items.push({
				id: `file-${items.length + 1}`,
				label: currentFile,
				level: 1,
				line: startLine,
				meta: `+${added} -${removed}`,
			});
		};

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i] ?? "";
			const diffMatch = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
			if (diffMatch) {
				flush();
				currentFile = diffMatch[2] ?? diffMatch[1] ?? "unknown";
				startLine = i + 1;
				added = 0;
				removed = 0;
				continue;
			}
			if (line.startsWith("+") && !line.startsWith("+++")) added++;
			if (line.startsWith("-") && !line.startsWith("---")) removed++;
		}
		flush();
		// Sort by total churn desc so highest-impact files appear first
		return items.sort((a, b) => {
			const parseChurn = (m?: string) => {
				if (!m) return 0;
				const match = m.match(/\+(\d+)\s+-(\d+)/);
				return match ? Number(match[1]) + Number(match[2]) : 0;
			};
			return parseChurn(b.meta) - parseChurn(a.meta);
		});
	}

	const isMarkdown = mode === "last" || !sourcePath || /\.md$/i.test(sourcePath);
	let inFence = false;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (line.trim().startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;

		if (isMarkdown) {
			const heading = line.match(/^(#{1,4})\s+(.+?)\s*$/);
			if (heading) {
				items.push({
					id: `sec-${items.length + 1}`,
					label: heading[2]!.replace(/[*`]/g, ""),
					level: heading[1]!.length,
					line: i + 1,
				});
			}
		} else {
			const sym = line.match(/^(?:export\s+)?(?:async\s+)?(?:function|class|interface|type|const)\s+([A-Za-z0-9_]+)/);
			if (sym) {
				items.push({
					id: `sym-${items.length + 1}`,
					label: sym[1]!,
					level: 1,
					line: i + 1,
					meta: `L${i + 1}`,
				});
			}
		}
	}

	if (items.length === 0 && content.trim().length > 0) {
		items.push({
			id: "sec-1",
			label: sourcePath || (mode === "last" ? "AI 回复正文" : "文档正文"),
			level: 1,
			line: 1,
			meta: `${lines.length} 行`,
		});
	}
	return items;
}

/**
 * Pure TypeScript LCS line diff between two versions (V1 -> V2).
 * Falls back to windowed diff if either side exceeds MAX_DIFF_LINES.
 */
export function computeLineDiff(prevText: string, nextText: string): { lines: DiffLine[]; added: number; removed: number } {
	const a = prevText.split(/\r?\n/);
	const b = nextText.split(/\r?\n/);

	if (a.length * b.length > MAX_DIFF_LINES * MAX_DIFF_LINES) {
		const fallback: DiffLine[] = [
			...a.slice(0, 400).map((text, idx) => ({ type: "del" as const, oldLine: idx + 1, text })),
			...b.slice(0, 400).map((text, idx) => ({ type: "add" as const, newLine: idx + 1, text })),
		];
		return { lines: fallback, added: b.length, removed: a.length };
	}

	const n = a.length;
	const m = b.length;
	const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

	for (let i = n - 1; i >= 0; i--) {
		const row = dp[i]!;
		const nextRow = dp[i + 1]!;
		const lineA = a[i]!;
		for (let j = m - 1; j >= 0; j--) {
			if (lineA === b[j]) {
				row[j] = nextRow[j + 1]! + 1;
			} else {
				const down = nextRow[j]!;
				const right = row[j + 1]!;
				row[j] = down >= right ? down : right;
			}
		}
	}

	const result: DiffLine[] = [];
	let i = 0;
	let j = 0;
	let added = 0;
	let removed = 0;

	while (i < n && j < m) {
		if (a[i] === b[j]) {
			result.push({ type: "context", oldLine: i + 1, newLine: j + 1, text: a[i]! });
			i++;
			j++;
		} else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
			result.push({ type: "del", oldLine: i + 1, text: a[i]! });
			removed++;
			i++;
		} else {
			result.push({ type: "add", newLine: j + 1, text: b[j]! });
			added++;
			j++;
		}
	}

	while (i < n) {
		result.push({ type: "del", oldLine: i + 1, text: a[i]! });
		removed++;
		i++;
	}
	while (j < m) {
		result.push({ type: "add", newLine: j + 1, text: b[j]! });
		added++;
		j++;
	}

	return { lines: result, added, removed };
}

export function createReviewVersion(params: {
	version: number;
	label: string;
	content: string;
	mode: "last" | "diff" | "file";
	sourcePath?: string;
	prevContent?: string;
}): ReviewVersion {
	const outline = buildOutline(params.content, params.mode, params.sourcePath);
	const linesCount = params.content ? params.content.split(/\r?\n/).length : 0;
	let diffFromPrev: DiffLine[] | undefined;
	let added: number | undefined;
	let removed: number | undefined;

	if (typeof params.prevContent === "string") {
		const diff = computeLineDiff(params.prevContent, params.content);
		diffFromPrev = diff.lines;
		added = diff.added;
		removed = diff.removed;
	}

	return {
		version: params.version,
		createdAt: new Date().toISOString(),
		label: params.label,
		content: params.content,
		sourcePath: params.sourcePath,
		outline,
		diffFromPrev,
		stats: {
			lines: linesCount,
			chars: params.content.length,
			added,
			removed,
		},
	};
}
