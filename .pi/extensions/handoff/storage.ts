import fs from "node:fs";
import path from "node:path";

export const DEFAULT_HANDOFF_REL_PATH = ".pi/handoff/latest.md";
export const MAX_HANDOFF_LOAD_BYTES = 64 * 1024;

export class HandoffStorageError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "HandoffStorageError";
	}
}

export interface ResolvedHandoffTarget {
	absPath: string;
	relPath: string;
}

/**
 * Resolve a user-supplied handoff file path safely within the current workspace `cwd`.
 * Rejects path traversal (`../`) outside `cwd` and non-Markdown extensions.
 */
export function resolveWorkspaceHandoffPath(cwd: string, rawPathArg?: string): ResolvedHandoffTarget {
	const root = path.resolve(cwd);
	let candidate = (rawPathArg ?? "").trim();
	if (!candidate) {
		candidate = DEFAULT_HANDOFF_REL_PATH;
	}

	// Append .md if no extension was provided
	const ext = path.extname(candidate).toLowerCase();
	if (!ext) {
		candidate = `${candidate}.md`;
	} else if (ext !== ".md" && ext !== ".markdown") {
		throw new HandoffStorageError(`交接单文件须使用 .md 或 .markdown 后缀（当前收到：${ext}）`);
	}

	const absPath = path.resolve(root, candidate);
	const rel = path.relative(root, absPath);
	if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
		throw new HandoffStorageError(`安全边界拦截：不允许读写工作区外部路径（${rawPathArg ?? candidate}）`);
	}

	return {
		absPath,
		relPath: rel.split(path.sep).join("/"),
	};
}

/**
 * Write UTF-8 Markdown handoff content to disk, auto-creating parent directories.
 */
export function writeHandoffMarkdown(cwd: string, markdown: string, rawPathArg?: string): ResolvedHandoffTarget & { bytes: number } {
	const target = resolveWorkspaceHandoffPath(cwd, rawPathArg);
	if (fs.existsSync(target.absPath) && fs.statSync(target.absPath).isDirectory()) {
		throw new HandoffStorageError(`目标路径是一个目录而非文件：${target.relPath}`);
	}
	const parentDir = path.dirname(target.absPath);
	if (!fs.existsSync(parentDir)) {
		fs.mkdirSync(parentDir, { recursive: true });
	}
	const normalized = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
	fs.writeFileSync(target.absPath, normalized, "utf8");
	return {
		...target,
		bytes: Buffer.byteLength(normalized, "utf8"),
	};
}

/**
 * Read and validate an existing UTF-8 Markdown handoff file within `cwd`.
 */
export function readHandoffMarkdown(cwd: string, rawPathArg?: string): ResolvedHandoffTarget & { content: string; bytes: number } {
	const target = resolveWorkspaceHandoffPath(cwd, rawPathArg);
	if (!fs.existsSync(target.absPath)) {
		throw new HandoffStorageError(`未找到交接单文件：${target.relPath}（请先执行 /handoff save 生成交接单）`);
	}
	const stat = fs.statSync(target.absPath);
	if (stat.isDirectory()) {
		throw new HandoffStorageError(`目标路径是一个目录而非文件：${target.relPath}`);
	}
	if (stat.size === 0) {
		throw new HandoffStorageError(`交接单文件为空：${target.relPath}`);
	}
	if (stat.size > MAX_HANDOFF_LOAD_BYTES) {
		throw new HandoffStorageError(
			`交接单文件过大（${stat.size} 字节，上限 ${MAX_HANDOFF_LOAD_BYTES} 字节），已拒绝注入上下文：${target.relPath}`,
		);
	}
	const content = fs.readFileSync(target.absPath, "utf8");
	if (content.includes("\u0000")) {
		throw new HandoffStorageError(`检测到二进制内容，已拒绝加载非文本交接单：${target.relPath}`);
	}
	if (!content.trim()) {
		throw new HandoffStorageError(`交接单文件仅包含空白字符：${target.relPath}`);
	}
	return {
		...target,
		content,
		bytes: stat.size,
	};
}
