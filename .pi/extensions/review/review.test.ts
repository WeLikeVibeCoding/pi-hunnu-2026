import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildOutline, computeLineDiff, extractLatestAssistantReply } from "./collector.ts";
import { compileStructuredFeedback } from "./compiler.ts";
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
