import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import {
	checkHasGitRepo,
	collectGitDiff,
	createReviewVersion,
	listSuggestedFiles,
	readWorkspaceFile,
} from "./collector.ts";
import { compileStructuredFeedback, exportReviewSnapshotMarkdown, formatPrReviewSummary } from "./compiler.ts";
import type { AnnotationSeverity, ChecklistStatus, ReviewMode, ReviewSessionState } from "./types.ts";
import { renderWorkbenchHtml } from "./ui.ts";

export interface ReviewServerCallbacks {
	cwd: string;
	getLatestAssistantReply: () => string | null;
	getModelLabel?: () => string | undefined;
	onSubmitFeedback: (compiledPrompt: string, state: ReviewSessionState) => Promise<void> | void;
	onInlineAsk?: (quote: string, question: string, fullContent: string) => Promise<string>;
	demoMode?: boolean;
}

interface CachedTargetState {
	state: ReviewSessionState;
	nextAnnotationSeq: number;
}

export class ReviewServer {
	private server: http.Server | null = null;
	private sseClients = new Set<http.ServerResponse>();
	private token = crypto.randomBytes(16).toString("hex");
	private port = 0;
	private state: ReviewSessionState;
	private callbacks: ReviewServerCallbacks;
	private nextAnnotationSeq = 1;
	private targetCache = new Map<string, CachedTargetState>();
	private pendingRevisionTarget: { mode: ReviewMode; targetPath?: string } | null = null;

	constructor(callbacks: ReviewServerCallbacks) {
		this.callbacks = callbacks;
		this.state = {
			mode: "last",
			title: "AI 最新回复",
			workspaceName: path.basename(callbacks.cwd) || callbacks.cwd,
			modelLabel: callbacks.getModelLabel?.(),
			agentBusy: false,
			agentStatusText: "",
			versions: [],
			currentVersion: 1,
			annotations: [],
			verificationList: [],
			readOutlineIds: [],
			availableFiles: listSuggestedFiles(callbacks.cwd),
			hasGitRepo: checkHasGitRepo(callbacks.cwd),
		};
	}

	private cacheKey(mode: ReviewMode, targetPath?: string): string {
		return mode === "file" ? `file:${targetPath || ""}` : mode;
	}

	private saveCurrentToCache(): void {
		if (this.state.versions.length === 0) return;
		const key = this.cacheKey(this.state.mode, this.state.targetPath);
		this.targetCache.set(key, {
			state: structuredClone(this.state),
			nextAnnotationSeq: this.nextAnnotationSeq,
		});
	}

	public getState(): ReviewSessionState {
		return this.state;
	}

	public getUrl(): string {
		return `http://127.0.0.1:${this.port}/?token=${this.token}`;
	}

	public getToken(): string {
		return this.token;
	}

	public getPort(): number {
		return this.port;
	}

	public isRunning(): boolean {
		return this.server !== null;
	}

	public loadTarget(mode: ReviewMode, filePath?: string, forceReset = false): ReviewSessionState {
		this.saveCurrentToCache();

		const availableFiles = listSuggestedFiles(this.callbacks.cwd);
		const hasGitRepo = checkHasGitRepo(this.callbacks.cwd);
		const modelLabel = this.callbacks.getModelLabel?.();

		let resolvedPath: string | undefined;
		if (mode === "file") {
			const target = filePath || availableFiles[0];
			if (!target) {
				throw new Error("当前工作区没有可供审阅的文本文件。");
			}
			const fileCheck = readWorkspaceFile(this.callbacks.cwd, target);
			resolvedPath = fileCheck.relPath;
		}

		const key = this.cacheKey(mode, resolvedPath);
		const cached = !forceReset ? this.targetCache.get(key) : undefined;
		if (cached) {
			this.state = structuredClone(cached.state);
			this.state.availableFiles = availableFiles;
			this.state.hasGitRepo = hasGitRepo;
			this.state.modelLabel = modelLabel;
			this.nextAnnotationSeq = cached.nextAnnotationSeq;

			// Refresh diff content if workspace git diff changed while away
			if (mode === "diff") {
				const diffRes = collectGitDiff(this.callbacks.cwd);
				const latest = this.state.versions[this.state.versions.length - 1];
				if (latest && latest.content !== diffRes.content) {
					this.state.title = diffRes.hasChanges ? `Git Diff（${diffRes.fileCount} 个文件）` : "Git Diff";
					const nextNum = latest.version + 1;
					this.state.versions.push(
						createReviewVersion({
							version: nextNum,
							label: `V${nextNum}`,
							content: diffRes.content,
							mode: "diff",
							prevContent: latest.content,
						}),
					);
					this.state.currentVersion = nextNum;
				}
			}

			this.broadcastState();
			return this.state;
		}

		let content = "";
		let title = "";

		if (mode === "last") {
			title = "AI 最新回复";
			const reply = this.callbacks.getLatestAssistantReply();
			content = reply ?? "";
		} else if (mode === "diff") {
			const diffRes = collectGitDiff(this.callbacks.cwd);
			title = diffRes.hasChanges ? `Git Diff（${diffRes.fileCount} 个文件）` : "Git Diff";
			content = diffRes.content;
		} else if (resolvedPath) {
			const fileRes = readWorkspaceFile(this.callbacks.cwd, resolvedPath);
			title = resolvedPath;
			content = fileRes.content;
		}

		this.nextAnnotationSeq = 1;
		const v1 = createReviewVersion({
			version: 1,
			label: "V1",
			content,
			mode,
			sourcePath: resolvedPath,
		});

		this.state = {
			mode,
			title,
			targetPath: resolvedPath,
			workspaceName: path.basename(this.callbacks.cwd) || this.callbacks.cwd,
			modelLabel,
			agentBusy: false,
			agentStatusText: "",
			versions: [v1],
			currentVersion: 1,
			annotations: [],
			verificationList: [],
			readOutlineIds: [],
			availableFiles,
			hasGitRepo,
		};

		this.saveCurrentToCache();
		this.broadcastState();
		return this.state;
	}

	public setAgentBusy(busy: boolean, statusText = ""): void {
		this.state.agentBusy = busy;
		this.state.agentStatusText = statusText;
		this.broadcastState();
	}

	public pushNextVersionFromRuntime(): boolean {
		const target = this.pendingRevisionTarget ?? { mode: this.state.mode, targetPath: this.state.targetPath };
		this.pendingRevisionTarget = null;

		const isCurrentTarget =
			target.mode === this.state.mode && (target.targetPath ?? "") === (this.state.targetPath ?? "");

		const targetKey = this.cacheKey(target.mode, target.targetPath);
		const targetState = isCurrentTarget ? this.state : this.targetCache.get(targetKey)?.state;
		if (!targetState) {
			this.setAgentBusy(false, "");
			return false;
		}

		const prev = targetState.versions[targetState.versions.length - 1];
		let nextContent = "";

		if (target.mode === "last") {
			nextContent = this.callbacks.getLatestAssistantReply() ?? "";
		} else if (target.mode === "diff") {
			nextContent = collectGitDiff(this.callbacks.cwd).content;
		} else if (target.targetPath) {
			try {
				nextContent = readWorkspaceFile(this.callbacks.cwd, target.targetPath).content;
			} catch {
				this.setAgentBusy(false, "");
				return false;
			}
		}

		if (!nextContent || (prev && prev.content === nextContent)) {
			targetState.agentBusy = false;
			targetState.agentStatusText = "";
			if (isCurrentTarget) {
				this.broadcastState();
			} else {
				this.setAgentBusy(false, "");
			}
			return false;
		}

		const nextNum = (prev?.version ?? 0) + 1;
		const nextVer = createReviewVersion({
			version: nextNum,
			label: `V${nextNum}`,
			content: nextContent,
			mode: target.mode,
			sourcePath: target.targetPath,
			prevContent: prev?.content,
		});

		targetState.versions.push(nextVer);
		targetState.currentVersion = nextNum;
		targetState.agentBusy = false;
		targetState.agentStatusText = "";

		if (isCurrentTarget) {
			this.saveCurrentToCache();
			this.broadcastState();
		} else {
			const cached = this.targetCache.get(targetKey);
			if (cached) {
				cached.state = structuredClone(targetState);
			}
			this.setAgentBusy(false, "");
		}
		return true;
	}

	public async start(): Promise<string> {
		if (this.server) return this.getUrl();

		this.server = http.createServer((req, res) => {
			void this.handleRequest(req, res);
		});

		await new Promise<void>((resolve, reject) => {
			this.server!.once("error", reject);
			this.server!.listen(0, "127.0.0.1", () => {
				const addr = this.server!.address();
				if (addr && typeof addr === "object") {
					this.port = addr.port;
				}
				resolve();
			});
		});

		return this.getUrl();
	}

	public async stop(): Promise<void> {
		for (const client of this.sseClients) {
			try {
				client.end();
			} catch {
				// ignore
			}
		}
		this.sseClients.clear();
		if (this.server) {
			const srv = this.server;
			this.server = null;
			await new Promise<void>((resolve) => srv.close(() => resolve()));
		}
	}

	private buildCompiledPreview(generalNote?: string): string {
		const hasActive =
			this.state.annotations.length > 0 ||
			this.state.verificationList.some((v) => v.status === "reopen") ||
			Boolean(generalNote?.trim());
		if (!hasActive) return "";
		return compileStructuredFeedback({
			mode: this.state.mode,
			title: this.state.title,
			targetPath: this.state.targetPath,
			currentVersion: this.state.currentVersion,
			annotations: this.state.annotations,
			reopenedItems: this.state.verificationList,
			generalNote,
		});
	}

	private broadcastState(): void {
		const payload = JSON.stringify({
			state: this.state,
			compiledPreview: this.buildCompiledPreview(),
		});
		const chunk = `event: state\ndata: ${payload}\n\n`;
		for (const client of this.sseClients) {
			try {
				client.write(chunk);
			} catch {
				this.sseClients.delete(client);
			}
		}
	}

	private checkAuth(req: http.IncomingMessage, url: URL): boolean {
		const queryToken = url.searchParams.get("token");
		const headerToken = req.headers["x-review-token"];
		return queryToken === this.token || headerToken === this.token;
	}

	private readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
		return new Promise((resolve, reject) => {
			const chunks: Buffer[] = [];
			let total = 0;
			req.on("data", (chunk: Buffer) => {
				total += chunk.length;
				if (total > 512 * 1024) {
					reject(new Error("请求体过大"));
					req.destroy();
					return;
				}
				chunks.push(chunk);
			});
			req.on("end", () => {
				try {
					const raw = Buffer.concat(chunks).toString("utf8").trim();
					resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
				} catch {
					reject(new Error("无效的 JSON 请求体"));
				}
			});
			req.on("error", reject);
		});
	}

	private sendJson(res: http.ServerResponse, status: number, data: unknown): void {
		const body = JSON.stringify(data);
		res.writeHead(status, {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
		});
		res.end(body);
	}

	private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
		const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 80}`);

		if (!this.checkAuth(req, url)) {
			this.sendJson(res, 401, { error: "Unauthorized: missing or invalid review token." });
			return;
		}

		if (req.method === "GET" && url.pathname === "/") {
			const html = renderWorkbenchHtml(this.token, Boolean(this.callbacks.demoMode));
			res.writeHead(200, {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-store",
			});
			res.end(html);
			return;
		}

		if (req.method === "GET" && url.pathname === "/api/state") {
			this.sendJson(res, 200, {
				state: this.state,
				compiledPreview: this.buildCompiledPreview(),
			});
			return;
		}

		if (req.method === "GET" && url.pathname === "/api/pr-summary") {
			this.sendJson(res, 200, { summary: formatPrReviewSummary(this.state) });
			return;
		}

		if (req.method === "GET" && url.pathname === "/api/events") {
			res.writeHead(200, {
				"Content-Type": "text/event-stream; charset=utf-8",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			});
			res.write(": connected\n\n");
			this.sseClients.add(res);
			req.on("close", () => {
				this.sseClients.delete(res);
			});
			return;
		}

		try {
			if (req.method === "POST" && url.pathname === "/api/annotations") {
				const body = await this.readJsonBody(req);
				const action = String(body.action || "");

				if (action === "add") {
					const severity = (["must", "suggest", "keep"].includes(String(body.severity))
						? String(body.severity)
						: "must") as AnnotationSeverity;
					const quote = String(body.quote || "").trim();
					const comment = String(body.comment || "").trim();
					if (!comment) {
						this.sendJson(res, 400, { error: "批注内容不能为空。" });
						return;
					}
					this.state.annotations.push({
						id: crypto.randomUUID(),
						index: this.nextAnnotationSeq++,
						version: this.state.currentVersion,
						severity,
						quote: quote || "（整行选区）",
						comment,
						lineStart: typeof body.lineStart === "number" ? body.lineStart : undefined,
						lineEnd: typeof body.lineEnd === "number" ? body.lineEnd : undefined,
						filePath: typeof body.filePath === "string" ? body.filePath : this.state.targetPath,
						createdAt: new Date().toISOString(),
					});
				} else if (action === "edit") {
					const { id, severity } = body;
					const comment = typeof body.comment === "string" ? body.comment.trim() : "";
					if (!comment) {
						this.sendJson(res, 400, { error: "批注内容不能为空。" });
						return;
					}
					if (severity !== "must" && severity !== "suggest" && severity !== "keep") {
						this.sendJson(res, 400, { error: "无效的批注严重度。" });
						return;
					}
					const annotation = this.state.annotations.find((a) => a.id === id);
					if (!annotation) {
						this.sendJson(res, 404, { error: "找不到要编辑的批注。" });
						return;
					}
					annotation.comment = comment;
					annotation.severity = severity;
				} else if (action === "delete") {
					const id = String(body.id || "");
					this.state.annotations = this.state.annotations.filter((a) => a.id !== id);
				} else if (action === "verify") {
					const id = String(body.id || "");
					const status = (["pending", "verified", "reopen"].includes(String(body.status))
						? String(body.status)
						: "pending") as ChecklistStatus;
					const item = this.state.verificationList.find((v) => v.id === id);
					if (item) {
						item.status = status;
						if (typeof body.reopenNote === "string") {
							item.reopenNote = body.reopenNote;
						}
					}
				} else if (action === "toggleRead") {
					const outlineId = String(body.outlineId || "");
					if (outlineId) {
						if (this.state.readOutlineIds.includes(outlineId)) {
							this.state.readOutlineIds = this.state.readOutlineIds.filter((id) => id !== outlineId);
						} else {
							this.state.readOutlineIds.push(outlineId);
						}
					}
				}

				this.saveCurrentToCache();
				this.broadcastState();
				this.sendJson(res, 200, {
					state: this.state,
					compiledPreview: this.buildCompiledPreview(),
				});
				return;
			}

			if (req.method === "POST" && url.pathname === "/api/switch") {
				const body = await this.readJsonBody(req);
				const mode = (["last", "diff", "file"].includes(String(body.mode))
					? String(body.mode)
					: "last") as ReviewMode;
				const filePath = typeof body.filePath === "string" ? body.filePath : undefined;
				this.loadTarget(mode, filePath);
				this.sendJson(res, 200, {
					state: this.state,
					compiledPreview: this.buildCompiledPreview(),
				});
				return;
			}

			if (req.method === "POST" && url.pathname === "/api/ask") {
				const body = await this.readJsonBody(req);
				const quote = String(body.quote || "").trim();
				const question = String(body.question || "").trim();
				if (!question) {
					this.sendJson(res, 400, { error: "提问内容不能为空。" });
					return;
				}
				const currentVer =
					this.state.versions.find((v) => v.version === this.state.currentVersion) ??
					this.state.versions[this.state.versions.length - 1];
				if (!this.callbacks.onInlineAsk) {
					this.sendJson(res, 200, {
						answer: "当前未连接在线模型，你可以直接转为修改批注发回主会话。",
					});
					return;
				}
				const answer = await this.callbacks.onInlineAsk(quote, question, currentVer?.content || "");
				this.sendJson(res, 200, { answer });
				return;
			}

			if (req.method === "POST" && url.pathname === "/api/submit") {
				const body = await this.readJsonBody(req);
				const generalNote = typeof body.generalNote === "string" ? body.generalNote : undefined;
				const compiled = this.buildCompiledPreview(generalNote);
				if (!compiled) {
					this.sendJson(res, 400, { error: "请先添加至少一条批注，或填写总体说明。" });
					return;
				}

				const prevAnnotations = structuredClone(this.state.annotations);
				const prevVerification = structuredClone(this.state.verificationList);
				const prevStatus = this.state.agentStatusText;

				const carriedAnnotations = [
					...this.state.verificationList.filter((v) => v.status === "reopen").map((v) => v.annotation),
					...this.state.annotations,
				];
				this.state.verificationList = carriedAnnotations.map((ann) => ({
					id: crypto.randomUUID(),
					fromVersion: this.state.currentVersion,
					annotation: ann,
					status: "pending",
				}));
				this.state.annotations = [];
				this.state.agentBusy = true;
				this.state.agentStatusText = "修订中…";
				this.pendingRevisionTarget = { mode: this.state.mode, targetPath: this.state.targetPath };
				this.saveCurrentToCache();
				this.broadcastState();

				try {
					await this.callbacks.onSubmitFeedback(compiled, this.state);
				} catch (submitErr) {
					this.state.annotations = prevAnnotations;
					this.state.verificationList = prevVerification;
					this.state.agentBusy = false;
					this.state.agentStatusText = prevStatus;
					this.pendingRevisionTarget = null;
					this.saveCurrentToCache();
					this.broadcastState();
					throw submitErr;
				}

				this.sendJson(res, 200, {
					state: this.state,
					compiledPreview: this.buildCompiledPreview(),
				});
				return;
			}

			if (req.method === "POST" && url.pathname === "/api/export") {
				const exported = exportReviewSnapshotMarkdown(this.callbacks.cwd, this.state);
				this.state.lastExportPath = exported.relPath;
				this.saveCurrentToCache();
				this.broadcastState();
				this.sendJson(res, 200, exported);
				return;
			}

			this.sendJson(res, 404, { error: "Not Found" });
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			this.sendJson(res, 400, { error: message });
		}
	}
}
