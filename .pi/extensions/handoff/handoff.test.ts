import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it } from "vitest";
import { extractHandoffSnapshot } from "./extractor.ts";
import { buildCarryOverContextMessage, formatHandoffMarkdown, formatHandoffPreviewCard } from "./formatter.ts";
import { parseHandoffArgs } from "./index.ts";
import { anonymizeHomePath, redactSecrets } from "./redact.ts";
import {
	HandoffStorageError,
	readHandoffMarkdown,
	resolveWorkspaceHandoffPath,
	writeHandoffMarkdown,
} from "./storage.ts";

const tempDirs: string[] = [];

function createTempWorkspace(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-handoff-test-"));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir && fs.existsSync(dir)) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	}
});

describe("handoff extension core modules", () => {
	it("parses /handoff subcommands and flags cleanly", () => {
		expect(parseHandoffArgs("")).toEqual({ subcommand: "status", force: false });
		expect(parseHandoffArgs("status")).toEqual({ subcommand: "status", force: false });
		expect(parseHandoffArgs("save notes/sprint1.md --force")).toEqual({
			subcommand: "save",
			pathArg: "notes/sprint1.md",
			force: true,
		});
		expect(parseHandoffArgs("load .pi/handoff/latest.md")).toEqual({
			subcommand: "load",
			pathArg: ".pi/handoff/latest.md",
			force: false,
		});
		expect(parseHandoffArgs("new")).toEqual({ subcommand: "new", pathArg: undefined, force: false });
		expect(parseHandoffArgs("unknown-cmd").subcommand).toBe("unknown");
	});

	it("redacts API keys, bearer tokens, and user home directories", () => {
		const raw =
			"api_key=sk-test1234567890abcdef1234 Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 token=ghp_1234567890abcdefghij";
		const sanitized = redactSecrets(raw);
		expect(sanitized).not.toContain("sk-test1234567890abcdef1234");
		expect(sanitized).not.toContain("ghp_1234567890abcdefghij");
		expect(sanitized).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
		expect(sanitized).toContain("***REDACTED***");

		expect(anonymizeHomePath("/Users/alice/OpenSource/pi-hunnu-2026", "/Users/alice")).toBe(
			"~/OpenSource/pi-hunnu-2026",
		);
		expect(anonymizeHomePath("C:\\Users\\bob\\project\\pi")).toBe("~\\project\\pi");
	});

	it("extracts touched files, shell commands, error flags, and UTF-8 conclusions from session entries", () => {
		const cwd = "/Users/alice/OpenSource/pi-hunnu-2026";
		const entries: SessionEntry[] = [
			{
				type: "model_change",
				id: "e1",
				parentId: null,
				timestamp: "2026-12-08T12:00:00.000Z",
				provider: "vita",
				modelId: "gpt-6-astra",
			},
			{
				type: "message",
				id: "e2",
				parentId: "e1",
				timestamp: "2026-12-08T12:00:01.000Z",
				message: {
					role: "user",
					content: [{ type: "text", text: "读取 handoff-demo.txt 并运行版本检查（密钥 sk-abc1234567890abcdef99）" }],
					timestamp: 1,
				} as any,
			},
			{
				type: "message",
				id: "e3",
				parentId: "e2",
				timestamp: "2026-12-08T12:00:02.000Z",
				message: {
					role: "assistant",
					content: [
						{ type: "toolCall", id: "call-1", name: "read", arguments: { path: `${cwd}/handoff-demo.txt` } },
						{ type: "toolCall", id: "call-2", name: "edit", arguments: { path: "docs/06-feature-proposal.md" } },
						{ type: "toolCall", id: "call-3", name: "bash", arguments: { command: "npm run test -- --bail" } },
					],
					stopReason: "toolUse",
				} as any,
			},
			{
				type: "message",
				id: "e4",
				parentId: "e3",
				timestamp: "2026-12-08T12:00:03.000Z",
				message: {
					role: "toolResult",
					toolCallId: "call-1",
					toolName: "read",
					content: [{ type: "text", text: "验证标识：grp26-handoff-902" }],
					isError: false,
				} as any,
			},
			{
				type: "message",
				id: "e5",
				parentId: "e4",
				timestamp: "2026-12-08T12:00:04.000Z",
				message: {
					role: "toolResult",
					toolCallId: "call-2",
					toolName: "edit",
					content: [{ type: "text", text: "Match failed" }],
					isError: true,
				} as any,
			},
			{
				type: "message",
				id: "e6",
				parentId: "e5",
				timestamp: "2026-12-08T12:00:05.000Z",
				message: {
					role: "assistant",
					content: [{ type: "text", text: "已完成读取，确认验证标识为 grp26-handoff-902。" }],
					stopReason: "stop",
				} as any,
			},
		];

		const snap = extractHandoffSnapshot(entries, {
			cwd,
			sessionId: "sess-26",
			gitBranch: "feat/session-handoff",
			gitHeadShort: "4349e62",
			now: new Date("2026-12-08T12:00:10.000Z"),
			homeDir: "/Users/alice",
		});

		expect(snap.cwdDisplay).toBe("~/OpenSource/pi-hunnu-2026");
		expect(snap.modelDisplay).toBe("vita/gpt-6-astra");
		expect(snap.stats).toEqual({ userTurns: 1, assistantTurns: 2, toolCalls: 3, branchEntries: 6 });
		expect(snap.userGoals[0]).toContain("sk-***REDACTED***");
		expect(snap.touchedFiles).toEqual([
			{ path: "handoff-demo.txt", counts: { read: 1, write: 0, edit: 0 }, hasError: false, lastOp: "read" },
			{ path: "docs/06-feature-proposal.md", counts: { read: 0, write: 0, edit: 1 }, hasError: true, lastOp: "edit" },
		]);
		expect(snap.commands).toEqual([{ command: "npm run test -- --bail", source: "tool", isError: false }]);
		expect(snap.latestConclusions[0]).toContain("grp26-handoff-902");

		const md = formatHandoffMarkdown(snap);
		expect(md.startsWith("# Pi 会话结构化交接单")).toBe(true);
		expect(md).not.toContain("<!DOCTYPE html>");
		expect(md).toContain("`handoff-demo.txt` | read ×1 | 正常");
		expect(md).toContain("`docs/06-feature-proposal.md` | edit ×1 | 含失败调用 (isError)");

		const preview = formatHandoffPreviewCard(snap);
		expect(preview).toContain("grp26-handoff-902");

		const carry = buildCarryOverContextMessage(md, ".pi/handoff/latest.md");
		expect(carry).toContain("[Handoff Context Loaded]");
	});

	it("enforces workspace path boundaries, auto-creates nested subdirectories, and validates load targets", () => {
		const ws = createTempWorkspace();

		// Reject path traversal outside workspace
		expect(() => resolveWorkspaceHandoffPath(ws, "../outside-leak.md")).toThrow(HandoffStorageError);
		expect(() => resolveWorkspaceHandoffPath(ws, "/etc/passwd.md")).toThrow(HandoffStorageError);
		expect(() => resolveWorkspaceHandoffPath(ws, "bad.html")).toThrow(HandoffStorageError);

		// Missing file on load throws HandoffStorageError
		expect(() => readHandoffMarkdown(ws, ".pi/handoff/missing.md")).toThrow(HandoffStorageError);

		// Nested directory creation & UTF-8 round-trip
		const sampleMd = "# Pi 会话结构化交接单\n\n- 中文与 `code` 正常保留\n";
		const saved = writeHandoffMarkdown(ws, sampleMd, ".pi/handoff/nested/sprint-26");
		expect(saved.relPath).toBe(".pi/handoff/nested/sprint-26.md");
		expect(fs.existsSync(saved.absPath)).toBe(true);

		const loaded = readHandoffMarkdown(ws, ".pi/handoff/nested/sprint-26.md");
		expect(loaded.content).toBe(sampleMd);
	});
});
