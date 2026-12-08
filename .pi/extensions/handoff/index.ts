import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { extractHandoffSnapshot } from "./extractor.ts";
import { buildCarryOverContextMessage, formatHandoffMarkdown, formatHandoffPreviewCard } from "./formatter.ts";
import { DEFAULT_HANDOFF_REL_PATH, HandoffStorageError, readHandoffMarkdown, writeHandoffMarkdown } from "./storage.ts";

export type HandoffSubcommand = "status" | "save" | "load" | "new" | "clear" | "help" | "unknown";

export interface ParsedHandoffArgs {
	subcommand: HandoffSubcommand;
	pathArg?: string;
	force: boolean;
	rawSubcommand?: string;
}

const SUBCOMMANDS = ["status", "save", "load", "new", "clear", "help"] as const;
const HANDOFF_STATUS_KEY = "handoff";
const HANDOFF_CONTEXT_TYPE = "handoff-context";

export function parseHandoffArgs(rawArgs: string): ParsedHandoffArgs {
	const tokens = rawArgs
		.trim()
		.split(/\s+/)
		.filter((t) => t.length > 0);
	if (tokens.length === 0) {
		return { subcommand: "status", force: false };
	}

	let force = false;
	const positional: string[] = [];
	for (const token of tokens) {
		if (token === "--force" || token === "-f") {
			force = true;
		} else if (token === "--help" || token === "-h") {
			return { subcommand: "help", force: false };
		} else {
			positional.push(token);
		}
	}

	if (positional.length === 0) {
		return { subcommand: "status", force };
	}

	const sub = positional[0].toLowerCase();
	const pathArg = positional[1];

	switch (sub) {
		case "status":
		case "preview":
			return { subcommand: "status", force };
		case "save":
			return { subcommand: "save", pathArg, force };
		case "load":
		case "apply":
			return { subcommand: "load", pathArg, force };
		case "new":
			return { subcommand: "new", pathArg, force };
		case "clear":
			return { subcommand: "clear", force };
		case "help":
			return { subcommand: "help", force };
		default:
			return { subcommand: "unknown", rawSubcommand: positional[0], force };
	}
}

export function formatHandoffHelp(): string {
	return [
		"[Handoff] 结构化会话交接扩展使用说明",
		`  /handoff [status]           预览当前活动分支的用户目标、涉及文件台账、执行命令与阶段结论`,
		`  /handoff save [path.md]     将当前分支导出为脱敏 UTF-8 Markdown 交接单（默认 ${DEFAULT_HANDOFF_REL_PATH}）`,
		`  /handoff load [path.md]     读取交接单并注入当前会话上下文（不立即消耗模型轮次）`,
		`  /handoff new  [path.md]     一键保存当前会话交接单 -> 开启 /new 干净会话 -> 自动注入交接上下文`,
		`  /handoff clear              清除底部状态栏交接提示`,
		`  /handoff help               显示本帮助信息`,
	].join("\n");
}

async function resolveGitMeta(pi: ExtensionAPI, cwd: string): Promise<{ gitBranch?: string; gitHeadShort?: string }> {
	try {
		const [branchRes, headRes] = await Promise.all([
			pi.exec("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, timeout: 1500 }),
			pi.exec("git", ["rev-parse", "--short", "HEAD"], { cwd, timeout: 1500 }),
		]);
		const gitBranch = branchRes.code === 0 ? branchRes.stdout.trim() || undefined : undefined;
		const gitHeadShort = headRes.code === 0 ? headRes.stdout.trim() || undefined : undefined;
		return { gitBranch, gitHeadShort };
	} catch {
		return {};
	}
}

function syncLoadedBadgeFromSession(ctx: ExtensionContext): void {
	if (!ctx.hasUI) return;
	const branch = ctx.sessionManager.getBranch();
	for (let i = branch.length - 1; i >= 0; i--) {
		const entry = branch[i];
		if (entry.type === "custom_message" && entry.customType === HANDOFF_CONTEXT_TYPE) {
			const details = entry.details as { relPath?: unknown } | undefined;
			const relPath = typeof details?.relPath === "string" ? details.relPath : DEFAULT_HANDOFF_REL_PATH;
			ctx.ui.setStatus(HANDOFF_STATUS_KEY, `Handoff loaded: ${relPath}`);
			return;
		}
	}
}

export default function handoffExtension(pi: ExtensionAPI): void {
	pi.on("session_start", (_event, ctx) => {
		syncLoadedBadgeFromSession(ctx);
	});

	pi.on("session_tree", (_event, ctx) => {
		syncLoadedBadgeFromSession(ctx);
	});

	pi.registerCommand("handoff", {
		description: "盘点当前分支工作足迹、导出脱敏 Markdown 交接单，或在新会话中一键载入续接",
		getArgumentCompletions: (argumentPrefix: string) => {
			if (/\s/.test(argumentPrefix)) return null;
			const trimmed = argumentPrefix.toLowerCase();
			if ((SUBCOMMANDS as readonly string[]).includes(trimmed)) return null;
			const matches = SUBCOMMANDS.filter((sub) => sub.startsWith(trimmed)).map((sub) => ({
				value: sub,
				label: sub,
			}));
			return matches.length > 0 ? matches : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const parsed = parseHandoffArgs(args);

			if (parsed.subcommand === "help") {
				ctx.ui.notify(formatHandoffHelp(), "info");
				return;
			}

			if (parsed.subcommand === "unknown") {
				ctx.ui.notify(
					`未知子命令 "/handoff ${parsed.rawSubcommand ?? ""}"。支持：status | save | load | new | clear | help（输入 /handoff help 查看详情）`,
					"error",
				);
				return;
			}

			if (parsed.subcommand === "clear") {
				ctx.ui.setStatus(HANDOFF_STATUS_KEY, undefined);
				ctx.ui.notify("已清除状态栏 Handoff 标记。", "info");
				return;
			}

			try {
				if (parsed.subcommand === "load") {
					const loaded = readHandoffMarkdown(ctx.cwd, parsed.pathArg);
					const contextBody = buildCarryOverContextMessage(loaded.content, loaded.relPath);
					pi.sendMessage(
						{
							customType: HANDOFF_CONTEXT_TYPE,
							content: contextBody,
							display: true,
							details: { relPath: loaded.relPath, bytes: loaded.bytes },
						},
						{ triggerTurn: false },
					);
					ctx.ui.setStatus(HANDOFF_STATUS_KEY, `Handoff loaded: ${loaded.relPath}`);
					ctx.ui.notify(`已加载会话交接单：${loaded.relPath}（${loaded.bytes} 字节，已注入当前会话上下文）`, "info");
					return;
				}

				// status / save / new all inspect the current active branch
				const branchEntries = ctx.sessionManager.getBranch();
				const gitMeta = await resolveGitMeta(pi, ctx.cwd);
				const modelDisplay = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined;
				const snapshot = extractHandoffSnapshot(branchEntries, {
					cwd: ctx.cwd,
					sessionId: ctx.sessionManager.getSessionId(),
					sessionName: ctx.sessionManager.getSessionName(),
					gitBranch: gitMeta.gitBranch,
					gitHeadShort: gitMeta.gitHeadShort,
					modelDisplay,
				});

				const isEmptyConversation = snapshot.stats.userTurns === 0 && snapshot.stats.assistantTurns === 0;

				if (parsed.subcommand === "status") {
					ctx.ui.setStatus(
						HANDOFF_STATUS_KEY,
						`Handoff: ${snapshot.touchedFiles.length} files · ${snapshot.commands.length} cmds`,
					);
					if (isEmptyConversation) {
						ctx.ui.notify(
							"[Handoff] 当前会话尚无对话或工具调用记录（0 files · 0 cmds）。可先开展任务或用 /handoff load 载入已有交接单。",
							"info",
						);
					} else {
						ctx.ui.notify(formatHandoffPreviewCard(snapshot), "info");
					}
					return;
				}

				if (parsed.subcommand === "save") {
					if (isEmptyConversation && !parsed.force) {
						ctx.ui.notify(
							"当前会话尚无有效对话记录，未写入空交接单（如需强制导出空模板，请使用 /handoff save [path] --force）。",
							"warning",
						);
						return;
					}
					const markdown = formatHandoffMarkdown(snapshot);
					const saved = writeHandoffMarkdown(ctx.cwd, markdown, parsed.pathArg);
					ctx.ui.setStatus(
						HANDOFF_STATUS_KEY,
						`Handoff saved: ${saved.relPath} (${snapshot.touchedFiles.length} files)`,
					);
					ctx.ui.notify(
						`${formatHandoffPreviewCard(snapshot, saved.relPath)}\n- **落盘文件**：\`${saved.relPath}\`（${saved.bytes} 字节，UTF-8 Markdown）`,
						"info",
					);
					return;
				}

				if (parsed.subcommand === "new") {
					if (isEmptyConversation && !parsed.force) {
						ctx.ui.notify(
							"当前会话尚无有效对话记录，无需交接切换（可直接执行 /new，或使用 /handoff load 载入既有交接单）。",
							"warning",
						);
						return;
					}
					const markdown = formatHandoffMarkdown(snapshot);
					const saved = writeHandoffMarkdown(ctx.cwd, markdown, parsed.pathArg);
					const contextBody = buildCarryOverContextMessage(markdown, saved.relPath);
					const parentSession = ctx.sessionManager.getSessionFile();

					const result = await ctx.newSession({
						parentSession,
						withSession: async (nextCtx) => {
							await nextCtx.sendMessage(
								{
									customType: HANDOFF_CONTEXT_TYPE,
									content: contextBody,
									display: true,
									details: { relPath: saved.relPath, bytes: saved.bytes, fromSessionId: snapshot.sessionId },
								},
								{ triggerTurn: false },
							);
							nextCtx.ui.setStatus(HANDOFF_STATUS_KEY, `Handoff loaded: ${saved.relPath}`);
							nextCtx.ui.notify(`已归档上一会话交接单至 ${saved.relPath} 并自动注入当前新会话上下文。`, "info");
						},
					});

					if (result.cancelled) {
						ctx.ui.notify(`交接单已保存至 ${saved.relPath}，但新建会话操作已被取消。`, "warning");
					}
					return;
				}
			} catch (error) {
				const msg =
					error instanceof HandoffStorageError
						? error.message
						: `Handoff 执行失败：${error instanceof Error ? error.message : String(error)}`;
				ctx.ui.notify(msg, "error");
			}
		},
	});
}
