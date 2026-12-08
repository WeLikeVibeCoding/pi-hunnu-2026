export type HandoffFileOpKind = "read" | "write" | "edit";

export interface HandoffFileRecord {
	path: string;
	counts: Record<HandoffFileOpKind, number>;
	hasError: boolean;
	lastOp: HandoffFileOpKind;
}

export interface HandoffCommandRecord {
	command: string;
	source: "tool" | "user_bash";
	isError: boolean;
}

export interface HandoffStats {
	userTurns: number;
	assistantTurns: number;
	toolCalls: number;
	branchEntries: number;
}

export interface HandoffSnapshot {
	sessionId: string;
	sessionName?: string;
	cwdDisplay: string;
	gitBranch?: string;
	gitHeadShort?: string;
	modelDisplay: string;
	generatedAt: string;
	stats: HandoffStats;
	userGoals: string[];
	touchedFiles: HandoffFileRecord[];
	commands: HandoffCommandRecord[];
	latestConclusions: string[];
}

export interface HandoffExtractOptions {
	cwd: string;
	sessionId: string;
	sessionName?: string;
	gitBranch?: string;
	gitHeadShort?: string;
	modelDisplay?: string;
	now?: Date;
	homeDir?: string;
}
