export type ReviewMode = "last" | "diff" | "file";

export type AnnotationSeverity = "must" | "suggest" | "keep";

export type ChecklistStatus = "pending" | "verified" | "reopen";

export interface OutlineItem {
	id: string;
	label: string;
	level: number;
	line: number;
	meta?: string;
	read?: boolean;
}

export interface DiffLine {
	type: "context" | "add" | "del";
	oldLine?: number;
	newLine?: number;
	text: string;
}

export interface ReviewVersion {
	version: number;
	createdAt: string;
	label: string;
	content: string;
	sourcePath?: string;
	outline: OutlineItem[];
	diffFromPrev?: DiffLine[];
	stats: {
		lines: number;
		chars: number;
		added?: number;
		removed?: number;
	};
}

export interface ReviewAnnotation {
	id: string;
	index: number;
	version: number;
	severity: AnnotationSeverity;
	quote: string;
	comment: string;
	lineStart?: number;
	lineEnd?: number;
	filePath?: string;
	createdAt: string;
}

export interface VerificationItem {
	id: string;
	fromVersion: number;
	annotation: ReviewAnnotation;
	status: ChecklistStatus;
	reopenNote?: string;
}

export interface ReviewSessionState {
	mode: ReviewMode;
	title: string;
	targetPath?: string;
	workspaceName: string;
	modelLabel?: string;
	agentBusy: boolean;
	agentStatusText: string;
	versions: ReviewVersion[];
	currentVersion: number;
	annotations: ReviewAnnotation[];
	verificationList: VerificationItem[];
	readOutlineIds: string[];
	availableFiles: string[];
	hasGitRepo: boolean;
	lastExportPath?: string;
}
