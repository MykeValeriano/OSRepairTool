import { ScriptConfig } from '../types';

/**
 * Generates a self-contained, zero-dependency, offline HTML/CSS/JS GUI (`agent/gui.html`).
 * - When served by `agent/agent.py --gui`, Python injects a per-session CSRF token and
 *   exposes `/api/*` on 127.0.0.1.
 * - When opened inside RescueDrive Studio's sandboxed preview iframe (no injected token),
 *   it runs a realistic interactive walkthrough so users can test the exact interface.
 */
export interface GuiModelOption {
  filename: string;
  sizeGB: number;
  bestFor?: string;
  description?: string;
}

const DEFAULT_PREVIEW_MODELS: GuiModelOption[] = [
  {
    filename: 'Qwen3.5-4B-Q4_K_M.gguf',
    sizeGB: 2.7,
    bestFor: 'Fast 8 GB Triage',
    description: 'Compact baseline for 8 GB RAM laptops. Fast CPU replies alongside SystemRescue copytoram.',
  },
  {
    filename: 'Qwen3.5-9B-Q4_K_M.gguf',
    sizeGB: 5.7,
    bestFor: 'All-Rounder (16 GB)',
    description: 'Balanced default for 16 GB RAM PCs. Strong tool calling and accurate log interpretation.',
  },
  {
    filename: 'Qwen3.5-35B-A3B-Q4_K_M.gguf',
    sizeGB: 20.0,
    bestFor: 'Deep Diagnostics (32 GB+)',
    description: 'MoE model (~3B active params per token) delivering high reasoning quality at fast CPU speeds.',
  },
];

export function generateAgentGuiHtml(
  config: ScriptConfig,
  previewModels: GuiModelOption[] = [],
): string {
  const safeLabel = config.volumeLabel.replace(/[<>&"']/g, '');
  const demoModels = previewModels.length > 0 ? previewModels : DEFAULT_PREVIEW_MODELS;
  const demoModelsJson = JSON.stringify(
    demoModels.map((m) => ({
      filename: m.filename,
      size_gb: Number(m.sizeGB.toFixed(1)),
      best_for: m.bestFor || '',
      description: m.description || '',
    })),
  ).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>RescueDrive Agent (${safeLabel})</title>
<style>
  :root {
    --bg: #f8fafc;
    --surface: #ffffff;
    --surface-alt: #f1f5f9;
    --border: #e2e8f0;
    --border-strong: #cbd5e1;
    --text: #0f172a;
    --text-muted: #475569;
    --text-soft: #64748b;
    --accent: #1d4ed8;
    --accent-hover: #1e40af;
    --accent-soft: #eff6ff;
    --accent-text: #1e40af;
    --ok-bg: #ecfdf5;
    --ok-border: #a7f3d0;
    --ok-text: #065f46;
    --warn-bg: #fffbeb;
    --warn-border: #fde68a;
    --warn-text: #92400e;
    --risk-bg: #fef2f2;
    --risk-border: #fecaca;
    --risk-text: #991b1b;
    --code-bg: #0f172a;
    --code-text: #e2e8f0;
    --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
    --radius: 10px;
    --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  }

  [data-theme="dark"] {
    --bg: #020617;
    --surface: #0f172a;
    --surface-alt: #1e293b;
    --border: #1e293b;
    --border-strong: #334155;
    --text: #f8fafc;
    --text-muted: #cbd5e1;
    --text-soft: #94a3b8;
    --accent: #2563eb;
    --accent-hover: #1d4ed8;
    --accent-soft: rgba(37, 99, 235, 0.16);
    --accent-text: #93c5fd;
    --ok-bg: rgba(16, 185, 129, 0.12);
    --ok-border: rgba(16, 185, 129, 0.35);
    --ok-text: #6ee7b7;
    --warn-bg: rgba(245, 158, 11, 0.12);
    --warn-border: rgba(245, 158, 11, 0.35);
    --warn-text: #fcd34d;
    --risk-bg: rgba(239, 68, 68, 0.14);
    --risk-border: rgba(239, 68, 68, 0.4);
    --risk-text: #fca5a5;
    --code-bg: #020617;
    --code-text: #e2e8f0;
    --shadow-sm: none;
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    font-family: var(--font-sans);
    background: var(--bg);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
  }

  .app {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }

  /* Sidebar */
  .sidebar {
    width: 280px;
    flex-shrink: 0;
    background: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .sb-header {
    padding: 18px 20px;
    border-bottom: 1px solid var(--border);
  }
  .sb-brand {
    font-size: 15px;
    font-weight: 700;
    letter-spacing: -0.01em;
    margin: 0;
  }
  .sb-os {
    font-size: 12px;
    color: var(--text-soft);
    margin: 4px 0 0;
  }
  .sb-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .sb-section-title {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-soft);
    margin: 0 0 8px;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .stat-box {
    background: var(--surface-alt);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 6px;
    text-align: center;
  }
  .stat-num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
  }
  .stat-lbl {
    font-size: 11px;
    color: var(--text-soft);
    margin-top: 2px;
  }
  .sb-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .sb-btn {
    width: 100%;
    text-align: left;
    padding: 9px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }
  .sb-btn:hover:not(:disabled) {
    background: var(--surface-alt);
    border-color: var(--border-strong);
  }
  .sb-btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .sb-btn.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .sb-btn.primary:hover:not(:disabled) { background: var(--accent-hover); }
  .sb-btn.resume {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent-text);
  }
  .findings-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .finding-item {
    background: var(--surface-alt);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.4;
  }
  .finding-cat {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent-text);
    margin-bottom: 2px;
  }
  .empty-note {
    font-size: 12px;
    color: var(--text-soft);
    margin: 0;
  }
  .sb-footer {
    padding: 12px 16px;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .log-name {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Main Area */
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .topbar {
    height: 56px;
    flex-shrink: 0;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 0 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .topbar-title {
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .topbar-right {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .model-trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text);
    background: var(--surface-alt);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    padding: 6px 10px;
    cursor: pointer;
    max-width: 310px;
    white-space: nowrap;
    transition: border-color 0.15s, background 0.15s;
  }
  .model-trigger:hover:not(:disabled) {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .model-trigger:disabled { opacity: 0.6; cursor: not-allowed; }
  .model-trigger-name {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .model-trigger-action {
    font-size: 11px;
    font-weight: 600;
    color: var(--accent-text);
    flex-shrink: 0;
  }

  /* Model Picker Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(2, 6, 23, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .modal-card {
    width: 100%;
    max-width: 680px;
    max-height: 85vh;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 24px 48px rgba(15, 23, 42, 0.25);
  }
  .modal-header {
    padding: 18px 20px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .modal-title {
    font-size: 16px;
    font-weight: 700;
    margin: 0;
  }
  .modal-sub {
    font-size: 12px;
    color: var(--text-soft);
    margin: 4px 0 0;
  }
  .modal-body {
    padding: 16px 20px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .model-option-card {
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 14px 16px;
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .model-option-card.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .model-option-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .model-option-name {
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 700;
    word-break: break-word;
  }
  .model-option-size {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    color: var(--text-soft);
    white-space: nowrap;
  }
  .model-option-best {
    font-size: 12px;
    font-weight: 600;
    color: var(--accent-text);
  }
  .model-option-desc {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.45;
    margin: 0;
  }
  .model-option-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
  }
  .model-active-note {
    font-size: 12px;
    font-weight: 600;
    color: var(--ok-text);
  }
  .topbar-status {
    font-size: 12px;
    color: var(--text-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mobile-menu-btn {
    display: none;
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 12px;
    cursor: pointer;
  }

  .stream {
    flex: 1;
    overflow-y: auto;
    padding: 24px;
  }
  .stream-inner {
    max-width: 840px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* Welcome Card */
  .welcome {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 28px;
    box-shadow: var(--shadow-sm);
  }
  .welcome h1 {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    margin: 0 0 8px;
  }
  .welcome p {
    font-size: 14px;
    color: var(--text-muted);
    line-height: 1.55;
    margin: 0 0 20px;
  }
  .welcome-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 20px;
  }
  .btn-primary {
    background: var(--accent);
    color: #fff;
    border: 1px solid var(--accent);
    border-radius: 8px;
    padding: 10px 16px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
  .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-secondary {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    padding: 8px 13px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }
  .btn-secondary:hover:not(:disabled) { background: var(--surface-alt); }
  .btn-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-danger {
    background: var(--risk-bg);
    color: var(--risk-text);
    border: 1px solid var(--risk-border);
    border-radius: 8px;
    padding: 8px 13px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .btn-danger:disabled { opacity: 0.45; cursor: not-allowed; }

  .starters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .starter-btn {
    text-align: left;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface-alt);
    color: var(--text);
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
  }
  .starter-btn:hover { border-color: var(--accent); background: var(--accent-soft); }
  .starter-title { font-size: 13px; font-weight: 600; margin-bottom: 3px; }
  .starter-desc { font-size: 12px; color: var(--text-muted); line-height: 1.4; }

  /* Messages */
  .msg-row { display: flex; flex-direction: column; }
  .msg-row.user { align-items: flex-end; }
  .msg-row.assistant { align-items: flex-start; }
  .msg-meta {
    font-size: 11px;
    color: var(--text-soft);
    margin: 0 4px 4px;
    font-weight: 500;
  }
  .msg-bubble {
    max-width: 92%;
    border-radius: 12px;
    padding: 12px 16px;
    font-size: 14px;
    line-height: 1.6;
    word-wrap: break-word;
  }
  .msg-row.user .msg-bubble {
    background: var(--accent);
    color: #fff;
    border-bottom-right-radius: 4px;
  }
  .msg-row.assistant .msg-bubble {
    background: var(--surface);
    border: 1px solid var(--border);
    border-bottom-left-radius: 4px;
    box-shadow: var(--shadow-sm);
    width: 100%;
  }
  .msg-bubble p { margin: 0 0 8px; }
  .msg-bubble p:last-child { margin-bottom: 0; }
  .msg-bubble h3, .msg-bubble h4 { margin: 10px 0 4px; font-size: 14px; }
  .msg-bubble ul, .msg-bubble ol { margin: 6px 0 8px; padding-left: 20px; }
  .msg-bubble li { margin: 3px 0; }
  .msg-bubble code {
    font-family: var(--font-mono);
    font-size: 12px;
    background: var(--surface-alt);
    padding: 1px 5px;
    border-radius: 4px;
  }
  .msg-row.user .msg-bubble code { background: rgba(255,255,255,0.2); }
  .code-wrap {
    margin: 10px 0;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #1e293b;
    background: var(--code-bg);
  }
  .code-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 5px 10px;
    background: #1e293b;
    color: #cbd5e1;
    font-size: 11px;
    font-family: var(--font-mono);
  }
  .copy-mini {
    background: transparent;
    border: 1px solid #475569;
    color: #e2e8f0;
    border-radius: 4px;
    padding: 2px 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .copy-mini:hover { background: #334155; }
  .code-wrap pre {
    margin: 0;
    padding: 12px;
    overflow-x: auto;
    color: var(--code-text);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.5;
  }

  /* Tool Activity Card */
  .tool-card {
    background: var(--surface-alt);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 12px;
    color: var(--text-muted);
  }
  .tool-card summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--text);
    list-style: none;
  }
  .tool-card summary::-webkit-details-marker { display: none; }
  .tool-body {
    margin-top: 8px;
    font-family: var(--font-mono);
    font-size: 11px;
    white-space: pre-wrap;
    color: var(--text-muted);
    max-height: 180px;
    overflow-y: auto;
  }

  /* Diagnosis & Approval Plan Card */
  .plan-card {
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
  }
  .plan-header {
    padding: 18px 20px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-alt);
  }
  .plan-kicker {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--accent-text);
    margin: 0 0 6px;
  }
  .plan-cause {
    font-size: 16px;
    font-weight: 700;
    margin: 0 0 8px;
    line-height: 1.35;
  }
  .plan-detail {
    font-size: 13px;
    color: var(--text-muted);
    margin: 4px 0 0;
    line-height: 1.5;
  }
  .plan-note {
    margin-top: 10px;
    padding: 9px 12px;
    border-radius: 8px;
    background: var(--warn-bg);
    border: 1px solid var(--warn-border);
    color: var(--warn-text);
    font-size: 12px;
    line-height: 1.45;
  }
  .plan-steps {
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .step-card {
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 14px;
    background: var(--surface);
  }
  .step-card.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .step-card.executed {
    border-color: var(--ok-border);
    background: var(--ok-bg);
  }
  .step-card.high-risk {
    border-color: var(--risk-border);
  }
  .step-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .step-title {
    font-size: 13px;
    font-weight: 700;
  }
  .step-meta {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text-soft);
  }
  .step-reason {
    font-size: 12px;
    color: var(--text-muted);
    margin: 0 0 10px;
    line-height: 1.45;
  }
  .step-cmd {
    font-family: var(--font-mono);
    font-size: 12px;
    background: var(--code-bg);
    color: var(--code-text);
    padding: 10px 12px;
    border-radius: 8px;
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-all;
    margin-bottom: 10px;
  }
  .danger-box {
    background: var(--risk-bg);
    border: 1px solid var(--risk-border);
    color: var(--risk-text);
    border-radius: 8px;
    padding: 9px 12px;
    font-size: 12px;
    margin-bottom: 10px;
  }
  .danger-box ul { margin: 4px 0 0; padding-left: 18px; }
  .confirm-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .confirm-input {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 7px 10px;
    border-radius: 7px;
    border: 1px solid var(--risk-border);
    background: var(--surface);
    color: var(--text);
    width: 150px;
  }
  .step-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .step-status-note {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
  }
  .step-output {
    margin-top: 10px;
    background: var(--code-bg);
    color: #cbd5e1;
    border-radius: 8px;
    padding: 10px 12px;
    font-family: var(--font-mono);
    font-size: 11px;
    white-space: pre-wrap;
    max-height: 200px;
    overflow-y: auto;
  }

  /* Composer */
  .composer-wrap {
    flex-shrink: 0;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 14px 24px 18px;
  }
  .composer {
    max-width: 840px;
    margin: 0 auto;
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }
  .composer textarea {
    flex: 1;
    min-height: 44px;
    max-height: 140px;
    resize: none;
    padding: 11px 14px;
    border-radius: 10px;
    border: 1px solid var(--border-strong);
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 1.45;
  }
  .composer textarea:focus {
    outline: 2px solid var(--accent-soft);
    border-color: var(--accent);
  }
  .composer-hint {
    max-width: 840px;
    margin: 6px auto 0;
    font-size: 11px;
    color: var(--text-soft);
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  .notice {
    max-width: 840px;
    margin: 10px auto 0;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--surface-alt);
    border: 1px solid var(--border);
    font-size: 12px;
    color: var(--text);
  }

  @media (max-width: 820px) {
    .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      z-index: 40;
      transform: translateX(-100%);
      transition: transform 0.2s ease;
    }
    .sidebar.open { transform: translateX(0); box-shadow: 0 20px 40px rgba(0,0,0,0.3); }
    .mobile-menu-btn { display: inline-block; }
    .stream { padding: 16px; }
    .composer-wrap { padding: 12px 16px; }
  }
</style>
</head>
<body>
<div class="app">
  <aside class="sidebar" id="sidebar">
    <div class="sb-header">
      <p class="sb-brand">RescueDrive Agent</p>
      <p class="sb-os" id="sbOs">Connecting...</p>
    </div>
    <div class="sb-body">
      <div>
        <p class="sb-section-title">Case Summary</p>
        <div class="stats-grid">
          <div class="stat-box">
            <div class="stat-num" id="statFindings">0</div>
            <div class="stat-lbl">Findings</div>
          </div>
          <div class="stat-box">
            <div class="stat-num" id="statRepairs">0</div>
            <div class="stat-lbl">Repairs</div>
          </div>
          <div class="stat-box">
            <div class="stat-num" id="statPending">0</div>
            <div class="stat-lbl">Deferred</div>
          </div>
        </div>
      </div>

      <div>
        <p class="sb-section-title">Actions</p>
        <div class="sb-actions">
          <button type="button" class="sb-btn primary" id="btnAutoCheck">Run Auto-Check</button>
          <button type="button" class="sb-btn resume" id="btnResumePlan" style="display:none">Resume Saved Plan</button>
          <button type="button" class="sb-btn" id="btnExport">Export Report (.md)</button>
          <button type="button" class="sb-btn" id="btnReset">Start Fresh Case</button>
        </div>
      </div>

      <div>
        <p class="sb-section-title">Saved Findings</p>
        <div class="findings-list" id="findingsList">
          <p class="empty-note">No findings recorded yet.</p>
        </div>
      </div>
    </div>
    <div class="sb-footer">
      <button type="button" class="sb-btn" id="btnTheme">Switch to Dark Mode</button>
      <div class="log-name" id="sbLog">session.log</div>
    </div>
  </aside>

  <div class="main">
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        <button type="button" class="mobile-menu-btn" id="btnMobileMenu">Menu</button>
        <span class="topbar-title" id="topbarTitle">Offline Repair Workspace</span>
      </div>
      <div class="topbar-right">
        <button type="button" id="btnModelPicker" class="model-trigger" aria-haspopup="dialog" aria-controls="modelModal">
          <span class="model-trigger-name" id="modelTriggerName">Loading model...</span>
          <span class="model-trigger-action">Switch</span>
        </button>
        <span class="topbar-status" id="topbarStatus">Ready</span>
      </div>
    </header>

    <div class="stream" id="stream">
      <div class="stream-inner" id="streamInner"></div>
    </div>

    <div class="composer-wrap">
      <div class="composer">
        <textarea id="composerInput" rows="1" placeholder="Describe what is wrong in plain English (for example: Linux boots fine, Windows is damaged and recovery fails)..."></textarea>
        <button type="button" class="btn-primary" id="btnSend">Send</button>
      </div>
      <div class="composer-hint">
        <span>Enter to send · Shift+Enter for new line</span>
        <span id="hintMode">Every repair step requires your approval</span>
      </div>
      <div class="notice" id="noticeBar" style="display:none"></div>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="modelModal" style="display:none" role="dialog" aria-modal="true" aria-labelledby="modelModalTitle">
  <div class="modal-card">
    <div class="modal-header">
      <div>
        <h2 class="modal-title" id="modelModalTitle">Switch Local LLM Model</h2>
        <p class="modal-sub">Compare what each model on your USB is best for. Switching keeps your chat history and saved findings.</p>
      </div>
      <button type="button" class="btn-secondary" id="btnCloseModelModal">Close</button>
    </div>
    <div class="modal-body" id="modelModalBody"></div>
  </div>
</div>

<script>
(function () {
  var TOKEN = window.__RESCUE_GUI_TOKEN__ || "";
  var IS_DEMO = !TOKEN;

  var DEMO_MODELS = ${demoModelsJson};
  var state = {
    os_name: "SystemRescue Linux",
    os_key: "linux",
    session_log: "session_preview.log",
    active_model: DEMO_MODELS.length ? DEMO_MODELS[Math.min(1, DEMO_MODELS.length - 1)].filename : "unknown-model.gguf",
    available_models: DEMO_MODELS,
    model_switching: false,
    busy: false,
    status_text: IS_DEMO ? "Interactive Preview" : "Ready",
    messages: [],
    active_plan: null,
    case_data: { findings: [], repairs: [], pending_actions: [] },
    pending_here: 0
  };
  var lastModelHash = "";

  var confirmDrafts = {};
  var lastRenderHash = "";
  var noticeTimer = null;

  var el = function (id) { return document.getElementById(id); };

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showNotice(msg) {
    var bar = el("noticeBar");
    bar.textContent = msg;
    bar.style.display = "block";
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { bar.style.display = "none"; }, 4000);
  }

  function formatInline(text) {
    var safe = escapeHtml(text);
    safe = safe.replace(/\`([^\`]+)\`/g, "<code>$1</code>");
    safe = safe.replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>");
    return safe;
  }

  function renderMarkdown(raw) {
    var text = String(raw || "");
    var parts = text.split(/(\`\`\`[\\s\\S]*?\`\`\`)/g);
    var out = "";
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      if (part.indexOf("\`\`\`") === 0 && part.slice(-3) === "\`\`\`") {
        var inner = part.slice(3, -3);
        var nl = inner.indexOf("\\n");
        var lang = "text";
        var code = inner;
        if (nl !== -1 && /^[a-zA-Z0-9_-]{1,18}$/.test(inner.slice(0, nl).trim())) {
          lang = inner.slice(0, nl).trim();
          code = inner.slice(nl + 1);
        }
        out += '<div class="code-wrap"><div class="code-head"><span>' + escapeHtml(lang) +
          '</span><button type="button" class="copy-mini" data-copy="' + escapeHtml(code) +
          '">Copy</button></div><pre>' + escapeHtml(code.replace(/^\\n+|\\n+$/g, "")) + "</pre></div>";
      } else {
        var lines = part.split("\\n");
        var inList = false;
        for (var j = 0; j < lines.length; j++) {
          var line = lines[j];
          if (/^###\\s+/.test(line)) {
            if (inList) { out += "</ul>"; inList = false; }
            out += "<h4>" + formatInline(line.replace(/^###\\s+/, "")) + "</h4>";
          } else if (/^##?\\s+/.test(line)) {
            if (inList) { out += "</ul>"; inList = false; }
            out += "<h3>" + formatInline(line.replace(/^##?\\s+/, "")) + "</h3>";
          } else if (/^[-*]\\s+/.test(line)) {
            if (!inList) { out += "<ul>"; inList = true; }
            out += "<li>" + formatInline(line.replace(/^[-*]\\s+/, "")) + "</li>";
          } else if (line.trim() === "") {
            if (inList) { out += "</ul>"; inList = false; }
          } else {
            if (inList) { out += "</ul>"; inList = false; }
            out += "<p>" + formatInline(line) + "</p>";
          }
        }
        if (inList) out += "</ul>";
      }
    }
    return out;
  }

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    el("btnTheme").textContent = t === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
    try { localStorage.setItem("rescue_gui_theme", t); } catch (e) {}
  }

  function initTheme() {
    var saved = "light";
    try { saved = localStorage.getItem("rescue_gui_theme") || "light"; } catch (e) {}
    applyTheme(saved);
  }

  function api(path, method, body) {
    if (IS_DEMO) return demoApi(path, method, body);
    return fetch(path, {
      method: method || "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Rescue-Token": TOKEN
      },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error("Request failed (" + r.status + ")");
      return r.json();
    });
  }

  function renderPlan(plan) {
    if (!plan || !plan.steps || !plan.steps.length) return "";
    var html = '<div class="plan-card">';
    html += '<div class="plan-header">';
    html += '<p class="plan-kicker">' + escapeHtml(plan.title || "Root-Cause Diagnosis & Repair Plan") + "</p>";
    html += '<p class="plan-cause">' + escapeHtml(plan.root_cause || "Review proposed action") + "</p>";
    if (plan.confidence) {
      html += '<p class="plan-detail"><strong>Confidence:</strong> ' + escapeHtml(String(plan.confidence).toUpperCase()) + "</p>";
    }
    if (plan.evidence) {
      html += '<p class="plan-detail"><strong>Evidence:</strong> ' + escapeHtml(plan.evidence) + "</p>";
    }
    if (plan.dual_boot_notes) {
      html += '<div class="plan-note"><strong>Dual-Boot Safety:</strong> ' + escapeHtml(plan.dual_boot_notes) + "</div>";
    }
    html += "</div>";

    html += '<div class="plan-steps">';
    for (var i = 0; i < plan.steps.length; i++) {
      var st = plan.steps[i];
      var status = st.status || "pending";
      var dangers = st.dangers || [];
      var isActive = (i === plan.current_index && status === "pending" && !plan.done);
      var cls = "step-card";
      if (isActive) cls += " active";
      if (status === "executed") cls += " executed";
      if (dangers.length > 0 || st.risk === "high") cls += " high-risk";

      html += '<div class="' + cls + '">';
      html += '<div class="step-top">';
      html += '<span class="step-title">' + (i + 1) + ". " + escapeHtml(st.title || "Action") + "</span>";
      html += '<span class="step-meta">' + escapeHtml(String(st.target_os || "any").toUpperCase()) +
        " · Risk: " + escapeHtml(String(st.risk || "medium").toUpperCase()) +
        " · " + escapeHtml(status.toUpperCase()) + "</span>";
      html += "</div>";

      if (st.reason) {
        html += '<p class="step-reason">' + escapeHtml(st.reason) + "</p>";
      }
      html += '<div class="step-cmd">' + escapeHtml(st.command || "") + "</div>";

      if (dangers.length > 0 && isActive) {
        html += '<div class="danger-box"><strong>High-Risk Flag Detected:</strong><ul>';
        for (var d = 0; d < dangers.length; d++) {
          html += "<li>" + escapeHtml(dangers[d]) + "</li>";
        }
        html += "</ul></div>";
      }

      if (isActive) {
        var draft = confirmDrafts[i] || "";
        if (dangers.length > 0) {
          html += '<div class="confirm-row">';
          html += '<input type="text" class="confirm-input" data-confirm-idx="' + i + '" placeholder="Type CONFIRM" value="' + escapeHtml(draft) + '" />';
          html += '<span class="step-meta">Required to unlock Run Step</span>';
          html += "</div>";
        }
        var canRun = dangers.length === 0 || draft === "CONFIRM";
        html += '<div class="step-actions">';
        html += '<button type="button" class="' + (dangers.length > 0 ? "btn-danger" : "btn-primary") + '" data-plan-act="run" data-step="' + i + '"' + (canRun ? "" : " disabled") + ">Run Step</button>";
        html += '<button type="button" class="btn-secondary" data-plan-act="skip" data-step="' + i + '">Skip</button>';
        html += '<button type="button" class="btn-secondary" data-plan-act="abort" data-step="' + i + '">Abort Plan</button>';
        html += "</div>";
      } else if (status === "deferred") {
        html += '<span class="step-status-note">Saved automatically for ' + escapeHtml(String(st.target_os || "other OS").toUpperCase()) + " after reboot.</span>";
      } else if (status === "running") {
        html += '<span class="step-status-note">Running command...</span>';
      } else if (status === "skipped") {
        html += '<span class="step-status-note">Skipped by user.</span>';
      } else if (status === "aborted") {
        html += '<span class="step-status-note">Stopped — plan aborted by user.</span>';
      } else if (status === "declined") {
        html += '<span class="step-status-note">Declined (CONFIRM was not typed).</span>';
      }

      if (st.output) {
        html += '<div class="step-output">' + escapeHtml(st.output) + "</div>";
      }
      html += "</div>";
    }
    html += "</div></div>";
    return html;
  }

  function renderWelcome() {
    return '<div class="welcome">' +
      "<h1>Ready to inspect and repair this PC</h1>" +
      "<p>No commands needed. Start an automatic read-only check or describe the issue in plain English. " +
      "I will inspect hardware health, detect Client Windows vs. Windows Server (and server roles), check BitLocker/LUKS encryption, dual-boot EFI entries, and Windows or Linux logs, then " +
      "present an ordered repair plan where you approve, skip, or abort every single step.</p>" +
      '<div class="welcome-cta">' +
      '<button type="button" class="btn-primary" id="btnWelcomeAuto">Start Automatic Check</button>' +
      "</div>" +
      '<div class="starters">' +
      '<button type="button" class="starter-btn" data-prompt="This is a dual-boot laptop. Linux works fine, but Windows is damaged and Windows recovery is not working."><div class="starter-title">Dual-boot Windows broken</div><div class="starter-desc">Linux boots normally, Windows or WinRE fails.</div></button>' +
      '<button type="button" class="starter-btn" data-prompt="Detect whether this system is Windows Server or regular client Windows, check for server roles (AD DS, Hyper-V, Cluster, IIS), and inspect boot/event logs safely."><div class="starter-title">Windows Server check</div><div class="starter-desc">Identify Server vs. Client, roles, RAID &amp; DSRM rules.</div></button>' +
      '<button type="button" class="starter-btn" data-prompt="Linux will not boot properly or drops into emergency mode. Inspect the Linux root partition, fstab, journal logs, and GRUB/EFI entries."><div class="starter-title">Linux boot / emergency mode</div><div class="starter-desc">Check journalctl, fstab UUIDs, kernels, and GRUB.</div></button>' +
      '<button type="button" class="starter-btn" data-prompt="Windows keeps crashing with a blue screen (BSOD) and rebooting. Find the crashing driver or cause."><div class="starter-title">BSOD or crash loop</div><div class="starter-desc">Inspect minidumps and check RAM/disk stability.</div></button>' +
      '<button type="button" class="starter-btn" data-prompt="Check if the internal SSD/HDD is healthy before attempting any repairs and help me back up my files if needed."><div class="starter-title">Drive health &amp; backup</div><div class="starter-desc">Run SMART diagnostics before writing to the disk.</div></button>' +
      "</div></div>";
  }

  function render() {
    el("sbOs").textContent = state.os_name + (IS_DEMO ? " · Preview" : "");
    el("sbLog").textContent = state.session_log || "session.log";
    el("topbarStatus").textContent = state.status_text || (state.busy ? "Working..." : "Ready");
    el("hintMode").textContent = IS_DEMO
      ? "Interactive preview of the offline USB GUI"
      : "Every repair step requires your approval";

    var findings = (state.case_data && state.case_data.findings) || [];
    var repairs = (state.case_data && state.case_data.repairs) || [];
    var pending = (state.case_data && state.case_data.pending_actions) || [];
    el("statFindings").textContent = String(findings.length);
    el("statRepairs").textContent = String(repairs.length);
    el("statPending").textContent = String(pending.length);

    var resumeBtn = el("btnResumePlan");
    if (state.pending_here > 0 && !state.active_plan) {
      resumeBtn.style.display = "block";
      resumeBtn.textContent = "Resume Saved Plan (" + state.pending_here + ")";
    } else {
      resumeBtn.style.display = "none";
    }

    var modelList = state.available_models || [];
    var activeModel = state.active_model || "";
    var activeObj = modelList.filter(function (x) { return x.filename === activeModel; })[0];
    var triggerBtn = el("btnModelPicker");
    el("modelTriggerName").textContent = activeModel || "No .gguf model";
    triggerBtn.title = activeObj && activeObj.best_for
      ? (activeModel + " — Best for: " + activeObj.best_for)
      : (activeModel || "Switch LLM model");
    triggerBtn.disabled = Boolean(state.busy || state.model_switching);

    var modelHash = JSON.stringify({ list: modelList, active: activeModel, busy: state.busy, sw: state.model_switching });
    if (modelHash !== lastModelHash) {
      lastModelHash = modelHash;
      renderModelModalList(modelList, activeModel);
    }

    el("btnSend").disabled = Boolean(state.busy || state.model_switching);
    el("btnAutoCheck").disabled = Boolean(state.busy || state.model_switching);

    var fHtml = "";
    if (!findings.length) {
      fHtml = '<p class="empty-note">No findings recorded yet.</p>';
    } else {
      for (var i = findings.length - 1; i >= Math.max(0, findings.length - 6); i--) {
        var f = findings[i];
        fHtml += '<div class="finding-item"><div class="finding-cat">' +
          escapeHtml(f.category || "note") + "</div><div>" +
          escapeHtml(f.summary || "") + "</div></div>";
      }
    }
    el("findingsList").innerHTML = fHtml;

    var hash = JSON.stringify({
      m: state.messages,
      p: state.active_plan,
      b: state.busy
    });
    if (hash === lastRenderHash) return;
    lastRenderHash = hash;

    var html = "";
    if ((!state.messages || state.messages.length === 0) && !state.active_plan) {
      html = renderWelcome();
    } else {
      for (var m = 0; m < state.messages.length; m++) {
        var msg = state.messages[m];
        if (msg.role === "user") {
          html += '<div class="msg-row user"><div class="msg-meta">You</div><div class="msg-bubble">' +
            formatInline(msg.content).replace(/\\n/g, "<br/>") + "</div></div>";
        } else if (msg.role === "tool") {
          html += '<details class="tool-card"><summary>' + escapeHtml(msg.title || "Read-only check completed") +
            '</summary><div class="tool-body">' + escapeHtml(msg.content || "") + "</div></details>";
        } else {
          var usedModel = msg.model || state.active_model || "";
          var metaText = usedModel ? ("Rescue Agent · " + usedModel) : "Rescue Agent";
          html += '<div class="msg-row assistant"><div class="msg-meta">' + escapeHtml(metaText) + '</div><div class="msg-bubble">' +
            renderMarkdown(msg.content) + "</div></div>";
        }
      }
      if (state.active_plan) {
        html += renderPlan(state.active_plan);
      }
    }

    var streamInner = el("streamInner");
    var wasNearBottom = true;
    var scroller = el("stream");
    if (scroller.scrollHeight > scroller.clientHeight) {
      wasNearBottom = (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight) < 120;
    }
    streamInner.innerHTML = html;
    if (wasNearBottom) {
      scroller.scrollTop = scroller.scrollHeight;
    }
    bindDynamicEvents();
  }

  function bindDynamicEvents() {
    var wa = el("btnWelcomeAuto");
    if (wa) {
      wa.onclick = function () { sendMessage("", true); };
    }
    var starters = document.querySelectorAll(".starter-btn");
    for (var s = 0; s < starters.length; s++) {
      starters[s].onclick = function () {
        sendMessage(this.getAttribute("data-prompt") || "", true);
      };
    }
    var copies = document.querySelectorAll(".copy-mini");
    for (var c = 0; c < copies.length; c++) {
      copies[c].onclick = function () {
        var btn = this;
        var val = btn.getAttribute("data-copy") || "";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).then(function () {
            btn.textContent = "Copied";
            setTimeout(function () { btn.textContent = "Copy"; }, 1400);
          });
        }
      };
    }
    var inputs = document.querySelectorAll(".confirm-input");
    for (var k = 0; k < inputs.length; k++) {
      inputs[k].oninput = function () {
        var idx = Number(this.getAttribute("data-confirm-idx"));
        confirmDrafts[idx] = this.value;
        var runBtn = document.querySelector('button[data-plan-act="run"][data-step="' + idx + '"]');
        if (runBtn) runBtn.disabled = (this.value !== "CONFIRM");
      };
    }
    var acts = document.querySelectorAll("button[data-plan-act]");
    for (var a = 0; a < acts.length; a++) {
      acts[a].onclick = function () {
        var act = this.getAttribute("data-plan-act");
        var step = Number(this.getAttribute("data-step"));
        var cText = confirmDrafts[step] || "";
        sendPlanAction(step, act, cText);
      };
    }
  }

  function syncState() {
    if (IS_DEMO) { render(); return; }
    api("/api/state").then(function (data) {
      state = data;
      render();
    }).catch(function () {
      el("topbarStatus").textContent = "Reconnecting...";
    });
  }

  function sendMessage(text, autoDiagnose) {
    var trimmed = String(text || "").trim();
    if (!trimmed && !autoDiagnose) return;
    el("composerInput").value = "";
    el("composerInput").style.height = "auto";
    api("/api/chat", "POST", { text: trimmed, auto_diagnose: Boolean(autoDiagnose) })
      .then(function (data) {
        if (data && data.state) { state = data.state; }
        render();
      })
      .catch(function (err) { showNotice(err.message || "Could not send message."); });
  }

  function sendPlanAction(stepIndex, action, confirmText) {
    api("/api/plan/action", "POST", {
      step_index: stepIndex,
      action: action,
      confirm_text: confirmText || ""
    }).then(function (data) {
      if (data && data.state) state = data.state;
      render();
    }).catch(function (err) { showNotice(err.message || "Could not apply action."); });
  }

  /* Interactive Preview Mode when opened inside RescueDrive Studio */
  function demoApi(path, method, body) {
    return new Promise(function (resolve) {
      if (path === "/api/chat") {
        var msg = (body && body.text) ? body.text : "Run an automatic system check and determine the root cause.";
        state.messages.push({ role: "user", content: msg });
        state.busy = true;
        state.status_text = "Running read-only sweep...";
        render();
        setTimeout(function () {
          state.messages.push({
            role: "tool",
            title: "Read-only checks completed (scan_system, smart_health, inspect_windows, search_kb)",
            content: "NVMe SSD (/dev/nvme0n1): SMART PASSED, 0 media errors\\nEFI Boot Entries: Boot0001 ubuntu (GRUB), Boot0002 Windows Boot Manager\\nBitLocker: Unlocked / Not encrypted\\nWindows SrtTrail.txt: Boot critical file corrupt / BCD store mismatch\\nWinRE: Winre.wim present but disabled"
          });
          state.case_data.findings = [
            { category: "hardware", summary: "NVMe /dev/nvme0n1 SMART PASSED (0 integrity errors)" },
            { category: "dual_boot", summary: "Dual-boot Linux GRUB detected in EFI (Boot0001 ubuntu)" },
            { category: "root_cause", summary: "[HIGH] Corrupt Windows BCD / WinRE registration; Linux EFI intact" }
          ];
          state.active_plan = {
            title: "Root-Cause Diagnosis & Repair Plan",
            root_cause: "Windows Boot Configuration Data (BCD) is damaged and WinRE is unregistered while your NVMe drive is healthy and Linux GRUB is intact.",
            confidence: "high",
            evidence: "SMART PASSED, SrtTrail.txt reports boot/BCD failure, and efibootmgr lists Ubuntu (GRUB) alongside Windows Boot Manager.",
            dual_boot_notes: "Back up the entire /EFI folder before rebuilding Windows boot files. Never run bootrec /fixmbr on GPT/UEFI so Linux stays bootable.",
            current_index: 0,
            done: false,
            steps: [
              {
                title: "Back up EFI partition (protects Linux GRUB)",
                target_os: "linux",
                risk: "low",
                reason: "Saves a full copy of both Windows and Linux EFI bootloaders to the rescue USB before changing anything.",
                command: "cp -r /mnt/efi/EFI /mnt/${safeLabel}/backups/EFI_backup_$(date +%Y%m%d)",
                dangers: [],
                status: "pending",
                output: ""
              },
              {
                title: "Example high-risk safeguard check",
                target_os: "linux",
                risk: "high",
                reason: "Demonstrates how destructive patterns are locked until you type CONFIRM in uppercase.",
                command: "format /example-guardrail-demo (preview only — nothing runs)",
                dangers: ["Potentially destructive command detected (requires CONFIRM)"],
                status: "pending",
                output: ""
              },
              {
                title: "Rebuild Windows BCD & re-enable WinRE",
                target_os: "winpe",
                risk: "medium",
                reason: "Native Windows PE repair; saved automatically for when you reboot into Hiren's PE.",
                command: "bcdboot C:\\\\Windows /s S: /f UEFI && reagentc /enable",
                dangers: [],
                status: "pending",
                output: ""
              }
            ]
          };
          state.case_data.pending_actions = [state.active_plan.steps[2]];
          state.busy = false;
          state.status_text = "Waiting for your approval on step 1";
          state.messages.push({
            role: "assistant",
            model: state.active_model,
            content: "I finished the read-only sweep. Your **NVMe drive is healthy** and **Linux GRUB is intact**, so this is a Windows boot/WinRE corruption issue. Review each step below — choose **Run Step**, **Skip**, or **Abort Plan**. The Windows PE step will save automatically for after you reboot."
          });
          resolve({ state: state });
        }, 500);
        return;
      }

      if (path === "/api/model/switch") {
        var nextModel = (body && body.filename) ? body.filename : state.active_model;
        if (!nextModel || nextModel === state.active_model) {
          resolve({ state: state });
          return;
        }
        state.model_switching = true;
        state.busy = true;
        state.status_text = "Loading " + nextModel + "...";
        render();
        setTimeout(function () {
          state.active_model = nextModel;
          state.model_switching = false;
          state.busy = false;
          state.status_text = "Interactive Preview";
          state.messages.push({
            role: "assistant",
            model: nextModel,
            content: "Switched active LLM to **" + nextModel + "**. Your conversation and saved findings are preserved."
          });
          resolve({ state: state });
        }, 450);
        return;
      }

      if (path === "/api/plan/action" && state.active_plan) {
        var idx = body.step_index;
        var act = body.action;
        var st = state.active_plan.steps[idx];
        if (act === "abort") {
          for (var i = idx; i < state.active_plan.steps.length; i++) {
            if (state.active_plan.steps[i].status === "pending") {
              state.active_plan.steps[i].status = "aborted";
            }
          }
          state.active_plan.done = true;
          state.status_text = "Plan aborted by user";
          resolve({ state: state });
          return;
        }
        if (act === "skip") {
          st.status = "skipped";
        } else if (act === "run") {
          st.status = "executed";
          st.output = "[Preview output] Completed safely — no real disk changes made in browser preview.";
          state.case_data.repairs.push({ reason: st.title, command: st.command });
        }
        var next = -1;
        for (var j = idx + 1; j < state.active_plan.steps.length; j++) {
          var cand = state.active_plan.steps[j];
          if (cand.target_os !== "any" && cand.target_os !== state.os_key) {
            cand.status = "deferred";
          } else if (cand.status === "pending") {
            next = j;
            break;
          }
        }
        if (next === -1) {
          state.active_plan.done = true;
          state.active_plan.current_index = -1;
          state.status_text = "Linux steps finished — remaining WinPE step saved for reboot";
          state.messages.push({
            role: "assistant",
            model: state.active_model,
            content: "Done with the Linux steps. The **WinPE step is saved** in \`active_case.json\`. When you reboot into Hiren's BootCD PE and launch the agent, this GUI opens automatically with that step ready to approve."
          });
        } else {
          state.active_plan.current_index = next;
          state.status_text = "Waiting for your approval on step " + (next + 1);
        }
        resolve({ state: state });
        return;
      }

      if (path === "/api/reset") {
        state.messages = [];
        state.active_plan = null;
        state.case_data = { findings: [], repairs: [], pending_actions: [] };
        state.status_text = "Interactive Preview";
        confirmDrafts = {};
        resolve({ state: state });
        return;
      }

      if (path === "/api/export") {
        showNotice("In live USB mode, this saves rescue_report_<timestamp>.md inside ${safeLabel}/backups/.");
        resolve({ state: state });
        return;
      }

      resolve({ state: state });
    });
  }

  /* Static UI listeners */
  el("btnTheme").onclick = function () {
    var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(cur);
  };
  el("btnMobileMenu").onclick = function () {
    el("sidebar").classList.toggle("open");
  };
  el("btnAutoCheck").onclick = function () {
    el("sidebar").classList.remove("open");
    sendMessage("", true);
  };
  el("btnResumePlan").onclick = function () {
    el("sidebar").classList.remove("open");
    api("/api/plan/resume", "POST", {}).then(function (data) {
      if (data && data.state) state = data.state;
      render();
    });
  };
  el("btnExport").onclick = function () {
    api("/api/export", "POST", {}).then(function (data) {
      if (data && data.path) showNotice("Saved report to " + data.path);
    });
  };
  el("btnReset").onclick = function () {
    api("/api/reset", "POST", {}).then(function (data) {
      confirmDrafts = {};
      if (data && data.state) state = data.state;
      render();
    });
  };
  function renderModelModalList(modelList, activeModel) {
    var body = el("modelModalBody");
    if (!modelList.length) {
      body.innerHTML = '<p class="empty-note">No .gguf model files were found in the models/ folder on your USB drive.</p>';
      return;
    }
    var html = "";
    for (var mi = 0; mi < modelList.length; mi++) {
      var mm = modelList[mi];
      var isCurrent = mm.filename === activeModel;
      html += '<div class="model-option-card' + (isCurrent ? " active" : "") + '">';
      html += '<div class="model-option-top">';
      html += '<span class="model-option-name">' + escapeHtml(mm.filename) + "</span>";
      html += '<span class="model-option-size">' + (mm.size_gb ? escapeHtml(mm.size_gb + " GB") : "") + "</span>";
      html += "</div>";
      if (mm.best_for) {
        html += '<div class="model-option-best">Best for: ' + escapeHtml(mm.best_for) + "</div>";
      }
      if (mm.description) {
        html += '<p class="model-option-desc">' + escapeHtml(mm.description) + "</p>";
      }
      html += '<div class="model-option-foot">';
      if (isCurrent) {
        html += '<span class="model-active-note">Currently active</span>';
      } else {
        html += '<span class="model-option-size">Restarts llamafile with this model</span>';
        html += '<button type="button" class="btn-primary" data-switch-model="' + escapeHtml(mm.filename) + '"' +
          ((state.busy || state.model_switching) ? " disabled" : "") + ">Use This Model</button>";
      }
      html += "</div></div>";
    }
    body.innerHTML = html;
    var btns = body.querySelectorAll("button[data-switch-model]");
    for (var b = 0; b < btns.length; b++) {
      btns[b].onclick = function () {
        var chosen = this.getAttribute("data-switch-model");
        el("modelModal").style.display = "none";
        if (!chosen || chosen === state.active_model) return;
        api("/api/model/switch", "POST", { filename: chosen })
          .then(function (data) {
            if (data && data.state) state = data.state;
            render();
          })
          .catch(function (err) {
            showNotice(err.message || "Could not switch model.");
            lastModelHash = "";
            render();
          });
      };
    }
  }

  el("btnModelPicker").onclick = function () {
    lastModelHash = "";
    renderModelModalList(state.available_models || [], state.active_model || "");
    el("modelModal").style.display = "flex";
  };
  el("btnCloseModelModal").onclick = function () {
    el("modelModal").style.display = "none";
  };
  el("modelModal").onclick = function (e) {
    if (e.target === el("modelModal")) el("modelModal").style.display = "none";
  };
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && el("modelModal").style.display === "flex") {
      el("modelModal").style.display = "none";
    }
  });
  el("btnSend").onclick = function () {
    sendMessage(el("composerInput").value, false);
  };
  el("composerInput").addEventListener("input", function () {
    this.style.height = "auto";
    this.style.height = Math.min(140, this.scrollHeight) + "px";
  });
  el("composerInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(this.value, false);
    }
  });

  initTheme();
  syncState();
  if (!IS_DEMO) {
    setInterval(syncState, 700);
  }
})();
</script>
</body>
</html>
`;
}
