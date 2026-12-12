export function renderWorkbenchHtml(token: string, demoMode = false): string {
	const safeToken = JSON.stringify(token);
	const safeDemo = JSON.stringify(demoMode);
	return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Pi Review</title>
<style>
  :root {
    --bg: #f6f4ef;
    --surface: #fbfaf7;
    --paper: #fffdf9;
    --surface-hover: #efeae1;
    --border: #e5dfd5;
    --border-strong: #cfc7ba;
    --ink: #1c1917;
    --ink-2: #57534e;
    --ink-3: #8c857c;
    --btn-primary-bg: #1c1917;
    --btn-primary-fg: #faf8f5;
    --btn-primary-hover: #292524;
    --must: #b91c1c;
    --must-bg: rgba(185, 28, 28, 0.065);
    --must-border: rgba(185, 28, 28, 0.24);
    --suggest: #b45309;
    --suggest-bg: rgba(180, 83, 9, 0.07);
    --suggest-border: rgba(180, 83, 9, 0.26);
    --keep: #3f6212;
    --keep-bg: rgba(63, 98, 18, 0.065);
    --keep-border: rgba(63, 98, 18, 0.25);
    --add-bg: rgba(21, 128, 61, 0.085);
    --add-border: #15803d;
    --add-text: #14532d;
    --del-bg: rgba(185, 28, 28, 0.075);
    --del-border: #b91c1c;
    --del-text: #7f1d1d;
    --code-bg: #f4f1ea;
    --tok-kw: #9f1239;
    --tok-str: #166534;
    --tok-num: #b45309;
    --tok-com: #8c857c;
    --shadow-sm: 0 2px 8px rgba(28, 25, 23, 0.07);
    --shadow-lg: 0 14px 36px rgba(28, 25, 23, 0.13), 0 2px 6px rgba(28, 25, 23, 0.06);
    --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  }

  [data-theme="dark"] {
    --bg: #141312;
    --surface: #1a1917;
    --paper: #161513;
    --surface-hover: #252320;
    --border: #2a2825;
    --border-strong: #413d37;
    --ink: #ece8e1;
    --ink-2: #a8a29e;
    --ink-3: #78716c;
    --btn-primary-bg: #ece8e1;
    --btn-primary-fg: #141312;
    --btn-primary-hover: #faf8f5;
    --must: #f87171;
    --must-bg: rgba(248, 113, 113, 0.11);
    --must-border: rgba(248, 113, 113, 0.34);
    --suggest: #fbbf24;
    --suggest-bg: rgba(251, 191, 36, 0.11);
    --suggest-border: rgba(251, 191, 36, 0.34);
    --keep: #a3e635;
    --keep-bg: rgba(163, 230, 53, 0.1);
    --keep-border: rgba(163, 230, 53, 0.32);
    --add-bg: rgba(34, 197, 94, 0.12);
    --add-border: #4ade80;
    --add-text: #86efac;
    --del-bg: rgba(248, 113, 113, 0.12);
    --del-border: #f87171;
    --del-text: #fca5a5;
    --code-bg: #1f1d1b;
    --tok-kw: #fda4af;
    --tok-str: #86efac;
    --tok-num: #fcd34d;
    --tok-com: #78716c;
    --shadow-sm: 0 2px 10px rgba(0, 0, 0, 0.35);
    --shadow-lg: 0 18px 42px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35);
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: var(--bg); color: var(--ink);
    font-family: var(--font-sans); font-size: 14px; line-height: 1.65;
    -webkit-font-smoothing: antialiased;
  }

  button:focus-visible, .ann-edit select:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
  button:disabled, select:disabled, .ann-edit textarea:disabled { opacity: 0.35; cursor: not-allowed; }

  .app { display: flex; flex-direction: column; height: 100vh; }

  /* Topbar: clean editorial strip, no avatar icon, no small clutter */
  .topbar {
    height: 48px; flex-shrink: 0;
    background: var(--surface); border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 18px; gap: 16px; z-index: 20;
  }
  .top-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .doc-title {
    font-weight: 600; font-size: 14px; letter-spacing: -0.01em;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 280px;
  }
  .busy-tag {
    display: none; align-items: center; gap: 6px;
    font-size: 12px; color: var(--ink-2);
  }
  .busy-tag.show { display: inline-flex; }
  .busy-dot {
    width: 6px; height: 6px; border-radius: 50%; background: var(--ink);
    animation: pulse 1.1s infinite ease-in-out;
  }
  @keyframes pulse { 0%, 100% { opacity: 0.9; transform: scale(1); } 50% { opacity: 0.25; transform: scale(0.75); } }

  .top-center { display: flex; align-items: center; gap: 16px; }
  .nav-tabs { display: inline-flex; align-items: center; gap: 2px; height: 48px; }
  .nav-tab {
    position: relative; border: none; background: transparent; color: var(--ink-2);
    height: 48px; padding: 0 10px; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: color 0.14s; white-space: nowrap;
  }
  .nav-tab:hover { color: var(--ink); }
  .nav-tab.active { color: var(--ink); font-weight: 600; }
  .nav-tab.active::after {
    content: ""; position: absolute; left: 8px; right: 8px; bottom: 0;
    height: 1.5px; background: var(--ink);
  }

  .file-select {
    max-width: 190px; height: 28px; padding: 0 8px; border-radius: 5px;
    border: 1px solid var(--border); background: var(--paper); color: var(--ink);
    font-size: 12px; outline: none;
  }
  .file-select:focus { border-color: var(--border-strong); }

  .view-switch {
    display: none; align-items: center; border: 1px solid var(--border);
    border-radius: 6px; background: var(--bg); padding: 2px; gap: 2px;
  }
  .view-switch.show { display: inline-flex; }
  .vs-btn {
    border: none; background: transparent; color: var(--ink-2);
    padding: 3px 9px; border-radius: 4px; font-size: 12px; font-weight: 500;
    cursor: pointer; white-space: nowrap;
  }
  .vs-btn:hover { color: var(--ink); }
  .vs-btn.active { background: var(--paper); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,0.06); }

  .top-right { display: flex; align-items: center; gap: 6px; }
  .btn {
    border: 1px solid var(--border); background: var(--paper); color: var(--ink);
    height: 30px; padding: 0 11px; border-radius: 6px; font-size: 12.5px; font-weight: 500;
    cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
    transition: background 0.14s, border-color 0.14s, opacity 0.14s; white-space: nowrap;
  }
  .btn:hover { background: var(--surface-hover); border-color: var(--border-strong); }
  .btn-primary {
    background: var(--btn-primary-bg); border-color: var(--btn-primary-bg); color: var(--btn-primary-fg);
  }
  .btn-primary:hover {
    background: var(--btn-primary-hover); border-color: var(--btn-primary-hover);
  }
  .btn-icon { width: 30px; padding: 0; justify-content: center; border-color: transparent; background: transparent; }
  .btn-icon:hover { background: var(--surface-hover); border-color: transparent; }
  .btn-sm { height: 26px; padding: 0 9px; font-size: 12px; }
  .btn-ghost { border-color: transparent; background: transparent; color: var(--ink-2); }
  .btn-ghost:hover { background: var(--surface-hover); color: var(--ink); border-color: transparent; }

  .main { display: flex; flex: 1; min-height: 0; }

  /* Left Outline Rail (no bottom version clutter) */
  .left-rail {
    width: 232px; flex-shrink: 0;
    background: var(--surface); border-right: 1px solid var(--border);
    display: flex; flex-direction: column; min-height: 0;
  }
  .rail-head {
    padding: 14px 16px 10px; display: flex; flex-direction: column; gap: 8px;
  }
  .rail-head-row {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 12px; font-weight: 600; color: var(--ink-2); letter-spacing: 0.02em;
  }
  .progress-track { height: 2px; background: var(--border); overflow: hidden; }
  .progress-fill { height: 100%; background: var(--ink); width: 0%; transition: width 0.22s ease; }

  .outline-list { flex: 1; overflow-y: auto; padding: 4px 8px 16px; display: flex; flex-direction: column; gap: 1px; }
  .outline-item {
    display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 5px;
    cursor: pointer; transition: background 0.12s; font-size: 12.5px; color: var(--ink);
  }
  .outline-item:hover { background: var(--surface-hover); }
  .outline-item.read { color: var(--ink-3); }
  .outline-check {
    width: 14px; height: 14px; border-radius: 50%; border: 1.25px solid var(--border-strong);
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    color: transparent; transition: all 0.14s;
  }
  .outline-item.read .outline-check {
    background: var(--ink); border-color: var(--ink); color: var(--paper);
  }
  .outline-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .outline-meta { font-family: var(--font-mono); font-size: 11px; color: var(--ink-3); flex-shrink: 0; }

  /* Center Editorial Paper Canvas — no nested white box! */
  .canvas-wrap {
    flex: 1; min-width: 0; overflow-y: auto; position: relative;
    background: var(--paper);
    padding: 28px 44px 120px;
  }
  .doc-inner { max-width: 780px; margin: 0 auto; }

  .diff-toolbar {
    display: none; align-items: center; justify-content: flex-end; gap: 12px;
    max-width: 780px; margin: 0 auto 12px; font-size: 12px; color: var(--ink-2);
  }
  .diff-toolbar.show { display: flex; }

  /* Markdown Editorial Blocks */
  .md-block {
    position: relative;
    padding: 4px 48px 4px 28px;
    margin: 2px -28px 2px -28px;
    border-radius: 5px;
    transition: background 0.15s;
  }
  .md-block.is-heading { margin-top: 16px; }
  .md-block.is-h1 { margin-top: 0; margin-bottom: 10px; }
  .md-block:hover { background: rgba(128, 120, 110, 0.055); }
  .md-block.flash { animation: flashRow 1.1s ease; }
  @keyframes flashRow { 0% { background: var(--surface-hover); } 100% { background: transparent; } }

  .md-block.has-must { background: var(--must-bg); box-shadow: inset 2.5px 0 0 var(--must); }
  .md-block.has-suggest { background: var(--suggest-bg); box-shadow: inset 2.5px 0 0 var(--suggest); }
  .md-block.has-keep { background: var(--keep-bg); box-shadow: inset 2.5px 0 0 var(--keep); }

  /* Rich revision highlights */
  .md-block.rev-add { background: var(--add-bg); box-shadow: inset 2.5px 0 0 var(--add-border); }
  .md-block.rev-del { background: var(--del-bg); box-shadow: inset 2.5px 0 0 var(--del-border); opacity: 0.78; }
  .md-block.rev-del .md-p, .md-block.rev-del .md-li, .md-block.rev-del .md-h1, .md-block.rev-del .md-h2, .md-block.rev-del .md-h3 {
    text-decoration: line-through; color: var(--del-text);
  }

  .gutter-add {
    position: absolute; left: 5px; top: 6px;
    width: 18px; height: 18px; border-radius: 4px;
    border: 1px solid var(--border); background: var(--paper); color: var(--ink-2);
    font-size: 13px; line-height: 1; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    opacity: 0; transition: opacity 0.12s, background 0.12s, color 0.12s, border-color 0.12s;
  }
  .md-block:hover .gutter-add, .code-row:hover .gutter-add { opacity: 1; }
  .gutter-add:hover { border-color: var(--ink) !important; background: var(--ink) !important; color: var(--paper) !important; }

  .block-badges {
    position: absolute; right: 8px; top: 6px;
    display: flex; gap: 4px; align-items: center;
  }
  .ann-tag {
    font-size: 10.5px; font-weight: 600; font-family: var(--font-mono);
    padding: 0 5px; line-height: 18px; border-radius: 4px; cursor: pointer;
    border: 1px solid transparent;
  }
  .ann-tag.must { background: var(--must-bg); color: var(--must); border-color: var(--must-border); }
  .ann-tag.suggest { background: var(--suggest-bg); color: var(--suggest); border-color: var(--suggest-border); }
  .ann-tag.keep { background: var(--keep-bg); color: var(--keep); border-color: var(--keep-border); }

  .md-h1 { font-size: 23px; font-weight: 700; letter-spacing: -0.02em; margin: 0 0 4px; padding-bottom: 10px; border-bottom: 1px solid var(--border); line-height: 1.3; }
  .md-h2 { font-size: 16.5px; font-weight: 650; letter-spacing: -0.01em; margin: 0; line-height: 1.4; }
  .md-h3 { font-size: 14.5px; font-weight: 650; margin: 0; line-height: 1.45; }
  .md-p { margin: 4px 0; }
  .md-li { margin: 3px 0; padding-left: 16px; position: relative; }
  .md-li::before { content: ""; position: absolute; left: 4px; top: 9px; width: 4px; height: 4px; border-radius: 50%; background: var(--ink-3); }
  .md-quote {
    border-left: 2px solid var(--border-strong); padding: 4px 14px; margin: 6px 0;
    color: var(--ink-2);
  }

  .md-code {
    margin: 10px 0; border-radius: 7px; border: 1px solid var(--border);
    background: var(--code-bg); overflow: hidden; font-family: var(--font-mono); font-size: 12.5px;
  }
  .md-code-head {
    display: flex; justify-content: space-between; align-items: center;
    padding: 5px 10px 5px 12px; border-bottom: 1px solid var(--border);
    font-size: 11px; color: var(--ink-3);
  }
  .copy-code-btn {
    border: none; background: transparent; color: var(--ink-2);
    font-size: 11px; font-family: var(--font-sans); cursor: pointer;
    display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 4px;
  }
  .copy-code-btn:hover { background: var(--surface-hover); color: var(--ink); }
  .md-code pre { margin: 0; padding: 12px 14px; overflow-x: auto; line-height: 1.55; }
  .tok-kw { color: var(--tok-kw); }
  .tok-str { color: var(--tok-str); }
  .tok-num { color: var(--tok-num); }
  .tok-com { color: var(--tok-com); font-style: italic; }

  .inline-code {
    font-family: var(--font-mono); font-size: 12.5px; padding: 1px 5px; border-radius: 4px;
    background: var(--code-bg); border: 1px solid var(--border);
  }
  .md-table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 13px; }
  .md-table th, .md-table td { border: 1px solid var(--border); padding: 8px 12px; text-align: left; vertical-align: top; }
  .md-table th { background: var(--surface); font-weight: 600; color: var(--ink-2); }
  .md-table td:first-child, .md-table th:first-child { white-space: nowrap; }

  .mermaid-box {
    margin: 10px 0; padding: 16px; border-radius: 7px; border: 1px solid var(--border);
    background: var(--surface); text-align: center; overflow-x: auto;
  }
  .mermaid-box svg { max-width: 100%; height: auto; }

  /* Code / Raw Diff Table */
  .code-table { width: 100%; font-family: var(--font-mono); font-size: 12.5px; border-collapse: collapse; border: 1px solid var(--border); border-radius: 7px; overflow: hidden; }
  .code-row:hover { background: var(--surface-hover); }
  .code-row.diff-add { background: var(--add-bg); color: var(--add-text); }
  .code-row.diff-del { background: var(--del-bg); color: var(--del-text); }
  .code-row.diff-hunk { background: var(--surface); color: var(--ink-2); font-weight: 600; }
  .code-row.diff-file { background: var(--surface); color: var(--ink); font-weight: 600; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
  .code-row.has-must td.code-cell { box-shadow: inset 2.5px 0 0 var(--must); }
  .code-row.has-suggest td.code-cell { box-shadow: inset 2.5px 0 0 var(--suggest); }
  .code-row.has-keep td.code-cell { box-shadow: inset 2.5px 0 0 var(--keep); }
  .code-row.flash { animation: flashRow 1.1s ease; }
  .ln-cell {
    width: 42px; padding: 2px 8px; text-align: right; color: var(--ink-3);
    user-select: none; border-right: 1px solid var(--border); vertical-align: top;
  }
  .sign-cell {
    width: 18px; padding: 2px 2px; text-align: center; user-select: none; vertical-align: top; font-weight: 600;
  }
  .act-cell { width: 24px; padding: 2px; text-align: center; user-select: none; vertical-align: top; }
  .act-cell .gutter-add { position: static; width: 18px; height: 18px; }
  .code-cell { padding: 2px 10px; white-space: pre-wrap; word-break: break-word; vertical-align: top; }

  /* Right Sidebar */
  .right-rail {
    width: 344px; flex-shrink: 0;
    background: var(--surface); border-left: 1px solid var(--border);
    display: flex; flex-direction: column; min-height: 0;
  }
  .right-tabs {
    display: flex; border-bottom: 1px solid var(--border); padding: 0 12px; gap: 4px;
  }
  .rtab {
    position: relative; flex: 1; border: none; background: transparent; color: var(--ink-2);
    height: 42px; font-size: 12.5px; font-weight: 500; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .rtab:hover { color: var(--ink); }
  .rtab.active { color: var(--ink); font-weight: 600; }
  .rtab.active::after {
    content: ""; position: absolute; left: 10px; right: 10px; bottom: 0;
    height: 1.5px; background: var(--ink);
  }
  .tab-count {
    font-size: 11px; font-family: var(--font-mono); color: var(--ink-3);
  }
  .rtab.active .tab-count { color: var(--ink); }
  .tab-count.has-pending { color: var(--suggest); font-weight: 700; }

  .ann-filters:not([hidden]) { display: flex; gap: 4px; padding: 8px 12px 0; }
  .ann-filters .btn { flex: 1; justify-content: center; }
  .ann-filters .btn[aria-pressed="true"] {
    background: var(--btn-primary-bg); border-color: var(--btn-primary-bg); color: var(--btn-primary-fg);
  }

  .right-scroll { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .empty-state {
    padding: 40px 16px; text-align: center; color: var(--ink-3); font-size: 12.5px;
  }
  .empty-state strong { display: block; color: var(--ink-2); font-weight: 600; margin-bottom: 4px; }

  /* Severity micro-dot */
  .sev-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
  .sev-dot.must { background: var(--must); }
  .sev-dot.suggest { background: var(--suggest); }
  .sev-dot.keep { background: var(--keep); }

  .ann-card {
    border: 1px solid var(--border); border-radius: 7px; padding: 10px 12px;
    background: var(--paper); cursor: pointer; transition: border-color 0.14s;
  }
  .ann-card:hover { border-color: var(--border-strong); }
  .ann-card.must { border-left: 2.5px solid var(--must); }
  .ann-card.suggest { border-left: 2.5px solid var(--suggest); }
  .ann-card.keep { border-left: 2.5px solid var(--keep); }

  .ann-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; }
  .ann-card-meta { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-2); }
  .ann-card-meta strong { color: var(--ink); font-family: var(--font-mono); }
  .ann-quote {
    font-size: 12px; color: var(--ink-2); background: var(--surface);
    border-left: 2px solid var(--border-strong); padding: 4px 8px; border-radius: 0 4px 4px 0;
    margin-bottom: 6px; overflow: hidden; display: -webkit-box;
    -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.5;
  }
  .ann-comment { font-size: 13px; color: var(--ink); white-space: pre-wrap; line-height: 1.55; }

  .ann-card-actions { display: flex; gap: 4px; }
  .ann-edit { display: flex; flex-direction: column; gap: 8px; cursor: auto; }
  .ann-edit-actions { display: flex; align-items: center; gap: 6px; }
  .ann-edit-actions select { margin-right: auto; }

  .verify-actions { display: flex; gap: 6px; margin-top: 9px; }
  .v-btn {
    flex: 1; height: 27px; padding: 0 8px; border-radius: 5px; border: 1px solid var(--border);
    background: var(--surface); color: var(--ink-2); font-size: 12px; cursor: pointer;
    font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    transition: all 0.14s;
  }
  .v-btn:hover { border-color: var(--border-strong); color: var(--ink); }
  .v-btn.verified-active { background: var(--add-bg); border-color: var(--add-border); color: var(--add-text); }
  .v-btn.reopen-active { background: var(--must-bg); border-color: var(--must); color: var(--must); }
  .reopen-input {
    width: 100%; margin-top: 7px; padding: 6px 8px; border-radius: 5px;
    border: 1px solid var(--border); background: var(--surface); color: var(--ink);
    font-size: 12px; outline: none;
  }
  .reopen-input:focus { border-color: var(--ink); }

  /* Right Footer */
  .right-footer {
    border-top: 1px solid var(--border); padding: 12px;
    background: var(--surface); display: flex; flex-direction: column; gap: 8px;
  }
  .preview-bar {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 12px; color: var(--ink-2); user-select: none;
  }
  .preview-trigger { cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
  .preview-trigger:hover { color: var(--ink); }
  .preview-box {
    max-height: 150px; overflow-y: auto; padding: 8px 10px;
    background: var(--paper); border: 1px solid var(--border); border-radius: 6px;
    font-family: var(--font-mono); font-size: 11.5px; line-height: 1.5;
    white-space: pre-wrap; color: var(--ink-2); display: none;
  }
  .preview-box.open { display: block; }
  .general-note {
    width: 100%; height: 32px; padding: 0 10px; border-radius: 6px;
    border: 1px solid var(--border); background: var(--paper); color: var(--ink);
    font-size: 12.5px; outline: none;
  }
  .general-note:focus { border-color: var(--ink); }
  .submit-btn { width: 100%; height: 36px; justify-content: center; font-size: 13px; border-radius: 6px; }

  /* Step 1: Sleek mini selection bar (no giant modal on highlight!) */
  .mini-bar {
    position: fixed; z-index: 95; display: none; align-items: center; gap: 2px;
    background: var(--ink); color: var(--paper);
    padding: 4px; border-radius: 7px; box-shadow: var(--shadow-lg);
  }
  .mini-bar.open { display: inline-flex; }
  .mini-btn {
    border: none; background: transparent; color: var(--paper);
    padding: 4px 9px; border-radius: 4px; font-size: 12px; font-weight: 500;
    cursor: pointer; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
  }
  .mini-btn:hover { background: rgba(255, 255, 255, 0.14); }
  [data-theme="dark"] .mini-btn:hover { background: rgba(0, 0, 0, 0.14); }
  .mini-sep { width: 1px; height: 14px; background: rgba(255, 255, 255, 0.2); margin: 0 2px; }
  [data-theme="dark"] .mini-sep { background: rgba(0, 0, 0, 0.2); }

  /* Step 2: Clean Popover Composer */
  .popover {
    position: fixed; width: 380px; max-width: calc(100vw - 24px);
    background: var(--paper); border: 1px solid var(--border-strong);
    border-radius: 8px; box-shadow: var(--shadow-lg);
    padding: 12px; z-index: 100; display: none; flex-direction: column; gap: 10px;
  }
  .popover.open { display: flex; }
  .pop-head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
  .pop-tabs { display: inline-flex; gap: 12px; }
  .pop-tab {
    border: none; background: transparent; padding: 0; font-size: 12.5px; font-weight: 500;
    color: var(--ink-3); cursor: pointer;
  }
  .pop-tab.active { color: var(--ink); font-weight: 600; }

  .pop-quote {
    font-size: 12px; color: var(--ink-2); background: var(--surface);
    border-left: 2px solid var(--border-strong); padding: 5px 9px; border-radius: 0 4px 4px 0;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    line-height: 1.5;
  }
  .sev-row { display: flex; gap: 6px; }
  .sev-btn {
    flex: 1; height: 28px; padding: 0 8px; border-radius: 5px; border: 1px solid var(--border);
    background: var(--surface); color: var(--ink-2); font-size: 12px; cursor: pointer;
    font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .sev-btn:hover { border-color: var(--border-strong); color: var(--ink); }
  .sev-btn.active.must { background: var(--must-bg); border-color: var(--must); color: var(--must); }
  .sev-btn.active.suggest { background: var(--suggest-bg); border-color: var(--suggest); color: var(--suggest); }
  .sev-btn.active.keep { background: var(--keep-bg); border-color: var(--keep); color: var(--keep); }

  .pop-textarea {
    width: 100%; min-height: 76px; resize: vertical; padding: 8px 10px;
    border-radius: 6px; border: 1px solid var(--border); background: var(--surface);
    color: var(--ink); font-family: var(--font-sans); font-size: 13px; line-height: 1.55; outline: none;
  }
  .pop-textarea:focus { border-color: var(--ink); background: var(--paper); }
  .pop-actions { display: flex; justify-content: flex-end; gap: 6px; }

  .ask-answer {
    max-height: 180px; overflow-y: auto; padding: 9px 10px; border-radius: 6px;
    background: var(--surface); border: 1px solid var(--border);
    font-size: 12.5px; line-height: 1.6; white-space: pre-wrap; color: var(--ink); display: none;
  }
  .ask-answer.open { display: block; }

  /* Responsive guards for narrower screens */
  @media (max-width: 1120px) {
    .left-rail { display: none; }
    .canvas-wrap { padding: 24px 28px 100px; }
    .right-rail { width: 310px; }
  }
  @media (max-width: 780px) {
    .right-rail { width: 260px; }
    .canvas-wrap { padding: 18px 20px 100px; }
  }

  /* Subtle top-right notice (never blocks center content) */
  .notice {
    position: fixed; top: 58px; right: 16px;
    background: var(--ink); color: var(--paper);
    padding: 7px 13px; border-radius: 6px; font-size: 12px;
    opacity: 0; transform: translateY(-6px); pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; z-index: 200;
    box-shadow: var(--shadow-sm);
  }
  .notice.show { opacity: 1; transform: translateY(0); }
</style>
</head>
<body>
<div class="app">
  <header class="topbar">
    <div class="top-left">
      <div class="doc-title" id="docTitle">AI 最新回复</div>
      <span class="busy-tag" id="busyTag"><span class="busy-dot"></span><span id="busyText">修订中…</span></span>
    </div>

    <div class="top-center">
      <nav class="nav-tabs" id="modeSwitcher">
        <button class="nav-tab" data-mode="last">AI 最新回复</button>
        <button class="nav-tab" data-mode="diff">Git Diff</button>
        <button class="nav-tab" data-mode="file">工作区文件</button>
      </nav>
      <select class="file-select" id="fileSelect" style="display:none;"></select>
      <div class="view-switch" id="viewSwitcher">
        <button class="vs-btn active" data-view="read">阅读</button>
        <button class="vs-btn" data-view="richdiff">修订对比</button>
        <button class="vs-btn" data-view="rawdiff">源码 Diff</button>
      </div>
    </div>

    <div class="top-right">
      <button class="btn" id="exportBtn">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        导出 .md
      </button>
      <button class="btn btn-icon" id="themeBtn" title="切换深浅主题" aria-label="切换深浅主题">
        <svg id="themeIcon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      </button>
    </div>
  </header>

  <div class="main">
    <aside class="left-rail">
      <div class="rail-head">
        <div class="rail-head-row">
          <span>大纲</span>
          <span id="readProgressText">0 / 0</span>
        </div>
        <div class="progress-track"><div class="progress-fill" id="readProgressFill"></div></div>
      </div>
      <div class="outline-list" id="outlineList"></div>
    </aside>

    <main class="canvas-wrap" id="canvasWrap">
      <div class="diff-toolbar" id="diffToolbar">
        <label style="cursor:pointer;user-select:none;display:inline-flex;align-items:center;gap:5px;">
          <input type="checkbox" id="onlyChangesToggle" /> 仅看变更上下文
        </label>
      </div>
      <div class="doc-inner" id="docContainer"></div>
    </main>

    <aside class="right-rail">
      <div class="right-tabs">
        <button class="rtab active" data-rtab="annotations">
          批注 <span class="tab-count" id="annCount">0</span>
        </button>
        <button class="rtab" data-rtab="verify">
          核销 <span class="tab-count" id="verifyCount">0</span>
        </button>
      </div>

      <div class="ann-filters" id="annotationFilters" role="group" aria-label="批注严重度筛选">
        <button class="btn btn-sm" data-ann-filter="all" aria-pressed="true">全部</button>
        <button class="btn btn-sm" data-ann-filter="must" aria-pressed="false">必改</button>
        <button class="btn btn-sm" data-ann-filter="suggest" aria-pressed="false">建议</button>
        <button class="btn btn-sm" data-ann-filter="keep" aria-pressed="false">保留</button>
      </div>
      <div class="right-scroll" id="rightList"></div>

      <div class="right-footer">
        <div class="preview-bar" id="previewBar" style="display:none;">
          <span class="preview-trigger" id="previewToggle">
            <span id="previewChevron">▸</span> 预览结构化指令
          </span>
          <button class="btn btn-ghost btn-sm" id="copyPromptBtn">复制</button>
        </div>
        <div class="preview-box" id="previewBox"></div>
        <input class="general-note" id="generalNote" placeholder="补充总体说明…" />
        <button class="btn btn-primary submit-btn" id="submitBtn">添加批注后发送</button>
      </div>
    </aside>
  </div>
</div>

<template id="annotationEditorTemplate">
  <form class="ann-edit">
    <textarea class="pop-textarea" name="comment" aria-label="批注内容" required></textarea>
    <div class="ann-edit-actions">
      <select class="file-select" name="severity" aria-label="批注严重度">
        <option value="must">必改</option>
        <option value="suggest">建议</option>
        <option value="keep">保留</option>
      </select>
      <button class="btn btn-sm" type="button" data-cancel-edit>取消</button>
      <button class="btn btn-primary btn-sm" type="submit">保存</button>
    </div>
  </form>
</template>

<!-- Step 1: Minimal floating selection toolbar -->
<div class="mini-bar" id="miniBar">
  <button class="mini-btn" data-mini="must"><span class="sev-dot must"></span>必改</button>
  <button class="mini-btn" data-mini="suggest"><span class="sev-dot suggest"></span>建议</button>
  <button class="mini-btn" data-mini="keep"><span class="sev-dot keep"></span>保留</button>
  <span class="mini-sep"></span>
  <button class="mini-btn" data-mini="ask">问 AI</button>
</div>

<!-- Step 2: Clean Popover Composer -->
<div class="popover" id="popover">
  <div class="pop-head">
    <div class="pop-tabs">
      <button class="pop-tab active" data-poptab="annotate">批注</button>
      <button class="pop-tab" data-poptab="ask">问这一段</button>
    </div>
    <button class="btn btn-icon btn-sm" id="popCloseBtn" aria-label="关闭">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
  </div>
  <div class="pop-quote" id="popQuote"></div>

  <div id="popAnnotatePane" style="display:flex;flex-direction:column;gap:8px;">
    <div class="sev-row">
      <button class="sev-btn active must" data-sev="must"><span class="sev-dot must"></span>必改</button>
      <button class="sev-btn suggest" data-sev="suggest"><span class="sev-dot suggest"></span>建议</button>
      <button class="sev-btn keep" data-sev="keep"><span class="sev-dot keep"></span>保留</button>
    </div>
    <textarea class="pop-textarea" id="popComment" placeholder="输入修改要求或保留说明…"></textarea>
    <div class="pop-actions">
      <button class="btn btn-sm" id="popCancelBtn">取消</button>
      <button class="btn btn-primary btn-sm" id="popSaveBtn">保存</button>
    </div>
  </div>

  <div id="popAskPane" style="display:none;flex-direction:column;gap:8px;">
    <textarea class="pop-textarea" id="popQuestion" style="min-height:58px;" placeholder="针对选区提问，不写入主会话…"></textarea>
    <div class="ask-answer" id="popAskAnswer"></div>
    <div class="pop-actions">
      <button class="btn btn-sm" id="popConvertBtn" style="display:none;">转为批注</button>
      <button class="btn btn-primary btn-sm" id="popAskBtn">提问</button>
    </div>
  </div>
</div>

<div class="notice" id="notice"></div>

<script>
(() => {
  const TOKEN = ${safeToken};
  const DEMO_MODE = ${safeDemo};
  const EDIT_LOCKED_CONTROLS = "#modeSwitcher button, #fileSelect, #viewSwitcher button, #onlyChangesToggle, "
    + ".rtab, [data-ann-filter], [data-edit-ann], [data-del-ann], [data-verify-id], [data-reopen-note], .gutter-add, #popSaveBtn";

  const SVG_CHECK = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const SVG_CHECK_SM = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const SVG_UNDO = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>';
  const SVG_X = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const SVG_COPY = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const SVG_SUN = '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"/>';
  const SVG_MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';

  let state = null;
  let activeView = "read"; // "read" | "richdiff" | "rawdiff"
  let activeRightTab = "annotations";
  let annotationFilter = "all";
  let annotationEditor = null;
  let compiledPreview = "";
  let previewOpen = false;
  let onlyChanges = false;
  let pendingSelection = null;
  let popDraft = { quote: "", lineStart: undefined, lineEnd: undefined, filePath: undefined, severity: "must" };

  const $ = (id) => document.getElementById(id);

  function apiFetch(path, opts = {}) {
    const sep = path.includes("?") ? "&" : "?";
    return fetch(path + sep + "token=" + encodeURIComponent(TOKEN), {
      headers: { "Content-Type": "application/json", "X-Review-Token": TOKEN },
      ...opts,
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
      return data;
    });
  }

  function showNotice(msg) {
    const el = $("notice");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInlineMd(text) {
    let out = escapeHtml(text);
    out = out.replace(/\`([^\`]+)\`/g, '<code class="inline-code">$1</code>');
    out = out.replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>");
    out = out.replace(/\\*([^*]+)\\*/g, "<em>$1</em>");
    return out;
  }

  function highlightCode(raw) {
    const tokenRe = /(\\/\\/[^\\n]*|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`|\\b(?:const|let|var|function|return|if|else|for|while|async|await|import|export|from|type|interface|class|new|try|catch|throw|true|false|null|undefined)\\b|\\b\\d+(?:\\.\\d+)?\\b)/g;
    let res = "";
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(raw)) !== null) {
      res += escapeHtml(raw.slice(lastIdx, m.index));
      const tok = m[0];
      let cls = "tok-kw";
      if (tok.startsWith("//")) cls = "tok-com";
      else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("\`")) cls = "tok-str";
      else if (/^\\d/.test(tok)) cls = "tok-num";
      res += \`<span class="\${cls}">\${escapeHtml(tok)}</span>\`;
      lastIdx = tokenRe.lastIndex;
    }
    res += escapeHtml(raw.slice(lastIdx));
    return res;
  }

  function sevLabel(sev) {
    return sev === "must" ? "必改" : sev === "suggest" ? "建议" : "保留";
  }

  function currentVersionObj() {
    if (!state || !state.versions.length) return null;
    return state.versions.find((v) => v.version === state.currentVersion) || state.versions[state.versions.length - 1];
  }

  function annotationsForLine(lineStart, lineEnd) {
    if (!state) return [];
    return state.annotations.filter((a) => {
      if (a.version !== state.currentVersion) return false;
      if (typeof a.lineStart !== "number") return false;
      const aEnd = a.lineEnd || a.lineStart;
      return a.lineStart <= lineEnd && aEnd >= lineStart;
    });
  }

  function renderMdLineInner(raw) {
    const trimmed = raw.trim();
    const hMatch = raw.match(/^(#{1,3})\\s+(.+)$/);
    if (hMatch) return \`<div class="md-h\${hMatch[1].length}">\${formatInlineMd(hMatch[2])}</div>\`;
    if (/^>\\s?/.test(trimmed)) return \`<div class="md-quote">\${formatInlineMd(trimmed.replace(/^>\\s?/, ""))}</div>\`;
    if (/^[-*]\\s+\\[( |x|X)\\]\\s+/.test(trimmed)) {
      const checked = /^[-*]\\s+\\[(x|X)\\]/.test(trimmed);
      const body = trimmed.replace(/^[-*]\\s+\\[( |x|X)\\]\\s+/, "");
      return \`<div class="md-p">\${checked ? "[x]" : "[ ]"} \${formatInlineMd(body)}</div>\`;
    }
    if (/^[-*]\\s+/.test(trimmed) || /^\\d+\\.\\s+/.test(trimmed)) {
      const body = trimmed.replace(/^(?:[-*]|\\d+\\.)\\s+/, "");
      return \`<div class="md-li">\${formatInlineMd(body)}</div>\`;
    }
    return \`<div class="md-p">\${formatInlineMd(raw)}</div>\`;
  }

  function renderMarkdownDocument(ver, diffAnnotationsMap) {
    const lines = (ver.content || "").split(/\\r?\\n/);
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed) { i++; continue; }

      // Inject any deleted lines from previous version right before this newLine in richdiff mode
      if (diffAnnotationsMap && diffAnnotationsMap.delsBefore.has(i + 1)) {
        const deletedLines = diffAnnotationsMap.delsBefore.get(i + 1);
        for (const dl of deletedLines) {
          if (!dl.trim() || dl.trim().startsWith("\`\`\`")) continue;
          blocks.push(\`<div class="md-block rev-del" data-line-start="\${i + 1}" data-line-end="\${i + 1}" data-raw="\${escapeHtml(dl)}">\${renderMdLineInner(dl)}</div>\`);
        }
      }

      if (trimmed.startsWith("\`\`\`")) {
        const lang = trimmed.slice(3).trim().toLowerCase();
        const startLine = i + 1;
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("\`\`\`")) {
          codeLines.push(lines[i]);
          i++;
        }
        const endLine = i + 1;
        i++;
        const codeText = codeLines.join("\\n");
        const anns = annotationsForLine(startLine, endLine);
        const isAdded = diffAnnotationsMap && Array.from({ length: endLine - startLine + 1 }, (_, k) => startLine + k).some((ln) => diffAnnotationsMap.addedLines.has(ln));
        const extraCls = anns[0] ? (" has-" + anns[0].severity) : (isAdded ? " rev-add" : "");
        const badges = anns.map((a) => \`<span class="ann-tag \${a.severity}" data-jump-ann="\${a.id}">#\${a.index}</span>\`).join("");

        if (lang === "mermaid") {
          blocks.push(\`
            <div class="md-block\${extraCls}" data-line-start="\${startLine}" data-line-end="\${endLine}" data-raw="\${escapeHtml(codeText)}">
              <button class="gutter-add" title="批注图表">+</button>
              <div class="block-badges">\${badges}</div>
              <div class="mermaid-box" data-mermaid-src="\${escapeHtml(codeText)}"><pre class="mermaid">\${escapeHtml(codeText)}</pre></div>
            </div>\`);
        } else {
          blocks.push(\`
            <div class="md-block\${extraCls}" data-line-start="\${startLine}" data-line-end="\${endLine}" data-raw="\${escapeHtml(codeText)}">
              <button class="gutter-add" title="批注代码块">+</button>
              <div class="block-badges">\${badges}</div>
              <div class="md-code">
                <div class="md-code-head">
                  <span>\${escapeHtml(lang || "text")}</span>
                  <button class="copy-code-btn" data-copy-code="\${escapeHtml(codeText)}">\${SVG_COPY} 复制</button>
                </div>
                <pre>\${highlightCode(codeText)}</pre>
              </div>
            </div>\`);
        }
        continue;
      }

      if (trimmed.includes("|") && i + 1 < lines.length && /^\\|?[\\s:-]+\\|[\\s|:-]+$/.test(lines[i + 1].trim())) {
        const startLine = i + 1;
        const headerCells = trimmed.replace(/^\\||\\|$/g, "").split("|").map((c) => c.trim());
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().includes("|")) {
          rows.push({
            line: i + 1,
            cells: lines[i].trim().replace(/^\\||\\|$/g, "").split("|").map((c) => c.trim()),
          });
          i++;
        }
        const endLine = i;
        const anns = annotationsForLine(startLine, endLine);
        const sevCls = anns[0] ? " has-" + anns[0].severity : "";
        const badges = anns.map((a) => \`<span class="ann-tag \${a.severity}" data-jump-ann="\${a.id}">#\${a.index}</span>\`).join("");
        const thead = "<tr>" + headerCells.map((c) => "<th>" + formatInlineMd(c) + "</th>").join("") + "</tr>";
        const tbody = rows.map((r) => {
          const rowCls = diffAnnotationsMap && diffAnnotationsMap.addedLines.has(r.line) ? ' style="background:var(--add-bg)"' : "";
          return \`<tr\${rowCls}>\` + r.cells.map((c) => "<td>" + formatInlineMd(c) + "</td>").join("") + "</tr>";
        }).join("");
        blocks.push(\`
          <div class="md-block\${sevCls}" data-line-start="\${startLine}" data-line-end="\${endLine}" data-raw="\${escapeHtml(headerCells.join(" | "))}">
            <button class="gutter-add" title="批注表格">+</button>
            <div class="block-badges">\${badges}</div>
            <table class="md-table"><thead>\${thead}</thead><tbody>\${tbody}</tbody></table>
          </div>\`);
        continue;
      }

      const lineNo = i + 1;
      const anns = annotationsForLine(lineNo, lineNo);
      const isAdded = diffAnnotationsMap && diffAnnotationsMap.addedLines.has(lineNo);
      const hCls = /^#\\s+/.test(raw) ? " is-h1" : /^#{2,3}\\s+/.test(raw) ? " is-heading" : "";
      const extraCls = (anns[0] ? (" has-" + anns[0].severity) : (isAdded ? " rev-add" : "")) + hCls;
      const badges = anns.map((a) => \`<span class="ann-tag \${a.severity}" data-jump-ann="\${a.id}">#\${a.index}</span>\`).join("");
      blocks.push(\`
        <div class="md-block\${extraCls}" data-line-start="\${lineNo}" data-line-end="\${lineNo}" data-raw="\${escapeHtml(raw)}">
          <button class="gutter-add" title="批注第 \${lineNo} 行">+</button>
          <div class="block-badges">\${badges}</div>
          \${renderMdLineInner(raw)}
        </div>\`);
      i++;
    }

    if (diffAnnotationsMap && diffAnnotationsMap.delsTail.length) {
      for (const dl of diffAnnotationsMap.delsTail) {
        if (!dl.trim()) continue;
        blocks.push(\`<div class="md-block rev-del" data-line-start="\${lines.length}" data-line-end="\${lines.length}" data-raw="\${escapeHtml(dl)}">\${renderMdLineInner(dl)}</div>\`);
      }
    }

    return blocks.join("") || '<div class="empty-state"><strong>暂无内容</strong>在终端 Pi 中发起对话，或切换到 Git Diff / 工作区文件。</div>';
  }

  function buildRichDiffIndex(ver) {
    const addedLines = new Set();
    const delsBefore = new Map();
    const delsTail = [];
    const diff = ver.diffFromPrev || [];
    let pendingDels = [];
    for (const d of diff) {
      if (d.type === "del") {
        pendingDels.push(d.text);
      } else {
        if (pendingDels.length > 0 && d.newLine) {
          delsBefore.set(d.newLine, pendingDels);
          pendingDels = [];
        }
        if (d.type === "add" && d.newLine) {
          addedLines.add(d.newLine);
        }
      }
    }
    if (pendingDels.length) delsTail.push(...pendingDels);
    return { addedLines, delsBefore, delsTail };
  }

  function renderCodeOrGitDiff(ver) {
    if (!ver.content || !ver.content.trim()) {
      const msg = state.mode === "diff"
        ? "<strong>当前工作区无未提交改动</strong>修改文件后刷新，或切换审阅 AI 最新回复 / 工作区文件。"
        : "<strong>文件内容为空</strong>";
      return \`<div class="empty-state">\${msg}</div>\`;
    }
    const lines = ver.content.split(/\\r?\\n/);
    const isDiff = state.mode === "diff";
    let currentFile = ver.sourcePath || "";
    const rows = lines.map((line, idx) => {
      const lineNo = idx + 1;
      let cls = "";
      let sign = "";
      let display = line;
      if (isDiff) {
        const fm = line.match(/^diff --git a\\/.+? b\\/(.+)$/);
        if (fm) { currentFile = fm[1]; cls = "diff-file"; }
        else if (line.startsWith("@@")) cls = "diff-hunk";
        else if (line.startsWith("+") && !line.startsWith("+++")) { cls = "diff-add"; sign = "+"; display = line.slice(1); }
        else if (line.startsWith("-") && !line.startsWith("---")) { cls = "diff-del"; sign = "-"; display = line.slice(1); }
      }
      const anns = annotationsForLine(lineNo, lineNo);
      const sevCls = anns[0] ? " has-" + anns[0].severity : "";
      const badges = anns.map((a) => \`<span class="ann-tag \${a.severity}" data-jump-ann="\${a.id}">#\${a.index}</span>\`).join(" ");
      return \`
        <tr class="code-row \${cls}\${sevCls}" data-line-start="\${lineNo}" data-line-end="\${lineNo}" data-file="\${escapeHtml(currentFile)}" data-raw="\${escapeHtml(line)}">
          <td class="ln-cell">\${lineNo}</td>
          \${isDiff ? \`<td class="sign-cell">\${sign}</td>\` : ""}
          <td class="act-cell"><button class="gutter-add" title="批注第 \${lineNo} 行">+</button></td>
          <td class="code-cell">\${escapeHtml(display)} \${badges}</td>
        </tr>\`;
    });
    return '<table class="code-table"><tbody>' + rows.join("") + "</tbody></table>";
  }

  function renderRawVersionDiff(ver) {
    const diff = ver.diffFromPrev || [];
    if (!diff.length) {
      return '<div class="empty-state"><strong>暂无版本差异</strong></div>';
    }
    const indicesToShow = new Set();
    if (onlyChanges) {
      diff.forEach((d, idx) => {
        if (d.type !== "context") {
          for (let k = Math.max(0, idx - 3); k <= Math.min(diff.length - 1, idx + 3); k++) indicesToShow.add(k);
        }
      });
    }
    const rows = [];
    let skipped = false;
    diff.forEach((d, idx) => {
      if (onlyChanges && !indicesToShow.has(idx)) {
        if (!skipped) {
          rows.push('<tr class="code-row diff-hunk"><td class="ln-cell">…</td><td class="ln-cell">…</td><td class="sign-cell"></td><td class="act-cell"></td><td class="code-cell">折叠未变更行</td></tr>');
          skipped = true;
        }
        return;
      }
      skipped = false;
      const cls = d.type === "add" ? "diff-add" : d.type === "del" ? "diff-del" : "";
      const sign = d.type === "add" ? "+" : d.type === "del" ? "-" : "";
      const lineRef = d.newLine || d.oldLine || (idx + 1);
      rows.push(\`
        <tr class="code-row \${cls}" data-line-start="\${lineRef}" data-line-end="\${lineRef}" data-raw="\${escapeHtml(d.text)}">
          <td class="ln-cell">\${d.oldLine ?? ""}</td>
          <td class="ln-cell">\${d.newLine ?? ""}</td>
          <td class="sign-cell">\${sign}</td>
          <td class="act-cell"><button class="gutter-add" title="批注此行">+</button></td>
          <td class="code-cell">\${escapeHtml(d.text)}</td>
        </tr>\`);
    });
    return '<table class="code-table"><tbody>' + rows.join("") + "</tbody></table>";
  }

  async function renderMermaidBlocks() {
    if (!window.mermaid) return;
    const boxes = Array.from(document.querySelectorAll(".mermaid-box[data-mermaid-src]"));
    if (!boxes.length) return;
    const isDark = document.documentElement.dataset.theme === "dark";
    window.mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      themeVariables: isDark
        ? {
            background: "#1a1917",
            primaryColor: "#262420",
            primaryTextColor: "#ece8e1",
            primaryBorderColor: "#57534e",
            lineColor: "#a8a29e",
            secondaryColor: "#22201d",
            tertiaryColor: "#1a1917",
            edgeLabelBackground: "#1a1917",
            fontFamily: "system-ui, sans-serif",
          }
        : {
            background: "#fbfaf7",
            primaryColor: "#f4f1ea",
            primaryTextColor: "#1c1917",
            primaryBorderColor: "#cfc7ba",
            lineColor: "#57534e",
            secondaryColor: "#fbfaf7",
            tertiaryColor: "#fffdf9",
            edgeLabelBackground: "#fbfaf7",
            fontFamily: "system-ui, sans-serif",
          },
    });

    for (let idx = 0; idx < boxes.length; idx++) {
      const box = boxes[idx];
      const src = box.dataset.mermaidSrc || "";
      try {
        const id = "mmd-" + Date.now() + "-" + idx;
        const { svg } = await window.mermaid.render(id, src);
        box.innerHTML = svg;
      } catch {
        box.innerHTML = \`<pre style="text-align:left;margin:0;font-size:12px;">\${escapeHtml(src)}</pre>\`;
      }
    }
  }

  function renderAll() {
    if (!state) return;
    const ver = currentVersionObj();

    $("docTitle").textContent = state.mode === "file" && state.targetPath ? state.targetPath : state.workspaceName;
    $("busyTag").classList.toggle("show", !!state.agentBusy);
    if (state.agentStatusText) $("busyText").textContent = state.agentStatusText;

    // Mode tabs
    document.querySelectorAll("#modeSwitcher .nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === state.mode);
    });

    // File selector
    const fsel = $("fileSelect");
    if (state.mode === "file") {
      fsel.style.display = "inline-block";
      fsel.innerHTML = (state.availableFiles || []).map((f) =>
        \`<option value="\${escapeHtml(f)}" \${f === state.targetPath ? "selected" : ""}>\${escapeHtml(f)}</option>\`
      ).join("");
    } else {
      fsel.style.display = "none";
    }

    // View switch (ONLY shown when V2+ exists)
    const hasRevision = ver && Array.isArray(ver.diffFromPrev) && ver.diffFromPrev.length > 0;
    const isRichDoc = state.mode === "last" || (state.mode === "file" && /\\.md$/i.test(ver?.sourcePath || ""));
    $("viewSwitcher").classList.toggle("show", Boolean(hasRevision));
    if (!hasRevision && activeView !== "read") activeView = "read";
    document.querySelectorAll("#viewSwitcher .vs-btn").forEach((b) => {
      if (b.dataset.view === "richdiff") b.style.display = isRichDoc ? "inline-flex" : "none";
      b.classList.toggle("active", b.dataset.view === activeView);
    });
    $("diffToolbar").classList.toggle("show", activeView === "rawdiff");

    // Outline
    const outline = ver ? ver.outline : [];
    const readSet = new Set(state.readOutlineIds || []);
    const readCount = outline.filter((o) => readSet.has(o.id)).length;
    $("readProgressText").textContent = \`\${readCount} / \${outline.length}\`;
    $("readProgressFill").style.width = outline.length ? Math.round((readCount / outline.length) * 100) + "%" : "0%";
    $("outlineList").innerHTML = outline.map((item) => {
      const isRead = readSet.has(item.id);
      const pad = Math.max(0, (item.level - 1) * 10);
      return \`
        <div class="outline-item \${isRead ? "read" : ""}" style="padding-left:\${8 + pad}px" data-line="\${item.line}" data-oid="\${item.id}">
          <span class="outline-check" data-toggle-read="\${item.id}" title="标记已阅">\${SVG_CHECK}</span>
          <span class="outline-label" title="\${escapeHtml(item.label)}">\${escapeHtml(item.label)}</span>
          \${item.meta ? \`<span class="outline-meta">\${escapeHtml(item.meta)}</span>\` : ""}
        </div>\`;
    }).join("") || '<div class="empty-state" style="padding:24px 8px;">暂无大纲</div>';

    // Document Canvas
    if (!ver) {
      $("docContainer").innerHTML = '<div class="empty-state"><strong>暂无内容</strong></div>';
    } else if (activeView === "rawdiff") {
      $("docContainer").innerHTML = renderRawVersionDiff(ver);
    } else if (activeView === "richdiff" && isRichDoc) {
      $("docContainer").innerHTML = renderMarkdownDocument(ver, buildRichDiffIndex(ver));
    } else if (isRichDoc) {
      $("docContainer").innerHTML = renderMarkdownDocument(ver, null);
    } else {
      $("docContainer").innerHTML = renderCodeOrGitDiff(ver);
    }

    // Right sidebar
    const pendingVerify = state.verificationList.filter((v) => v.status === "pending").length;
    $("annCount").textContent = String(state.annotations.length);
    $("verifyCount").textContent = String(state.verificationList.length);
    $("verifyCount").classList.toggle("has-pending", pendingVerify > 0);

    document.querySelectorAll(".rtab").forEach((t) => {
      t.classList.toggle("active", t.dataset.rtab === activeRightTab);
    });

    renderRightList();

    // Preview bar
    if (!compiledPreview) previewOpen = false;
    $("previewBar").style.display = compiledPreview ? "flex" : "none";
    $("previewBox").textContent = compiledPreview;
    $("previewBox").classList.toggle("open", Boolean(compiledPreview && previewOpen));
    $("previewChevron").textContent = previewOpen ? "▾" : "▸";

    // Sync theme icon
    const isDark = document.documentElement.dataset.theme === "dark";
    $("themeIcon").innerHTML = isDark ? SVG_SUN : SVG_MOON;

    void renderMermaidBlocks();
  }

  function renderRightList() {
    const list = $("rightList");
    const filters = $("annotationFilters");
    filters.hidden = activeRightTab !== "annotations";
    filters.querySelectorAll("[data-ann-filter]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.annFilter === annotationFilter));
    });

    // Keep the form and its draft when an SSE update replaces the cards.
    const focusedControl = annotationEditor?.form.contains(document.activeElement) ? document.activeElement : null;
    if (activeRightTab === "annotations") {
      const annotations = annotationFilter === "all"
        ? state.annotations
        : state.annotations.filter((ann) => ann.severity === annotationFilter || ann.id === annotationEditor?.id);
      if (!annotations.length) {
        list.innerHTML = state.annotations.length
          ? '<div class="empty-state"><strong>此严重度暂无批注</strong></div>'
          : '<div class="empty-state"><strong>暂无批注</strong>划选正文或点击行首 + 即可添加。</div>';
      } else {
        list.innerHTML = annotations.map((ann) => {
          const editing = annotationEditor?.id === ann.id;
          const loc = ann.lineStart ? ("L" + ann.lineStart + (ann.lineEnd && ann.lineEnd > ann.lineStart ? "-" + ann.lineEnd : "")) : "选区";
          return \`
            <div class="ann-card \${ann.severity}" data-jump-line="\${ann.lineStart || 1}">
              <div class="ann-card-head">
                <div class="ann-card-meta">
                  <strong>#\${ann.index}</strong>
                  <span class="sev-dot \${ann.severity}"></span>
                  <span>\${sevLabel(ann.severity)}</span>
                  <span>· \${loc}</span>
                </div>
                <div class="ann-card-actions">
                  \${editing ? "" : \`<button class="btn btn-ghost btn-sm" data-edit-ann="\${ann.id}">编辑</button>\`}
                  <button class="btn btn-icon btn-sm" data-del-ann="\${ann.id}" title="删除" aria-label="删除批注">\${SVG_X}</button>
                </div>
              </div>
              <div class="ann-quote">\${escapeHtml(ann.quote)}</div>
              \${editing ? '<div data-editor-slot></div>' : \`<div class="ann-comment">\${escapeHtml(ann.comment)}</div>\`}
            </div>\`;
        }).join("");
      }
      if (annotationEditor) {
        const slot = list.querySelector("[data-editor-slot]");
        if (slot) slot.replaceWith(annotationEditor.form);
        else list.append(annotationEditor.form);
        focusedControl?.focus({ preventScroll: true });
      }
    } else {
      if (!state.verificationList.length) {
        list.innerHTML = '<div class="empty-state"><strong>暂无核销项</strong>发送批注并收到修订版后，上轮批注会列于此逐条核对。</div>';
      } else {
        list.innerHTML = state.verificationList.map((item) => {
          const ann = item.annotation;
          return \`
            <div class="ann-card \${ann.severity}" data-jump-line="\${ann.lineStart || 1}">
              <div class="ann-card-head">
                <div class="ann-card-meta">
                  <strong>#\${ann.index}</strong>
                  <span class="sev-dot \${ann.severity}"></span>
                  <span>\${sevLabel(ann.severity)}</span>
                  <span>· V\${item.fromVersion}\${ann.lineStart ? " L" + ann.lineStart : ""}</span>
                </div>
              </div>
              <div class="ann-quote">\${escapeHtml(ann.quote)}</div>
              <div class="ann-comment">\${escapeHtml(ann.comment)}</div>
              <div class="verify-actions">
                <button class="v-btn \${item.status === "verified" ? "verified-active" : ""}" data-verify-id="\${item.id}" data-vstatus="verified">\${SVG_CHECK_SM} 已落实</button>
                <button class="v-btn \${item.status === "reopen" ? "reopen-active" : ""}" data-verify-id="\${item.id}" data-vstatus="reopen">\${SVG_UNDO} 未到位</button>
              </div>
              \${item.status === "reopen" ? \`<input class="reopen-input" data-reopen-note="\${item.id}" value="\${escapeHtml(item.reopenNote || "")}" placeholder="补充未到位说明…" />\` : ""}
            </div>\`;
        }).join("");
      }
    }

    const editing = Boolean(annotationEditor);
    document.querySelectorAll(EDIT_LOCKED_CONTROLS).forEach((control) => { control.disabled = editing; });

    const reopenedCount = state.verificationList.filter((v) => v.status === "reopen").length;
    const totalToSend = state.annotations.length + reopenedCount;
    const hasNote = Boolean($("generalNote").value.trim());
    const submitBtn = $("submitBtn");
    submitBtn.disabled = editing || state.agentBusy || (totalToSend === 0 && !hasNote);
    if (state.agentBusy) {
      submitBtn.textContent = "修订中…";
    } else if (totalToSend > 0) {
      submitBtn.textContent = DEMO_MODE ? \`发送 \${totalToSend} 条批注（演示修订）\` : \`发送 \${totalToSend} 条批注给 Pi\`;
    } else if (hasNote) {
      submitBtn.textContent = "发送总体说明";
    } else {
      submitBtn.textContent = "添加批注后发送";
    }
  }

  function jumpToLine(lineNo) {
    if (annotationEditor) return;
    const target = document.querySelector(\`[data-line-start="\${lineNo}"]\`)
      || Array.from(document.querySelectorAll("[data-line-start]")).find((el) => Number(el.dataset.lineStart) >= lineNo);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
  }

  function hideMiniBar() {
    $("miniBar").classList.remove("open");
    pendingSelection = null;
  }

  function showMiniBar(rect, draft) {
    pendingSelection = { rect, draft };
    const bar = $("miniBar");
    bar.classList.add("open");
    const bw = bar.offsetWidth || 220;
    const top = Math.max(54, rect.top - 40);
    const left = Math.min(window.innerWidth - bw - 12, Math.max(12, rect.left + (rect.width - bw) / 2));
    bar.style.top = top + "px";
    bar.style.left = left + "px";
  }

  function openPopover(rect, draft, initialTab = "annotate", initialSeverity = "must") {
    hideMiniBar();
    popDraft = { ...draft, severity: initialSeverity };
    const pop = $("popover");
    $("popQuote").textContent = (draft.lineStart ? \`L\${draft.lineStart} · \` : "") + (draft.quote || "").trim();
    $("popComment").value = "";
    $("popQuestion").value = "";
    $("popAskAnswer").textContent = "";
    $("popAskAnswer").classList.remove("open");
    $("popConvertBtn").style.display = "none";
    setPopTab(initialTab);
    setSeverity(initialSeverity);

    const top = Math.min(window.innerHeight - 310, Math.max(56, rect.bottom + 8));
    const left = Math.min(window.innerWidth - 396, Math.max(16, rect.left));
    pop.style.top = top + "px";
    pop.style.left = left + "px";
    pop.classList.add("open");
    setTimeout(() => (initialTab === "ask" ? $("popQuestion") : $("popComment")).focus(), 20);
  }

  function closePopover() {
    $("popover").classList.remove("open");
  }

  function setPopTab(tab) {
    document.querySelectorAll(".pop-tab").forEach((b) => b.classList.toggle("active", b.dataset.poptab === tab));
    $("popAnnotatePane").style.display = tab === "annotate" ? "flex" : "none";
    $("popAskPane").style.display = tab === "ask" ? "flex" : "none";
  }

  function setSeverity(sev) {
    popDraft.severity = sev;
    document.querySelectorAll(".sev-btn").forEach((b) => b.classList.toggle("active", b.dataset.sev === sev));
  }

  async function refreshState() {
    const res = await apiFetch("/api/state");
    state = res.state;
    compiledPreview = res.compiledPreview || "";
    renderAll();
  }

  async function saveAnnotation() {
    if (annotationEditor) return;
    const comment = $("popComment").value.trim();
    if (!comment) { showNotice("请输入批注内容"); return; }
    const res = await apiFetch("/api/annotations", {
      method: "POST",
      body: JSON.stringify({
        action: "add",
        severity: popDraft.severity,
        quote: popDraft.quote,
        comment,
        lineStart: popDraft.lineStart,
        lineEnd: popDraft.lineEnd,
        filePath: popDraft.filePath,
      }),
    });
    state = res.state;
    compiledPreview = res.compiledPreview || "";
    activeRightTab = "annotations";
    closePopover();
    renderAll();
    showNotice("已保存批注 #" + state.annotations[state.annotations.length - 1].index);
  }

  document.addEventListener("click", async (e) => {
    const target = e.target;
    if (annotationEditor && target.closest(EDIT_LOCKED_CONTROLS + ", [data-toggle-read]")) return;

    // Mini selection bar action
    const miniBtn = target.closest("[data-mini]");
    if (miniBtn && pendingSelection) {
      const act = miniBtn.dataset.mini;
      const { rect, draft } = pendingSelection;
      if (act === "ask") openPopover(rect, draft, "ask", "must");
      else openPopover(rect, draft, "annotate", act);
      return;
    }

    if (!target.closest("#miniBar") && !window.getSelection()?.toString().trim()) {
      hideMiniBar();
    }

    // Copy code block
    const copyCodeBtn = target.closest("[data-copy-code]");
    if (copyCodeBtn) {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(copyCodeBtn.dataset.copyCode || "");
        showNotice("代码已复制");
      } catch {
        showNotice("复制失败");
      }
      return;
    }

    // Mode switch
    const modeBtn = target.closest("#modeSwitcher .nav-tab");
    if (modeBtn) {
      closePopover(); hideMiniBar();
      try {
        const res = await apiFetch("/api/switch", {
          method: "POST",
          body: JSON.stringify({ mode: modeBtn.dataset.mode }),
        });
        state = res.state; compiledPreview = res.compiledPreview || "";
        if (!annotationEditor) {
          activeView = "read";
          activeRightTab = state.verificationList.some((v) => v.status === "pending") ? "verify" : "annotations";
        }
        renderAll();
      } catch (err) { showNotice(err.message); }
      return;
    }

    // View switch
    const vsBtn = target.closest("#viewSwitcher .vs-btn");
    if (vsBtn) {
      activeView = vsBtn.dataset.view;
      renderAll();
      return;
    }

    // Right tab
    const rtab = target.closest(".rtab");
    if (rtab) {
      activeRightTab = rtab.dataset.rtab;
      renderAll();
      return;
    }

    // Outline toggle read
    const readCheck = target.closest("[data-toggle-read]");
    if (readCheck) {
      e.stopPropagation();
      const res = await apiFetch("/api/annotations", {
        method: "POST",
        body: JSON.stringify({ action: "toggleRead", outlineId: readCheck.dataset.toggleRead }),
      });
      state = res.state;
      renderAll();
      return;
    }

    // Outline jump
    const outlineItem = target.closest(".outline-item");
    if (outlineItem) {
      jumpToLine(Number(outlineItem.dataset.line));
      return;
    }

    // Gutter +
    const gutterBtn = target.closest(".gutter-add");
    if (gutterBtn) {
      e.stopPropagation();
      const block = gutterBtn.closest("[data-line-start]");
      if (!block) return;
      openPopover(gutterBtn.getBoundingClientRect(), {
        quote: block.dataset.raw || block.textContent.trim(),
        lineStart: Number(block.dataset.lineStart),
        lineEnd: Number(block.dataset.lineEnd || block.dataset.lineStart),
        filePath: block.dataset.file || state.targetPath,
      });
      return;
    }

    const editBtn = target.closest("[data-edit-ann]");
    if (editBtn) {
      const ann = state.annotations.find((a) => a.id === editBtn.dataset.editAnn);
      if (!ann) return;
      const form = $("annotationEditorTemplate").content.firstElementChild.cloneNode(true);
      form.elements.comment.value = ann.comment;
      form.elements.severity.value = ann.severity;
      hideMiniBar();
      annotationEditor = { id: ann.id, form, saving: false };
      renderRightList();
      form.elements.comment.focus();
      return;
    }

    if (target.closest("[data-cancel-edit]")) {
      if (!annotationEditor || annotationEditor.saving) return;
      const { id } = annotationEditor;
      annotationEditor = null;
      renderRightList();
      $("rightList").querySelector(\`[data-edit-ann="\${id}"]\`)?.focus();
      return;
    }

    // Delete annotation
    const delBtn = target.closest("[data-del-ann]");
    if (delBtn) {
      e.stopPropagation();
      const res = await apiFetch("/api/annotations", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id: delBtn.dataset.delAnn }),
      });
      state = res.state; compiledPreview = res.compiledPreview || "";
      renderAll();
      return;
    }

    // Verify item
    const vBtn = target.closest("[data-verify-id]");
    if (vBtn) {
      e.stopPropagation();
      const res = await apiFetch("/api/annotations", {
        method: "POST",
        body: JSON.stringify({ action: "verify", id: vBtn.dataset.verifyId, status: vBtn.dataset.vstatus }),
      });
      state = res.state; compiledPreview = res.compiledPreview || "";
      renderAll();
      return;
    }

    // Jump from card
    const card = target.closest(".ann-card");
    if (card && !target.closest("input, button, .ann-edit")) {
      jumpToLine(Number(card.dataset.jumpLine || 1));
      return;
    }

    // Popover tabs / severity
    const popTab = target.closest(".pop-tab");
    if (popTab) { setPopTab(popTab.dataset.poptab); return; }
    const sevBtn = target.closest(".sev-btn");
    if (sevBtn) { setSeverity(sevBtn.dataset.sev); return; }
  });

  // Two-step text selection -> sleek mini bar first
  $("docContainer").addEventListener("mouseup", () => {
    if (annotationEditor) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length < 2) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const block = node && node.closest ? node.closest("[data-line-start]") : null;
    if (!block) return;
    showMiniBar(range.getBoundingClientRect(), {
      quote: text,
      lineStart: Number(block.dataset.lineStart),
      lineEnd: Number(block.dataset.lineEnd || block.dataset.lineStart),
      filePath: block.dataset.file || state.targetPath,
    });
  });

  $("annotationFilters").addEventListener("click", (e) => {
    const button = e.target.closest("[data-ann-filter]");
    if (!button || !state || annotationEditor) return;
    annotationFilter = button.dataset.annFilter;
    renderRightList();
  });

  $("rightList").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editor = annotationEditor;
    if (!editor || editor.saving || e.target !== editor.form) return;
    const { id, form } = editor;
    const comment = form.elements.comment.value.trim();
    const severity = form.elements.severity.value;
    if (!comment) { showNotice("请输入批注内容"); return; }
    const controls = form.querySelectorAll("textarea, select, button");
    editor.saving = true;
    controls.forEach((control) => { control.disabled = true; });
    try {
      const res = await apiFetch("/api/annotations", {
        method: "POST",
        body: JSON.stringify({ action: "edit", id, comment, severity }),
      });
      annotationEditor = null;
      state = res.state; compiledPreview = res.compiledPreview || "";
      renderAll();
      showNotice("已更新批注");
    } catch (err) {
      showNotice(err.message);
    } finally {
      editor.saving = false;
      controls.forEach((control) => { control.disabled = false; });
    }
  });

  $("rightList").addEventListener("change", async (e) => {
    const inp = e.target.closest("[data-reopen-note]");
    if (!inp || annotationEditor) return;
    const res = await apiFetch("/api/annotations", {
      method: "POST",
      body: JSON.stringify({ action: "verify", id: inp.dataset.reopenNote, status: "reopen", reopenNote: inp.value }),
    });
    state = res.state; compiledPreview = res.compiledPreview || "";
    renderAll();
  });

  $("fileSelect").addEventListener("change", async (e) => {
    if (annotationEditor) return;
    try {
      const res = await apiFetch("/api/switch", {
        method: "POST",
        body: JSON.stringify({ mode: "file", filePath: e.target.value }),
      });
      state = res.state; compiledPreview = res.compiledPreview || "";
      activeView = "read";
      renderAll();
    } catch (err) { showNotice(err.message); }
  });

  $("onlyChangesToggle").addEventListener("change", (e) => {
    if (annotationEditor) return;
    onlyChanges = e.target.checked;
    renderAll();
  });
  $("previewToggle").addEventListener("click", () => { previewOpen = !previewOpen; renderAll(); });
  $("copyPromptBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(compiledPreview); showNotice("指令已复制"); }
    catch { showNotice("复制失败"); }
  });

  $("generalNote").addEventListener("input", () => renderAll());
  $("popCloseBtn").addEventListener("click", closePopover);
  $("popCancelBtn").addEventListener("click", closePopover);
  $("popSaveBtn").addEventListener("click", saveAnnotation);

  $("popComment").addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveAnnotation(); }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.isComposing) {
      closePopover();
      hideMiniBar();
    }
  });

  $("popAskBtn").addEventListener("click", async () => {
    const question = $("popQuestion").value.trim();
    if (!question) { showNotice("请输入问题"); return; }
    const btn = $("popAskBtn");
    btn.disabled = true; btn.textContent = "思考中…";
    try {
      const res = await apiFetch("/api/ask", {
        method: "POST",
        body: JSON.stringify({ quote: popDraft.quote, question }),
      });
      $("popAskAnswer").textContent = res.answer || "";
      $("popAskAnswer").classList.add("open");
      $("popConvertBtn").style.display = "inline-flex";
    } catch (err) {
      showNotice(err.message);
    } finally {
      btn.disabled = false; btn.textContent = "提问";
    }
  });

  $("popConvertBtn").addEventListener("click", () => {
    const q = $("popQuestion").value.trim();
    $("popComment").value = \`针对“\${q}”的修改要求：\`;
    setPopTab("annotate");
    $("popComment").focus();
  });

  $("submitBtn").addEventListener("click", async () => {
    if (annotationEditor) return;
    try {
      const res = await apiFetch("/api/submit", {
        method: "POST",
        body: JSON.stringify({ generalNote: $("generalNote").value }),
      });
      state = res.state;
      compiledPreview = res.compiledPreview || "";
      previewOpen = false;
      $("generalNote").value = "";
      renderAll();
      showNotice("已发送批注，等待修订版返回");
    } catch (err) {
      showNotice(err.message);
    }
  });

  $("exportBtn").addEventListener("click", async () => {
    try {
      const res = await apiFetch("/api/export", { method: "POST", body: "{}" });
      showNotice("已导出至 " + res.relPath);
    } catch (err) {
      showNotice(err.message);
    }
  });

  $("themeBtn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pi-review-theme", next);
    renderAll();
  });

  const savedTheme = localStorage.getItem("pi-review-theme");
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;

  const es = new EventSource("/api/events?token=" + encodeURIComponent(TOKEN));
  es.addEventListener("state", (ev) => {
    try {
      const payload = JSON.parse(ev.data);
      const prevLen = state ? state.versions.length : 0;
      const sameMode = state && state.mode === payload.state.mode && state.targetPath === payload.state.targetPath;
      state = payload.state;
      compiledPreview = payload.compiledPreview || "";
      if (!annotationEditor && sameMode && prevLen > 0 && state.versions.length > prevLen) {
        const isRichDoc = state.mode === "last" || (state.mode === "file" && /\\.md$/i.test(state.targetPath || ""));
        activeView = isRichDoc ? "richdiff" : "rawdiff";
        activeRightTab = "verify";
        showNotice("修订版 V" + state.currentVersion + " 已载入");
      }
      renderAll();
    } catch {}
  });

  window.addEventListener("mermaid-ready", () => {
    void renderMermaidBlocks();
  });

  refreshState().catch((err) => showNotice("加载失败：" + err.message));
})();
</script>
<script type="module">
  import("https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs")
    .then((m) => {
      window.mermaid = m.default;
      const ev = new Event("mermaid-ready");
      window.dispatchEvent(ev);
      const boxes = document.querySelectorAll(".mermaid-box[data-mermaid-src]");
      if (boxes.length) {
        // Trigger clean themed render via existing button or direct call
        document.getElementById("themeBtn")?.dispatchEvent(new Event("mermaid-refresh"));
      }
    })
    .catch(() => {});
</script>
</body>
</html>`;
}
