import { spawn } from "node:child_process";
import { uuidv7 } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { extractLatestAssistantReply } from "./collector.ts";
import { ReviewServer } from "./server.ts";
import type { ReviewMode } from "./types.ts";

const STATUS_KEY = "review-surface";
const SUBCOMMANDS = ["last", "diff", "file", "status", "close", "help"] as const;

function openInBrowser(url: string): boolean {
	try {
		if (process.platform === "darwin") {
			const child = spawn("open", [url], { detached: true, stdio: "ignore" });
			child.unref();
			return true;
		}
		if (process.platform === "win32") {
			const child = spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" });
			child.unref();
			return true;
		}
		const child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
		child.unref();
		return true;
	} catch {
		return false;
	}
}

function buildHelpText(): string {
	return [
		"Pi HTML 交互审阅台（/review）用法：",
		"  /review                  智能打开审阅台（有 AI 回复优先审阅最新回复，否则审阅 Git Diff）",
		"  /review last             在浏览器中批注 AI 的最新一条回复（支持 V1→V2 自动对比与核销）",
		"  /review diff             在浏览器中逐行审阅当前工作区未提交的 Git Diff",
		"  /review file <相对路径>   在浏览器中审阅并批注指定工作区文件（如 docs/06-feature-proposal.md）",
		"  /review status           查看当前本地审阅台地址与版本状态",
		"  /review close            关闭本地审阅台服务",
		"  /review help             显示本帮助信息",
	].join("\n");
}

export default function reviewExtension(pi: ExtensionAPI) {
	let server: ReviewServer | null = null;
	let latestCtx: ExtensionContext | null = null;
	let waitingForRevision = false;

	const syncFooter = (ctx: ExtensionContext | null) => {
		if (!ctx || !ctx.hasUI) return;
		if (!server || !server.isRunning()) {
			ctx.ui.setStatus(STATUS_KEY, undefined);
			return;
		}
		const st = server.getState();
		const pendingCount = st.verificationList.filter((v) => v.status === "pending").length;
		const badge = st.agentBusy
			? `Review: 修订中 (V${st.currentVersion})`
			: pendingCount > 0
				? `Review: V${st.currentVersion} · 待核销 ${pendingCount} 项`
				: `Review: V${st.currentVersion} · :${server.getPort()}`;
		ctx.ui.setStatus(STATUS_KEY, badge);
	};

	const ensureServer = async (ctx: ExtensionContext): Promise<ReviewServer> => {
		latestCtx = ctx;
		if (server && server.isRunning()) {
			return server;
		}

		server = new ReviewServer({
			cwd: ctx.cwd,
			getLatestAssistantReply: () => {
				const active = latestCtx ?? ctx;
				const branch = active.sessionManager.getBranch();
				return extractLatestAssistantReply(branch as Array<{ type?: string; message?: { role?: string; content?: unknown } }>);
			},
			getModelLabel: () => {
				const active = latestCtx ?? ctx;
				return active.model ? `${active.model.provider}/${active.model.id}` : undefined;
			},
			onSubmitFeedback: async (compiledPrompt) => {
				waitingForRevision = true;
				const active = latestCtx ?? ctx;
				syncFooter(active);
				if (active.hasUI) {
					active.ui.notify("已收到浏览器审阅台的结构化批注，Pi 开始修订…", "info");
				}
				if (active.isIdle()) {
					pi.sendUserMessage(compiledPrompt);
				} else {
					pi.sendUserMessage(compiledPrompt, { deliverAs: "followUp" });
				}
			},
			onInlineAsk: async (quote, question, fullContent) => {
				const active = latestCtx ?? ctx;
				if (!active.model || !active.modelRegistry.hasConfiguredAuth(active.model)) {
					return "当前 Pi 未配置在线模型鉴权，暂时无法行内追问；你可以直接点击「转为修改批注」发回主会话。";
				}
				const snippetContext = fullContent.slice(0, 6000);
				const prompt = [
					"你正在协助用户审阅一段内容。请用简洁清晰的中文直接回答用户针对选区的疑问（控制在 3-6 句话以内，不要改写全文）。",
					"",
					"【用户选中的原文】",
					quote || "（未提供选区）",
					"",
					"【用户的疑问】",
					question,
					"",
					"【完整上下文参考（截断前 6000 字）】",
					snippetContext,
				].join("\n");

				const response = await active.modelRegistry.complete(
					active.model,
					{
						messages: [
							{
								role: "user",
								content: [{ type: "text", text: prompt }],
								timestamp: Date.now(),
							},
						],
					},
					{
						reasoningEffort: "low",
						cacheRetention: "none",
						sessionId: uuidv7(),
					},
				);

				const answer = response.content
					.filter((c): c is { type: "text"; text: string } => c.type === "text")
					.map((c) => c.text)
					.join("\n")
					.trim();

				return answer || "模型未返回文本解释。";
			},
		});

		await server.start();
		syncFooter(ctx);
		return server;
	};

	pi.on("session_start", (_event, ctx) => {
		latestCtx = ctx;
		syncFooter(ctx);
	});

	pi.on("agent_start", (_event, ctx) => {
		latestCtx = ctx;
		if (server && server.isRunning() && waitingForRevision) {
			server.setAgentBusy(true, "Pi 正在按你的批注修订中…");
			syncFooter(ctx);
		}
	});

	pi.on("agent_end", (_event, ctx) => {
		latestCtx = ctx;
		if (!server || !server.isRunning()) return;
		if (waitingForRevision) {
			waitingForRevision = false;
			const updated = server.pushNextVersionFromRuntime();
			syncFooter(ctx);
			if (updated && ctx.hasUI) {
				const st = server.getState();
				ctx.ui.notify(
					`修订版 V${st.currentVersion} 已推送至浏览器审阅台，请对照 V${st.currentVersion - 1}→V${st.currentVersion} 核销批注。`,
					"info",
				);
			}
		}
	});

	pi.on("session_shutdown", async () => {
		if (server) {
			await server.stop();
			server = null;
		}
	});

	pi.registerCommand("review", {
		description: "打开本地 HTML 交互审阅台（划词批注 / V1→V2 核销 / 行内追问）",
		getArgumentCompletions: (prefix: string) => {
			const trimmed = prefix.trimStart();
			if (trimmed.includes(" ")) return null;
			const lower = trimmed.toLowerCase();
			if (SUBCOMMANDS.some((cmd) => cmd === lower)) return null;
			const matches = SUBCOMMANDS.filter((cmd) => cmd.startsWith(lower));
			return matches.length > 0 ? matches.map((value) => ({ value, label: value })) : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			latestCtx = ctx;
			const trimmed = args.trim();
			const [rawSub = "", ...rest] = trimmed ? trimmed.split(/\s+/) : [];
			const sub = rawSub.toLowerCase();
			const restArg = rest.join(" ").trim();

			if (sub === "help") {
				if (ctx.hasUI) ctx.ui.notify(buildHelpText(), "info");
				return;
			}

			if (sub === "close") {
				if (server && server.isRunning()) {
					await server.stop();
					server = null;
					waitingForRevision = false;
					syncFooter(ctx);
					if (ctx.hasUI) ctx.ui.notify("已关闭本地 HTML 审阅台服务。", "info");
				} else if (ctx.hasUI) {
					ctx.ui.notify("当前没有运行中的审阅台服务。", "warning");
				}
				return;
			}

			if (sub === "status") {
				if (server && server.isRunning()) {
					const st = server.getState();
					if (ctx.hasUI) {
						ctx.ui.notify(
							`审阅台运行中：${server.getUrl()}（模式：${st.mode} · 当前 V${st.currentVersion} · 批注 ${st.annotations.length} 条）`,
							"info",
						);
					}
				} else if (ctx.hasUI) {
					ctx.ui.notify("审阅台尚未启动，输入 /review 即可打开。", "info");
				}
				return;
			}

			let mode: ReviewMode = "last";
			let filePath: string | undefined;

			if (sub === "diff") {
				mode = "diff";
			} else if (sub === "file") {
				mode = "file";
				filePath = restArg || undefined;
			} else if (sub === "last" || sub === "") {
				const branch = ctx.sessionManager.getBranch();
				const hasReply = Boolean(
					extractLatestAssistantReply(branch as Array<{ type?: string; message?: { role?: string; content?: unknown } }>),
				);
				mode = sub === "last" ? "last" : hasReply ? "last" : "diff";
			} else {
				// Treat bare path argument like `/review docs/06-feature-proposal.md` as file mode
				mode = "file";
				filePath = trimmed;
			}

			try {
				const srv = await ensureServer(ctx);
				srv.loadTarget(mode, filePath);
				const url = srv.getUrl();
				const opened = openInBrowser(url);
				syncFooter(ctx);
				if (ctx.hasUI) {
					ctx.ui.notify(
						opened
							? `已在浏览器打开 Pi HTML 审阅台：${url}`
							: `Pi HTML 审阅台已就绪，请手动打开：${url}`,
						"info",
					);
				}
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				if (ctx.hasUI) {
					ctx.ui.notify(`打开审阅台失败：${message}`, "error");
				}
			}
		},
	});
}
