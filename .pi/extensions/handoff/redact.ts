import os from "node:os";

const SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
	{ pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replacement: "sk-***REDACTED***" },
	{ pattern: /\bgh[pousr]_[A-Za-z0-9_]{16,}\b/g, replacement: "gh_***REDACTED***" },
	{ pattern: /\bgithub_pat_[A-Za-z0-9_]{16,}\b/g, replacement: "github_pat_***REDACTED***" },
	{ pattern: /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}\b/gi, replacement: "$1***REDACTED***" },
	{
		pattern: /((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password)\s*[:=]\s*["']?)([^\s"'&,;]{8,})/gi,
		replacement: "$1***REDACTED***",
	},
];

/**
 * Redact common API keys, tokens, and credential assignments from handoff output.
 */
export function redactSecrets(input: string): string {
	if (!input) return input;
	let out = input;
	for (const { pattern, replacement } of SECRET_PATTERNS) {
		out = out.replace(pattern, replacement);
	}
	return out;
}

/**
 * Replace machine-specific home directory prefixes with `~` for safe cross-member sharing.
 */
export function anonymizeHomePath(input: string, homeDir: string = os.homedir()): string {
	if (!input) return input;
	let out = input;
	if (homeDir && homeDir !== "/" && out.includes(homeDir)) {
		out = out.split(homeDir).join("~");
	}
	out = out.replace(/\/Users\/[A-Za-z0-9._-]+/g, "~");
	out = out.replace(/[A-Za-z]:\\Users\\[A-Za-z0-9._-]+/g, "~");
	return out;
}

export function sanitizeHandoffText(input: string, homeDir?: string): string {
	return anonymizeHomePath(redactSecrets(input), homeDir);
}
