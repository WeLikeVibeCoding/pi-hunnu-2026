import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	buildOutline,
	collectGitDiff,
	computeLineDiff,
	extractLatestAssistantReply,
	readWorkspaceFile,
	resolveSafeWorkspacePath,
} from "./collector.ts";
import { compileStructuredFeedback, exportReviewSnapshotMarkdown } from "./compiler.ts";
import { ReviewServer } from "./server.ts";

describe("Pi HTML Review Surface (Core Smoke Tests)", () => {
	const servers: ReviewServer[] = [];

	afterEach(async () => {
		while (servers.length > 0) {
			const srv = servers.pop();
			if (srv) await srv.stop();
		}
	});

	it("extracts latest assistant reply, outlines, and V1 -> V2 line diff", () => {
		const reply = extractLatestAssistantReply([
			{ type: "message", message: { role: "user", content: "hello" } },
			{
				type: "message",
				message: { role: "assistant", content: [{ type: "text", text: "# 方案 V1\n\n## 目标\n完成审阅台" }] },
			},
		]);
		expect(reply).toContain("# 方案 V1");
		expect(buildOutline(reply!, "last").map((o) => o.label)).toEqual(["方案 V1", "目标"]);

		const diff = computeLineDiff("line1\nold line\nline3", "line1\nnew line\nextra line\nline3");
		expect(diff.added).toBe(2);
		expect(diff.removed).toBe(1);
	});

	it("compiles prioritized structured feedback with sequential numbering", () => {
		const prompt = compileStructuredFeedback({
			mode: "last",
			title: "AI 最新回复",
			currentVersion: 1,
			annotations: [
				{
					id: "a1",
					index: 1,
					version: 1,
					severity: "keep",
					quote: "保留暖纸排版",
					comment: "整体风格不要改",
					lineStart: 12,
					createdAt: new Date().toISOString(),
				},
				{
					id: "a2",
					index: 2,
					version: 1,
					severity: "must",
					quote: "使用轮询拉取状态",
					comment: "改为 SSE 实时推送",
					lineStart: 25,
					createdAt: new Date().toISOString(),
				},
			],
		});

		const idxMust = prompt.indexOf("一、必改项");
		const idxKeep = prompt.indexOf("二、保留约束");
		expect(idxMust).toBeGreaterThan(-1);
		expect(idxKeep).toBeGreaterThan(idxMust);
		expect(prompt).toContain("改为 SSE 实时推送");
	});

	it("runs local HTTP server with annotation round-trip and V2 push", async () => {
		const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-srv-"));
		let currentReply = "# 初版方案\n\n## 步骤\n1. 使用轮询";
		let submittedPrompt = "";

		try {
			const srv = new ReviewServer({
				cwd: tmpDir,
				getLatestAssistantReply: () => currentReply,
				onSubmitFeedback: (prompt) => {
					submittedPrompt = prompt;
				},
				onInlineAsk: async (quote, question) => `针对「${quote}」的解释：${question}`,
			});
			servers.push(srv);
			await srv.start();
			srv.loadTarget("last");

			const base = `http://127.0.0.1:${srv.getPort()}`;
			const token = srv.getToken();

			const addRes = await fetch(`${base}/api/annotations?token=${token}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "add",
					severity: "must",
					quote: "1. 使用轮询",
					comment: "改成 SSE 实时推送",
					lineStart: 4,
				}),
			});
			expect(addRes.status).toBe(200);

			const submitRes = await fetch(`${base}/api/submit?token=${token}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ generalNote: "请保持文档精炼" }),
			});
			expect(submitRes.status).toBe(200);
			expect(submittedPrompt).toContain("改成 SSE 实时推送");
			expect(srv.getState().verificationList).toHaveLength(1);

			currentReply = "# 修订方案 V2\n\n## 步骤\n1. 使用 SSE 实时推送";
			expect(srv.pushNextVersionFromRuntime()).toBe(true);
			expect(srv.getState().currentVersion).toBe(2);
		} finally {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});
});

describe("Pi HTML Review Surface (Boundary & Security Guards)", () => {
	it("(1) 路径越界拦截：拒绝 ../outside.txt 与工作区外绝对路径，readWorkspaceFile 对缺失文件与目录路径给出明确中文错误", () => {
		const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-path-"));
		const workspace = path.join(tmpRoot, "workspace");
		const outsideFile = path.join(tmpRoot, "outside.txt");
		try {
			fs.mkdirSync(workspace, { recursive: true });
			fs.writeFileSync(outsideFile, "工作区外部的机密内容", "utf8");
			fs.writeFileSync(path.join(workspace, "inside.txt"), "工作区内部文件", "utf8");
			const subDir = path.join(workspace, "sub");
			fs.mkdirSync(subDir, { recursive: true });

			// 工作区内正常路径可通过
			const ok = resolveSafeWorkspacePath(workspace, "inside.txt");
			expect(ok.relPath).toBe("inside.txt");

			// 相对路径越界
			expect(() => resolveSafeWorkspacePath(workspace, "../outside.txt")).toThrow(/路径越界/);
			// 多层相对路径越界
			expect(() => resolveSafeWorkspacePath(workspace, "sub/../../outside.txt")).toThrow(/路径越界/);
			// 工作区外绝对路径越界
			expect(() => resolveSafeWorkspacePath(workspace, outsideFile)).toThrow(/路径越界/);
			// 空路径
			expect(() => resolveSafeWorkspacePath(workspace, "   ")).toThrow(/不能为空/);

			// readWorkspaceFile 同样拦截越界
			expect(() => readWorkspaceFile(workspace, "../outside.txt")).toThrow(/路径越界/);

			// 不存在文件 -> 明确中文错误
			expect(() => readWorkspaceFile(workspace, "not-exists.txt")).toThrow(/找不到文件/);
			// 目录路径 -> 明确中文错误
			expect(() => readWorkspaceFile(workspace, "sub")).toThrow(/不是普通文件/);
		} finally {
			fs.rmSync(tmpRoot, { recursive: true, force: true });
		}
	});

	it("(2) 二进制与超大文件保护：含空字节的文件与超过 256 KB 的文件被 readWorkspaceFile 拒绝", () => {
		const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-bin-"));
		try {
			// 二进制：含 \0 空字节
			const binName = "data.bin";
			fs.writeFileSync(path.join(workspace, binName), Buffer.from([0x50, 0x4b, 0x00, 0x01, 0x02, 0x03]));

			// 超大文件：超过 256 KB 上限
			const bigName = "huge.log";
			fs.writeFileSync(path.join(workspace, bigName), "A".repeat(256 * 1024 + 1), "utf8");

			// 边界内文件仍可读（恰好 1 KB）
			const smallName = "small.txt";
			fs.writeFileSync(path.join(workspace, smallName), "x".repeat(1024), "utf8");

			expect(() => readWorkspaceFile(workspace, binName)).toThrow(/二进制/);
			expect(() => readWorkspaceFile(workspace, bigName)).toThrow(/文件过大/);
			const small = readWorkspaceFile(workspace, smallName);
			expect(small.relPath).toBe(smallName);
			expect(small.content.length).toBe(1024);
		} finally {
			fs.rmSync(workspace, { recursive: true, force: true });
		}
	});

	it("(3) 本地 HTTP 服务鉴权守卫：不带 token 或错误 token 访问 /api/state、/api/annotations、/api/submit 均返回 401", async () => {
		const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-auth-"));
		const srv = new ReviewServer({
			cwd: tmpDir,
			getLatestAssistantReply: () => "# 鉴权测试",
			onSubmitFeedback: () => {},
		});
		try {
			await srv.start();
			srv.loadTarget("last");
			const base = `http://127.0.0.1:${srv.getPort()}`;

			// 无 token
			const stateNoToken = await fetch(`${base}/api/state`);
			expect(stateNoToken.status).toBe(401);

			// 错误 token（query）
			const stateBadToken = await fetch(`${base}/api/state?token=wrong-token`);
			expect(stateBadToken.status).toBe(401);

			// 错误 token（header）
			const stateBadHeader = await fetch(`${base}/api/state`, {
				headers: { "x-review-token": "wrong-token" },
			});
			expect(stateBadHeader.status).toBe(401);

			// 错误 token POST /api/annotations
			const annRes = await fetch(`${base}/api/annotations?token=wrong-token`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "add", comment: "越权批注" }),
			});
			expect(annRes.status).toBe(401);
			expect(srv.getState().annotations).toHaveLength(0);

			// 错误 token POST /api/submit
			const submitRes = await fetch(`${base}/api/submit?token=wrong-token`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ generalNote: "越权提交" }),
			});
			expect(submitRes.status).toBe(401);

			// 正确 token（header 方式）应放行
			const okRes = await fetch(`${base}/api/state`, {
				headers: { "x-review-token": srv.getToken() },
			});
			expect(okRes.status).toBe(200);

			// 正确 token（query 方式）应放行
			const okQuery = await fetch(`${base}/api/state?token=${srv.getToken()}`);
			expect(okQuery.status).toBe(200);
		} finally {
			await srv.stop();
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});

	it("(4) 敏感信息脱敏导出：sk-*、ghp_*、Bearer Token 脱敏为 ***REDACTED***，/Users/<name> 与 C:\\Users\\<name> 脱敏为 ~", () => {
		const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-redact-"));
		try {
			const now = new Date().toISOString();
			const exported = exportReviewSnapshotMarkdown(tmpDir, {
				mode: "last",
				title: "脱敏测试",
				workspaceName: "demo",
				agentBusy: false,
				agentStatusText: "",
				versions: [
					{
						version: 1,
						createdAt: now,
						label: "V1",
						content: "body",
						outline: [],
						stats: { lines: 1, chars: 4 },
					},
				],
				currentVersion: 1,
				annotations: [
					{
						id: "x1",
						index: 1,
						version: 1,
						severity: "must",
						quote: "key sk-abcdefghijklmnop1234",
						comment: "使用 Bearer abcdefghijklmnop 令牌，路径 /Users/alice/project 与 C:\\Users\\bob\\work",
						createdAt: now,
					},
					{
						id: "x2",
						index: 2,
						version: 1,
						severity: "suggest",
						quote: "token ghp_abcdefghijklmnopqrstuvwx",
						comment: "不要在仓库里写 gh 令牌",
						createdAt: now,
					},
				],
				verificationList: [],
				readOutlineIds: [],
				availableFiles: [],
				hasGitRepo: false,
			});

			const markdown = fs.readFileSync(path.join(tmpDir, exported.relPath), "utf8");

			// sk- 密钥脱敏
			expect(markdown).not.toContain("sk-abcdefghijklmnop1234");
			expect(markdown).toContain("sk-***REDACTED***");
			// ghp_ 令牌脱敏
			expect(markdown).not.toContain("ghp_abcdefghijklmnopqrstuvwx");
			expect(markdown).toContain("***REDACTED***");
			// Bearer 令牌脱敏
			expect(markdown).not.toContain("Bearer abcdefghijklmnop");
			expect(markdown).toContain("Bearer ***REDACTED***");
			// Unix home 目录脱敏
			expect(markdown).not.toContain("/Users/alice");
			// Windows home 目录脱敏
			expect(markdown).not.toContain("C:\\Users\\bob");
			expect(markdown).toContain("~");
		} finally {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});

	it("(5) 非 Git 目录兜底与 reopen 核销优先级：非 Git 目录 collectGitDiff 安全降级，reopen 项排在必改项之前且附带 reopenNote", () => {
		const nonGitDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-nogit-"));
		try {
			// 非 Git 目录不抛错，返回安全降级结果
			const diff = collectGitDiff(nonGitDir);
			expect(diff.hasChanges).toBe(false);
			expect(diff.fileCount).toBe(0);
			expect(diff.content).toContain("不是 Git 仓库");

			// reopen 核销项优先于必改项
			const now = new Date().toISOString();
			const baseAnnotation = {
				id: "r1",
				index: 1,
				version: 1,
				severity: "must" as const,
				quote: "上轮要求删除的轮询逻辑",
				comment: "必须改成 SSE",
				createdAt: now,
			};

			const prompt = compileStructuredFeedback({
				mode: "last",
				title: "AI 最新回复",
				currentVersion: 2,
				annotations: [
					{
						id: "a1",
						index: 2,
						version: 2,
						severity: "must",
						quote: "新的必改点",
						comment: "补充错误处理",
						createdAt: now,
					},
				],
				reopenedItems: [
					{
						id: "v1",
						fromVersion: 1,
						annotation: baseAnnotation,
						status: "reopen",
						reopenNote: "上一版仍未删除轮询逻辑",
					},
				],
			});

			const idxReopen = prompt.indexOf("上轮复核未到位");
			const idxMust = prompt.indexOf("必改项");
			expect(idxReopen).toBeGreaterThan(-1);
			expect(idxMust).toBeGreaterThan(-1);
			expect(idxReopen).toBeLessThan(idxMust);
			expect(prompt).toContain("复核补充：上一版仍未删除轮询逻辑");
			expect(prompt).toContain("新的必改点");
		} finally {
			fs.rmSync(nonGitDir, { recursive: true, force: true });
		}
	});

	it("(6) 切换模式状态持久化：last 模式推入 V2 后切到 file 再切回 last，V2 版本号与 verificationList 完整保留", async () => {
		const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-review-switch-"));
		let currentReply = "# 初版\n\n## 小节\n内容";
		const srv = new ReviewServer({
			cwd: tmpDir,
			getLatestAssistantReply: () => currentReply,
			onSubmitFeedback: () => {},
		});
		try {
			fs.writeFileSync(path.join(tmpDir, "note.md"), "# 文件模式内容\n\n正文", "utf8");
			await srv.start();

			// last 模式下推入 V2
			srv.loadTarget("last");
			currentReply = "# 修订版 V2\n\n## 小节\n新内容";
			expect(srv.pushNextVersionFromRuntime()).toBe(true);
			const stateV2 = srv.getState();
			expect(stateV2.currentVersion).toBe(2);
			expect(stateV2.versions).toHaveLength(2);

			// 记录 V2 关键状态
			const keepVersions = stateV2.versions.map((v) => v.version);
			const keepVerification = structuredClone(stateV2.verificationList);

			// 切到 file 模式
			srv.loadTarget("file", "note.md");
			expect(srv.getState().mode).toBe("file");

			// 切回 last 模式
			srv.loadTarget("last");
			const back = srv.getState();
			expect(back.mode).toBe("last");
			expect(back.currentVersion).toBe(2);
			expect(back.versions.map((v) => v.version)).toEqual(keepVersions);
			expect(back.verificationList).toEqual(keepVerification);
		} finally {
			await srv.stop();
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});
});
