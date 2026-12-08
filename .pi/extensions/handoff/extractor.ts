import path from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { sanitizeHandoffText } from "./redact.ts";
import type { HandoffCommandRecord, HandoffExtractOptions, HandoffFileOpKind, HandoffFileRecord, HandoffSnapshot } from "./types.ts";

const FILE_TOOL_NAMES = new Set<HandoffFileOpKind>(["read", "write", "edit"]);
const SHELL_TOOL_NAMES = new Set(["bash", "powershell"]);

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object";
}

function extractPlainText(content: unknown): string {
	if (typeof content === "string") return content.trim();
	if (!Array.isArray(content)) return "";
	const chunks: string[] = [];
	for (const block of content) {
		if (!isRecord(block)) continue;
		if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
			chunks.push(block.text.trim());
		}
	}
	return chunks.join("\n").trim();
}

function collapseOneLine(text: string, maxChars: number = 180): string {
	const clean = text.replace(/\s+/g, " ").trim();
	const chars = Array.from(clean);
	if (chars.length <= maxChars) return clean;
	return `${chars.slice(0, maxChars - 1).join("")}…`;
}

export function normalizeWorkspaceDisplayPath(rawPath: string, cwd: string, homeDir?: string): string {
	const trimmed = rawPath.trim().replace(/^@/, "");
	if (!trimmed) return "(unknown)";
	const abs = path.isAbsolute(trimmed) ? path.normalize(trimmed) : path.resolve(cwd, trimmed);
	const rel = path.relative(cwd, abs);
	if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
		return rel.split(path.sep).join("/");
	}
	if (rel === "") return ".";
	return sanitizeHandoffText(abs, homeDir);
}

/**
 * Deterministically extract a structured handoff snapshot from active session branch entries.
 * Only inspects entries along `sessionManager.getBranch()`, ignoring abandoned branches.
 */
export function extractHandoffSnapshot(
	entries: readonly SessionEntry[],
	options: HandoffExtractOptions,
): HandoffSnapshot {
	const toolResultErrors = new Map<string, boolean>();
	for (const entry of entries) {
		if (entry.type !== "message") continue;
		const msg = entry.message as unknown;
		if (!isRecord(msg)) continue;
		if (msg.role === "toolResult" && typeof msg.toolCallId === "string") {
			toolResultErrors.set(msg.toolCallId, Boolean(msg.isError));
		}
	}

	let userTurns = 0;
	let assistantTurns = 0;
	let toolCalls = 0;
	let latestModel = options.modelDisplay || "";

	const userGoals: string[] = [];
	const fileMap = new Map<string, HandoffFileRecord>();
	const commands: HandoffCommandRecord[] = [];
	const conclusions: string[] = [];

	for (const entry of entries) {
		if (entry.type === "model_change") {
			latestModel = `${entry.provider}/${entry.modelId}`;
			continue;
		}
		if (entry.type !== "message") continue;

		const msg = entry.message as unknown;
		if (!isRecord(msg) || typeof msg.role !== "string") continue;

		if (msg.role === "user") {
			const rawText = extractPlainText(msg.content);
			if (!rawText) continue;
			if (/^\/handoff(?:\s|$)/.test(rawText)) continue;
			userTurns++;
			const sanitized = collapseOneLine(sanitizeHandoffText(rawText, options.homeDir), 160);
			if (sanitized && !userGoals.includes(sanitized)) {
				userGoals.push(sanitized);
			}
			continue;
		}

		if (msg.role === "bashExecution") {
			const cmdText = typeof msg.command === "string" ? msg.command.trim() : "";
			if (cmdText) {
				const exitCode = typeof msg.exitCode === "number" ? msg.exitCode : 0;
				commands.push({
					command: collapseOneLine(sanitizeHandoffText(cmdText, options.homeDir), 140),
					source: "user_bash",
					isError: exitCode !== 0 || Boolean(msg.cancelled),
				});
			}
			continue;
		}

		if (msg.role === "assistant") {
			assistantTurns++;
			if (!latestModel && typeof msg.model === "string") {
				const providerPrefix = typeof msg.provider === "string" ? `${msg.provider}/` : "";
				latestModel = `${providerPrefix}${msg.model}`;
			}

			const content = Array.isArray(msg.content) ? msg.content : [];
			const textBlocks: string[] = [];

			for (const block of content) {
				if (!isRecord(block) || typeof block.type !== "string") continue;
				if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
					textBlocks.push(block.text.trim());
					continue;
				}
				if (block.type === "toolCall" && typeof block.name === "string") {
					toolCalls++;
					const callId = typeof block.id === "string" ? block.id : "";
					const isError = callId ? Boolean(toolResultErrors.get(callId)) : false;
					const args = isRecord(block.arguments) ? block.arguments : {};

					if (FILE_TOOL_NAMES.has(block.name as HandoffFileOpKind)) {
						const op = block.name as HandoffFileOpKind;
						const rawPath =
							typeof args.path === "string"
								? args.path
								: typeof args.file_path === "string"
									? args.file_path
									: "";
						if (rawPath) {
							const normPath = normalizeWorkspaceDisplayPath(rawPath, options.cwd, options.homeDir);
							let rec = fileMap.get(normPath);
							if (!rec) {
								rec = {
									path: normPath,
									counts: { read: 0, write: 0, edit: 0 },
									hasError: false,
									lastOp: op,
								};
								fileMap.set(normPath, rec);
							}
							rec.counts[op]++;
							rec.lastOp = op;
							if (isError) rec.hasError = true;
						}
					} else if (SHELL_TOOL_NAMES.has(block.name)) {
						const cmdStr = typeof args.command === "string" ? args.command.trim() : "";
						if (cmdStr) {
							commands.push({
								command: collapseOneLine(sanitizeHandoffText(cmdStr, options.homeDir), 140),
								source: "tool",
								isError,
							});
						}
					}
				}
			}

			const stopReason = typeof msg.stopReason === "string" ? msg.stopReason : "";
			if (textBlocks.length > 0 && stopReason !== "aborted" && stopReason !== "error") {
				const combined = collapseOneLine(sanitizeHandoffText(textBlocks.join(" "), options.homeDir), 220);
				if (combined) {
					conclusions.push(combined);
				}
			}
		}
	}

	return {
		sessionId: options.sessionId || "ephemeral",
		sessionName: options.sessionName ? sanitizeHandoffText(options.sessionName, options.homeDir) : undefined,
		cwdDisplay: sanitizeHandoffText(options.cwd, options.homeDir),
		gitBranch: options.gitBranch,
		gitHeadShort: options.gitHeadShort,
		modelDisplay: latestModel || "unconfigured",
		generatedAt: (options.now ?? new Date()).toISOString(),
		stats: {
			userTurns,
			assistantTurns,
			toolCalls,
			branchEntries: entries.length,
		},
		userGoals: userGoals.slice(-6),
		touchedFiles: Array.from(fileMap.values()),
		commands: commands.slice(-10),
		latestConclusions: conclusions.slice(-4),
	};
}
