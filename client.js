/**
 * dsh-weekly-goal — client half.
 *
 * A sidebar panel: pick a workspace, browse the days of one week, write what
 * you learned today, and ask the model to summarize the week. Every read and
 * write goes through the package's own host routes (see index.js).
 *
 * Registered slots:
 *   sidebar.panellist  id "weekly-report" — the sidebar icon
 *   main               key "weekly-report" — the panel the icon opens
 */
window.__ModuleLoader__.load({
  id: 'dsh-weekly-goal',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-weekly-goal'
    const PANEL_ID = 'weekly-report'
    const API = '/plugins/dsh-weekly-goal'
    const ROOT_KEY = 'dsh-weekly-goal:root'
    const MODEL_KEY = 'dsh-weekly-goal:model'
    const TEMPLATE_KEY = 'dsh-weekly-goal:template'
    const FREE_KEY = 'dsh-weekly-goal:show-free'

    const CSS = `
.wr-page {
  --wr-base: var(--dsw-alias-bg-base);
  --wr-ink: var(--dsw-alias-label-primary);
  --wr-muted: var(--dsw-alias-label-secondary);
  --wr-blue: var(--dsw-alias-state-business-primary);
  --wr-accent: color-mix(in srgb, var(--wr-blue) 65%, var(--wr-ink));
  --wr-solid: color-mix(in srgb, var(--wr-blue) 78%, var(--wr-ink));
  --wr-violet: color-mix(in srgb, var(--wr-blue) 76%, var(--wr-error));
  --wr-page: color-mix(in srgb, var(--wr-blue) 3.5%, var(--wr-base));
  --wr-soft: color-mix(in srgb, var(--wr-blue) 8%, var(--wr-base));
  --wr-selected: color-mix(in srgb, var(--wr-blue) 15%, var(--wr-base));
  --wr-line: color-mix(in srgb, var(--wr-ink) 11%, var(--wr-base));
  --wr-error: var(--dsw-alias-state-error-primary);
  --wr-success: var(--dsw-alias-state-success-primary);
  box-sizing: border-box;
  container: wr-panel / inline-size;
  flex: 1 1 auto;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  background: var(--wr-page);
  color: var(--wr-ink);
  font: inherit;
  font-size: 14px;
  line-height: 1.55;
}
.wr-page *, .wr-page *::before, .wr-page *::after { box-sizing: border-box; }
.wr-shell {
  width: min(100%, 1180px);
  margin-inline: auto;
  padding: 26px clamp(16px, 3.5cqw, 38px) 24px;
}
.wr-page h1, .wr-page h2, .wr-page h3, .wr-page p { margin: 0; }
.wr-page h1 { font-size: 24px; font-weight: 680; letter-spacing: -.025em; line-height: 1.2; }
.wr-page h2 { font-size: 19px; font-weight: 650; line-height: 1.35; }
.wr-page h3 { font-size: 15px; font-weight: 650; }
.wr-top, .wr-row, .wr-period, .wr-card-head, .wr-editor-menu, .wr-card-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
}
.wr-top { justify-content: space-between; gap: 18px; }
.wr-top .wr-field { display: flex; align-items: center; }
.wr-top .wr-select { width: min(250px, 53cqw); }
.wr-nav {
  display: flex;
  align-items: center;
  gap: 27px;
  border-bottom: 1px solid var(--wr-line);
  margin: 17px 0 22px;
  overflow-x: auto;
}
.wr-nav button {
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--wr-muted);
  padding: 10px 2px;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.wr-nav button:hover, .wr-nav button[aria-current="page"] { color: var(--wr-accent); }
.wr-nav button[aria-current="page"] { border-bottom-color: var(--wr-blue); font-weight: 650; }
.wr-stack { display: grid; gap: 15px; min-width: 0; }
.wr-period { justify-content: space-between; }
.wr-period-label { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 10px; }
.wr-muted, .wr-meta, .wr-field > span { color: var(--wr-muted); font-size: 12px; }
.wr-date { font-variant-numeric: tabular-nums; }
.wr-card {
  min-width: 0;
  border: 1px solid var(--wr-line);
  border-radius: 12px;
  background: var(--wr-base);
}
.wr-card-head, .wr-card-foot { justify-content: space-between; padding: 14px 18px; }
.wr-card-head { border-bottom: 1px solid var(--wr-line); }
.wr-card-foot { border-top: 1px solid var(--wr-line); }
.wr-card-title { display: grid; gap: 3px; min-width: 0; overflow-wrap: anywhere; }
.wr-card-body { padding: 16px 18px; min-width: 0; }
.wr-note { padding: 14px 18px; color: var(--wr-muted); overflow-wrap: anywhere; }
.wr-report .wr-card-head { gap: 10px 16px; }
.wr-report[data-collapsed="true"] .wr-card-head { border-bottom: 0; }
.wr-report-heading { flex: 1 1 240px; min-width: 0; }
.wr-report-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--wr-ink);
  text-align: start;
  font: inherit;
  cursor: pointer;
}
.wr-report-toggle .wr-card-title { flex: 1; }
.wr-report-name { display: flex; gap: 10px; align-items: center; }
.wr-report-toggle .wr-meta { font-weight: 400; }
.wr-report-toggle:hover, .wr-report-toggle:hover .wr-meta { color: var(--wr-accent); }
.wr-report-toggle .wr-tile { width: 30px; height: 30px; border-radius: 8px; }
.wr-report-toggle[aria-expanded="true"] svg { transform: rotate(90deg); }
.wr-report-state { font-size: 12px; font-weight: 500; white-space: nowrap; color: var(--wr-accent); }
.wr-report-bottom { display: flex; justify-content: center; padding: 0 12px 10px; }
.wr-report-bottom svg { transform: rotate(-90deg); }
.wr-report .wr-row { gap: 6px; }
.wr-report .wr-note { padding-top: 12px; }
.wr-writing { display: grid; gap: 10px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--wr-line); }
.wr-writing .wr-writing-title { font-size: 14px; }
.wr-writing-pending { margin-inline-start: 10px; color: var(--wr-muted); font-size: 12px; }
.wr-writing-choices { display: flex; flex-wrap: wrap; gap: 8px; }
.wr-writing-choices .wr-btn { flex: 1 1 100px; }
.wr-writing-choices .wr-btn[aria-pressed="true"] {
  background: var(--wr-soft);
  color: var(--wr-accent);
  border-color: color-mix(in srgb, var(--wr-blue) 60%, var(--wr-line));
  font-weight: 600;
}
.wr-writing-rule { line-height: 1.7; font-size: 13px; }
.wr-writing label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-weight: 600; }
.wr-writing .wr-meta { font-weight: 400; }
.wr-writing .wr-textarea { min-height: 88px; }
.wr-writing-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.wr-writing-actions .wr-meta { flex: 1 1 200px; }
@container wr-panel (max-width: 580px) {
  .wr-writing .wr-btn { min-height: 38px; }
  .wr-writing-choices .wr-btn { flex: 1 1 28%; padding-inline: 5px; }
  .wr-writing-actions .wr-meta { flex-basis: 100%; }
  .wr-writing-actions { justify-content: end; }
  .wr-writing-actions .wr-btn:first-of-type { margin-inline-end: auto; }
}

@container wr-panel (max-width: 580px) {
  .wr-report-heading { flex-basis: 100%; }
  .wr-report-name { justify-content: space-between; }
  .wr-report .wr-row { margin-inline-start: auto; }
  .wr-report .wr-btn { min-height: 38px; }
}
.wr-notice { border-radius: 8px; background: var(--wr-soft); padding: 10px 12px; color: var(--wr-muted); }
.wr-notice.wr-danger { color: var(--wr-error); background: color-mix(in srgb, var(--wr-error) 8%, var(--wr-base)); }
.wr-btn, .wr-select, .wr-field-input {
  min-height: 34px;
  min-width: 0;
  max-width: 100%;
  border: 1px solid var(--wr-line);
  border-radius: 8px;
  background: var(--wr-base);
  color: var(--wr-ink);
  font: inherit;
  font-size: 13px;
}
.wr-btn { padding: 5px 11px; cursor: pointer; white-space: nowrap; }
.wr-btn:hover:not(:disabled), .wr-select:hover:not(:disabled) { background: var(--wr-soft); border-color: var(--wr-blue); }
.wr-btn:disabled { cursor: default; opacity: .52; }
.wr-btn-primary { background: var(--wr-solid); color: var(--wr-base); border-color: transparent; font-weight: 620; }
.wr-btn-primary:hover:not(:disabled) { background: var(--wr-accent); border-color: transparent; }
.wr-btn-quiet { background: transparent; border-color: transparent; color: var(--wr-muted); }
.wr-btn-icon { min-width: 34px; font-size: 17px; line-height: 1; }
.wr-page :is(button, textarea, input, select, a, summary):focus-visible { outline: 2px solid var(--wr-blue); outline-offset: 2px; }
.wr-field { display: grid; gap: 5px; align-content: start; min-width: 0; }
.wr-field-input, .wr-select { padding: 5px 9px; }
.wr-select { width: 100%; text-overflow: ellipsis; }
.wr-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--wr-muted); }
.wr-toggle input { accent-color: var(--wr-blue); margin: 0; }
.wr-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.wr-metric {
  display: grid;
  align-content: center;
  position: relative;
  gap: 7px;
  padding: 16px 18px;
  background: var(--wr-base);
  border: 1px solid var(--wr-line);
  border-radius: 10px;
}
.wr-metric strong { font-size: clamp(16px, 2.25cqw, 23px); font-weight: 650; font-variant-numeric: tabular-nums; }
.wr-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(48px, 1fr));
  gap: 6px;
  padding: 7px;
  overflow-x: auto;
  background: var(--wr-base);
  border: 1px solid var(--wr-line);
  border-radius: 13px;
}
.wr-day {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 7px 2px;
  font: inherit;
  line-height: 1.45;
  font-size: 12px;
  color: var(--wr-muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 9px;
  cursor: pointer;
}
.wr-day strong { font-size: 19px; color: var(--wr-ink); font-weight: 630; font-variant-numeric: tabular-nums; line-height: 1.2; }
.wr-day:hover { background: var(--wr-soft); }
.wr-day[aria-current="date"] strong { color: var(--wr-accent); }
.wr-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--wr-success); }
.wr-dot-empty { opacity: 0; }
.wr-segments { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9px; background: var(--wr-soft); }
.wr-segments button { min-height: 28px; background: transparent; border-color: transparent; padding: 3px 10px; color: var(--wr-muted); }
.wr-segments button[aria-pressed="true"] { color: var(--wr-accent); background: var(--wr-base); border-color: var(--wr-line); font-weight: 620; }
.wr-editor-menu { padding: 12px 14px 0; justify-content: space-between; }
.wr-textarea {
  display: block;
  width: 100%;
  min-height: 104px;
  resize: vertical;
  padding: 11px 12px;
  color: var(--wr-ink);
  background: var(--wr-base);
  border: 1px solid var(--wr-line);
  border-radius: 8px;
  font: inherit;
  line-height: 1.7;
}
.wr-journal { padding: 12px 14px 14px; }
.wr-journal .wr-textarea { min-height: 170px; border-color: transparent; background: var(--wr-soft); }
.wr-journal .wr-textarea:disabled { opacity: .65; }
.wr-journal.wr-dragging .wr-textarea { border-color: var(--wr-blue); background: var(--wr-selected); }
.wr-journal .wr-markdown { min-height: 170px; padding: 12px; }
.wr-textarea::placeholder, .wr-field-input::placeholder { color: var(--wr-muted); }
.wr-save {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.wr-save[data-state="saved"]::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--wr-success);
}
.wr-attachments { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; margin-top: 10px; }
.wr-attachment { margin: 0; display: grid; text-decoration: none; overflow: hidden; border: 1px solid var(--wr-line); border-radius: 8px; background: var(--wr-base); color: var(--wr-accent); }
.wr-attachment img { object-fit: contain; width: 100%; height: 64px; background: var(--wr-soft); }
.wr-attachment span { padding: 6px 9px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wr-markdown { color: var(--wr-ink); overflow-wrap: anywhere; line-height: 1.7; }
.wr-markdown > * + * { margin-top: 10px; }
.wr-markdown :is(h2, h3, h4) { margin: 18px 0 5px; }
.wr-markdown > :first-child { margin-top: 0; }
.wr-markdown > h2 { font-size: 20px; }
.wr-markdown :is(ul, ol) { margin-bottom: 0; padding-inline-start: 23px; }
.wr-markdown li { margin: 2px 0; }
.wr-markdown p { white-space: pre-wrap; }
.wr-markdown > p + p { margin-top: 9px; }
.wr-markdown input[type="checkbox"] { accent-color: var(--wr-blue); margin-inline-end: 7px; }
.wr-markdown a { color: var(--wr-accent); }
.wr-markdown code { background: var(--wr-soft); padding: 2px 4px; border-radius: 4px; }
.wr-markdown pre { white-space: pre-wrap; margin-bottom: 0; background: var(--wr-soft); padding: 9px 11px; border-radius: 8px; }
.wr-markdown pre code { padding: 0; }
.wr-markdown img { display: block; max-width: 100%; max-height: 480px; object-fit: contain; border-radius: 8px; }
.wr-markdown blockquote { margin-inline: 0; padding-inline-start: 12px; border-inline-start: 2px solid var(--wr-line); color: var(--wr-muted); }
.wr-table-wrap { overflow-x: auto; }
.wr-markdown table { border-collapse: collapse; width: 100%; font-size: 13px; }
.wr-markdown :is(th, td) { text-align: start; padding: 6px 9px; border: 1px solid var(--wr-line); min-width: 68px; }
.wr-markdown th { background: var(--wr-soft); }
.wr-markdown hr { border: none; border-top: 1px solid var(--wr-line); }
.wr-settings { padding: 12px 16px; }
.wr-settings summary { cursor: pointer; font-size: 13px; color: var(--wr-accent); }
.wr-settings[open] summary { margin-bottom: 11px; }
.wr-settings-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 10px 14px; }
.wr-settings-grid > :only-child { grid-column: 1 / -1; }
.wr-settings .wr-toggle { margin-top: 8px; }
.wr-wknames { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(120px,100%), 1fr)); gap: 8px; }
.wr-wknames .wr-wk-link {
  justify-content: space-between;
  align-items: start;
  flex-direction: column;
  text-align: start;
  min-height: 69px;
  gap: 5px;
  padding: 10px 14px;
  font-variant-numeric: tabular-nums;
}
.wr-wk-link strong { font-weight: 600; }
.wr-wk-link .wr-muted { display: inline-flex; gap: 6px; align-items: center; }
.wr-wk-link .wr-muted::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--wr-muted) 45%, transparent);
}
.wr-wk-link[data-ready="true"] .wr-muted::before { background: var(--wr-success); }
.wr-wk-link:hover:not(:disabled) { background: var(--wr-soft); }
.wr-goal { border: 1px solid var(--wr-line); border-radius: 8px; padding: 10px 12px; }
.wr-goal .wr-field-input { width: 100%; }
.wr-goal .wr-field + .wr-field { margin-top: 8px; }
.wr-goal-actions { display: flex; justify-content: flex-end; }
.wr-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.wr-thread-picker { min-width: 0; }
.wr-chat-scroll {
  height: clamp(200px, calc(100dvh - 530px), 680px);
  overflow: auto;
  overscroll-behavior-y: contain;
  overflow-anchor: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  padding-block: 16px;
  align-content: start;
}
.wr-turn { display: grid; gap: 8px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.wr-chat-user { justify-self: end; max-width: 88%; padding: 10px 15px; border-radius: 12px 12px 3px 12px; background: var(--wr-soft); white-space: pre-wrap; overflow-wrap: anywhere; }
.wr-chat-reply { justify-self: start; max-width: min(92%, 760px); min-width: 0; padding: 10px 15px; background: var(--wr-page); border-radius: 12px 12px 12px 3px; }
.wr-chat-label { display: block; margin-bottom: 5px; font-weight: 550; }
.wr-chat-compose { display: grid; gap: 9px; padding: 12px 18px; border-top: 1px solid var(--wr-line); }
.wr-chat-compose textarea { min-height: 72px; padding: 10px 12px; }
.wr-chat-draft {
  --wr-draft-accent: color-mix(in srgb, var(--wr-violet) 75%, var(--wr-ink));
  border-color: color-mix(in srgb, var(--wr-violet) 24%, var(--wr-base));
}
.wr-chat-draft .wr-card-head {
  background: color-mix(in srgb, var(--wr-violet) 5%, var(--wr-base));
  border-radius: 11px 11px 0 0;
}
.wr-chat-draft .wr-tile, .wr-draft-status {
  color: var(--wr-draft-accent);
  background: color-mix(in srgb, var(--wr-violet) 11%, var(--wr-base));
}
.wr-draft-status { padding: 4px 9px; font-weight: 550; font-size: 12px; border-radius: 7px; }
.wr-chat-draft .wr-card-foot { justify-content: flex-end; gap: 8px; padding-block: 10px; }
.wr-chat-draft .wr-journal-title { min-width: 0; flex: 1; }
.wr-chat-draft .wr-textarea { min-height: 180px; }
.wr-chat-draft .wr-card-foot .wr-meta { margin-inline-end: auto; }
@media (max-width: 560px) {
  .wr-chat-draft .wr-card-foot .wr-meta { flex-basis: 100%; }
}
.wr-chat-images { display: flex; flex-wrap: wrap; gap: 6px 12px; }
.wr-chat-images label { max-width: 100%; overflow-wrap: anywhere; }
.wr-chat-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(135px, 185px) auto;
  gap: 10px;
  align-items: end;
}
.wr-chat-controls .wr-field-input { width: 100%; }
.wr-chat-controls .wr-row { gap: 8px; }
@container wr-panel (max-width: 780px) {
  .wr-chat-controls { grid-template-columns: minmax(0, 1fr) minmax(140px, 170px); }
  .wr-chat-controls > .wr-row { grid-column: 1 / -1; }
  .wr-chat-scroll { height: clamp(235px, 36dvh, 480px); }
}
.wr-task-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(105px, 150px);
  align-items: end;
  gap: 8px 10px;
}
.wr-task-results {
  display: grid;
  list-style: none;
  margin: 0;
  padding: 0;
}
.wr-task-result {
  display: grid;
  gap: 5px;
  padding: 12px 18px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.wr-task-result + .wr-task-result { border-top: 1px solid var(--wr-line); }
.wr-task-result .wr-source-link { color: var(--wr-accent); }
.wr-task-snippet {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  white-space: pre-wrap;
  color: var(--wr-ink);
  font-size: 13px;
}
.wr-task-snippet mark { background: var(--wr-selected); color: var(--wr-accent); border-radius: 2px; }
.wr-chat-menu { position: relative; }
.wr-chat-menu > summary { width: max-content; }
.wr-chat-menu-panel {
  position: absolute;
  z-index: 2;
  top: calc(100% + 5px);
  inset-inline-end: 0;
  display: grid;
  gap: 2px;
  min-width: 120px;
  padding: 4px;
  border: 1px solid var(--wr-line);
  border-radius: 8px;
  background: var(--wr-base);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--wr-ink) 12%, transparent);
}
.wr-chat-menu-panel .wr-btn { text-align: start; }
.wr-source-dialog.wr-chat-dialog { width: min(440px, calc(100% - 24px)); }
.wr-btn-danger { color: var(--wr-error); border-color: var(--wr-error); }
.wr-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--wr-error) 9%, var(--wr-base)); border-color: var(--wr-error); }
.wr-fill { flex: 1 1 auto; }
.wr-danger-text { color: var(--wr-error); }
.wr-busy { cursor: progress; }
.wr-top-tools { min-width: 0; }
.wr-top-tools .wr-btn[aria-pressed="true"] { background: var(--wr-selected); color: var(--wr-accent); }
.wr-template-preview { min-width: 0; padding: 12px; background: var(--wr-soft); }
.wr-template-preview .wr-card-title { margin-bottom: 10px; }
.wr-template-preview .wr-markdown { max-height: 360px; overflow: auto; }
.wr-template-preview .wr-markdown h2 { font-size: 17px; }
.wr-settings-grid > .wr-template-settings { display: contents; }
.wr-template-settings > :not(.wr-field) { grid-column: 1 / -1; }
.wr-settings-grid .wr-model { min-width: 0; }
.wr-template-workbench { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.wr-template-workbench .wr-textarea { min-height: 310px; }
@container (max-width: 640px) {
  .wr-template-workbench { grid-template-columns: minmax(0, 1fr); }
}
.wr-evidence-index {
  margin-top: 18px;
  border-top: 1px solid var(--wr-line);
  padding-top: 10px;
}
.wr-evidence-index summary { cursor: pointer; color: var(--wr-accent); font-size: 13px; }
.wr-source-link { text-decoration: underline; text-underline-offset: 3px; }
.wr-source-dialog {
  width: min(700px, calc(100% - 24px));
  max-height: calc(100% - 32px);
  padding: 0;
  border: 1px solid var(--wr-line);
  border-radius: 12px;
  background: var(--wr-base);
  color: var(--wr-ink);
}
.wr-source-dialog::backdrop { background: color-mix(in srgb, var(--wr-ink) 33%, transparent); }
.wr-source-dialog .wr-card-head { position: sticky; top: 0; z-index: 1; background: var(--wr-base); }
.wr-source-dialog img { display: block; max-width: 100%; max-height: 65vh; object-fit: contain; }
.wr-source-data {
  margin: 0;
  padding: 12px;
  max-height: 55vh;
  overflow: auto;
  border-radius: 8px;
  background: var(--wr-soft);
  font-size: 12px;
  line-height: 1.55;
  tab-size: 4;
}
.wr-history-filters {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(136px, 1fr) minmax(130px, 1fr);
  gap: 10px;
  align-items: end;
}
.wr-history-filters .wr-field-input { width: 100%; }
.wr-history-layout {
  display: grid;
  grid-template-columns: minmax(225px, .85fr) minmax(0, 1.55fr);
  align-items: start;
  gap: 14px;
}
.wr-history-results { max-height: 520px; overflow: auto; }
.wr-history-result {
  display: grid;
  gap: 3px;
  width: 100%;
  text-align: start;
  border: 0;
  border-bottom: 1px solid var(--wr-line);
  border-radius: 0;
  padding: 10px 14px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wr-history-result:last-child { border-bottom: 0; }
.wr-history-result[aria-pressed="true"] {
  box-shadow: inset 3px 0 var(--wr-blue);
  background: var(--wr-selected);
  color: var(--wr-accent);
}
.wr-history-result:focus-visible { outline-offset: -3px; }
.wr-history-version { min-width: min(190px, 100%); flex: 1 1 190px; }
.wr-history-actions { align-items: end; }
@container wr-panel (max-width: 650px) {
  .wr-shell { padding-top: 20px; }
  .wr-history-layout { grid-template-columns: 1fr; }
  .wr-history-results { max-height: 260px; }
  .wr-history-filters { grid-template-columns: 1fr 1fr; }
  .wr-history-filters > :first-child { grid-column: 1 / -1; }
  .wr-chat-controls { grid-template-columns: minmax(0, 1fr); padding: 12px; }
  .wr-chat-controls > .wr-field { display: flex; align-items: center; }
  .wr-chat-controls > .wr-field span { flex-shrink: 0; }
  .wr-task-form { grid-template-columns: minmax(0, 1fr) minmax(84px, 105px); }
}
@container wr-panel (max-width: 420px) {
  .wr-shell { padding-inline: 12px; }
  .wr-settings-grid { grid-template-columns: 1fr; }
  .wr-card-head, .wr-card-body, .wr-card-foot { padding-inline: 12px; }
  .wr-task-result { padding-inline: 12px; }
}

.wr-top h1, .wr-journal-title, .wr-nav button, .wr-btn, .wr-week-summary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.wr-top h1 { gap: 12px; }
.wr-page svg { flex: 0 0 auto; }
.wr-tile, .wr-brand {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--wr-soft);
  color: var(--wr-accent);
}
.wr-brand { width: 38px; height: 38px; background: var(--wr-solid); color: var(--wr-base); }
.wr-nav button { gap: 7px; font-weight: 520; min-height: 45px; }
.wr-top-tools, .wr-journal-title { gap: 10px; }
.wr-btn { justify-content: center; gap: 6px; font-weight: 520; }
.wr-btn, .wr-select, .wr-day, .wr-nav button { transition: background-color .14s, color .14s, border-color .14s; }
.wr-week-summary { gap: 12px; font-size: 12px; color: var(--wr-muted); flex-wrap: wrap; }
.wr-week-summary strong { color: var(--wr-ink); font-weight: 650; font-variant-numeric: tabular-nums; }
.wr-week-summary progress { width: 76px; height: 5px; border: 0; border-radius: 6px; overflow: hidden; accent-color: var(--wr-blue); }
.wr-week-summary progress::-webkit-progress-bar { background: var(--wr-soft); }
.wr-week-summary progress::-webkit-progress-value { background: var(--wr-blue); border-radius: 5px; }
.wr-days, .wr-card, .wr-metric { box-shadow: 0 2px 6px color-mix(in srgb, var(--wr-ink) 3%, transparent); }
.wr-day[aria-current="date"]:not([aria-pressed="true"]) { background: var(--wr-soft); color: var(--wr-accent); }
.wr-day[aria-pressed="true"] { background: var(--wr-solid); color: var(--wr-base); border-color: transparent; }
.wr-day[aria-pressed="true"] strong { color: inherit; }
.wr-day[aria-pressed="true"] .wr-dot { background: currentColor; }
.wr-journal-columns { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 16px; }
.wr-journal-columns > .wr-card { display: flex; flex-direction: column; }
.wr-journal-columns .wr-card-head { padding-block: 17px; }
.wr-journal-columns .wr-card-title { gap: 2px; }
.wr-journal-columns .wr-editor-menu { padding: 12px 17px 0; }
.wr-journal-columns .wr-journal { flex: 1 0 auto; display: flex; flex-direction: column; padding: 8px 17px 14px; }
.wr-journal-columns .wr-journal :is(.wr-textarea, .wr-markdown) {
  flex: 1; min-height: clamp(200px, 31vh, 480px); padding: 10px 2px;
  background: transparent; font-size: 14px; line-height: 1.9;
}
.wr-journal-columns .wr-journal .wr-textarea:focus-visible { outline: 0; }
.wr-journal-columns > .wr-card:focus-within { border-color: color-mix(in srgb, var(--wr-blue) 50%, var(--wr-line)); }
.wr-journal-columns .wr-journal.wr-dragging .wr-textarea { background: var(--wr-soft); border-color: var(--wr-accent); }
.wr-journal-columns .wr-card-foot { padding-block: 11px; min-height: 59px; }
.wr-journal-columns .wr-card-body:empty { display: none; }
.wr-journal-columns .wr-card-body:has(> .wr-comparison) { padding-top: 0; }
.wr-organized .wr-tile { background: color-mix(in srgb, var(--wr-violet) 11%, var(--wr-base)); color: var(--wr-violet); }
.wr-organized .wr-card-foot { gap: 7px; }
.wr-organized .wr-card-foot .wr-btn { flex: 1 0 auto; }
.wr-empty-journal { flex: 1; display: grid; justify-items: center; align-content: center; gap: 9px; padding: 22px 8px; text-align: center; }
.wr-empty-journal .wr-tile { width: 44px; height: 44px; border-radius: 15px; }
.wr-empty-journal p { font-size: 13px; color: var(--wr-muted); }
.wr-empty-journal .wr-btn { color: var(--wr-accent); }
.wr-comparison { background: var(--wr-soft); padding: 14px; border-radius: 10px; }
.wr-comparison summary { cursor: pointer; font-weight: 600; }
.wr-comparison .wr-markdown { max-height: 250px; overflow: auto; }
.wr-save { font-size: 12px; padding: 4px 8px; border-radius: 7px; background: var(--wr-page); }
.wr-save[data-state="saved"] { color: color-mix(in srgb, var(--wr-success) 72%, var(--wr-ink)); background: color-mix(in srgb, var(--wr-success) 8%, var(--wr-base)); }
.wr-save:is([data-state="error"], [data-state="read-error"], [data-state="conflict"]) { color: var(--wr-error); }
.wr-save[data-state="saving"], .wr-save[data-state="pending"] { color: var(--wr-accent); }
.wr-metric svg { position: absolute; top: 16px; right: 16px; color: var(--wr-accent); }
.wr-metric:first-child { background: linear-gradient(125deg,var(--wr-base),var(--wr-soft)); }
.wr-chat-tools { display: flex; flex-wrap: wrap; gap: 8px; }
.wr-chat-tools > details { flex: 1 1 auto; }
.wr-chat-tools > details[open] { flex-basis: 100%; }
.wr-chat-tools .wr-toggle + .wr-toggle { margin-inline-start: 16px; }
.wr-chat-tools .wr-settings { padding: 10px 14px; box-shadow: none; }
.wr-toggle { cursor: pointer; }
.wr-template-workbench .wr-template-preview { background: var(--wr-page); padding: 16px; }
.wr-template-workbench .wr-markdown { background: var(--wr-base); padding: 16px; border-radius: 8px; min-height: 320px; }
.wr-template-workbench > section { min-width: 0; }
.wr-textarea { overflow-wrap: anywhere; }
.wr-page .wr-field:has(.wr-select), .wr-page .wr-field:has(.wr-field-input) { min-width: 0; }
@container wr-panel (max-width: 850px) {
  .wr-journal-columns { grid-template-columns: minmax(0, 1fr); }
  .wr-journal-columns .wr-journal :is(.wr-textarea, .wr-markdown) { min-height: 160px; }
  .wr-journal-columns .wr-organized .wr-journal :is(.wr-textarea, .wr-markdown) { min-height: 110px; }
  .wr-journal-columns .wr-card-head { padding-block: 12px; }
  .wr-week-summary progress { display: none; }
}
@container wr-panel (max-width: 650px) {
  .wr-nav { gap: 0; justify-content: space-between; margin-block: 10px 16px; }
  .wr-nav button { font-size: 13px; gap: 4px; }
  .wr-week-summary { order: 3; flex-basis: 100%; }
  .wr-week-summary progress { display: inline; }
  .wr-top { gap: 12px; }
  .wr-top-tools { flex: 1 0 100%; display: flex; }
  .wr-top .wr-field { display: flex; flex: 1; }
  .wr-top .wr-select { width: 100%; flex: 1; }
  .wr-days { grid-template-columns: repeat(7, minmax(0, 1fr)); padding: 5px; gap: 1px; }
  .wr-day strong { font-size: 16px; }
  .wr-day { padding: 5px 0; font-size: 11px; }
  .wr-header-year, .wr-nav button svg { display: none; }
  .wr-stack { gap: 12px; }
  .wr-period-label h2 { font-size: 16px; }
  .wr-metric { padding: 10px; }
  .wr-metric .wr-muted { font-size: 11px; }
  .wr-metric svg { display: none; }
  .wr-chat-tools .wr-settings { padding: 9px 10px; }
  .wr-chat-tools .wr-toggle + .wr-toggle { margin-inline-start: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .wr-btn, .wr-select, .wr-day, .wr-nav button { transition: none; }
}
`

    const { useEffect, useRef, useState } = React
    const SourceNavigation = React.createContext(null)
    const pad = (value) => String(value).padStart(2, '0')
    const weekdays = ['日', '一', '二', '三', '四', '五', '六']
    const imagePath = /^附件\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.(png|jpg|webp|gif)$/
    const attachmentPath = /^附件\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.(png|jpg|webp|gif|csv|tsv|json|txt)$/
    const IMAGE_DRAFT = '帮我读一下选中的图片，把主要内容写成今天的记录。保留看得清的文字、信息和数据，标出看不清的地方。'
    const localFallback = new Map()

    function dateText(date) {
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    function parseDate(text) {
      const [year, month, day] = text.split('-').map(Number)
      return new Date(year, month - 1, day)
    }

    function shiftDay(text, offset) {
      const date = parseDate(text)
      date.setDate(date.getDate() + offset)
      return dateText(date)
    }

    function mondayOf(text) {
      return shiftDay(text, 1 - (parseDate(text).getDay() || 7))
    }

    function shortDate(text) {
      const date = parseDate(text)
      return `${date.getMonth() + 1}月${date.getDate()}日`
    }

    function shiftMonth(text, offset) {
      const date = parseDate(`${text}-01`)
      date.setMonth(date.getMonth() + offset)
      return dateText(date).slice(0, 7)
    }

    function pref(key) {
      if (localFallback.has(key)) return localFallback.get(key)
      try { return window.localStorage.getItem(key) || '' } catch { return '' }
    }

    function remember(key, value) {
      try {
        if (value) window.localStorage.setItem(key, value)
        else window.localStorage.removeItem(key)
        localFallback.delete(key)
      } catch {
        localFallback.set(key, value)
      }
    }

    function storedDraft(key) {
      try { return JSON.parse(pref(key)) } catch { return null }
    }

    function query(path, args) {
      return `${path}?${new URLSearchParams(args)}`
    }

    async function api(path, init) {
      const response = await fetch(API + path, init)
      const body = await response.json().catch(() => null)
      if (!response.ok || body?.ok !== true) {
        throw Object.assign(new Error(body?.error || `请求失败（HTTP ${response.status}）`), { status: response.status })
      }
      return body
    }

    function post(path, payload) {
      return api(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    }

    async function streamChat(path, payload, onDelta) {
      const response = await fetch(API + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify(payload),
      })
      let result
      if (response.headers.get('content-type')?.includes('application/x-ndjson')) {
        const readLine = (line) => {
          if (!line.trim()) return
          const event = JSON.parse(line)
          if (typeof event.delta === 'string') onDelta(event.delta)
          else result = event
        }
        const reader = response.body?.getReader()
        if (reader) {
          const decoder = new TextDecoder()
          let pending = ''
          try {
            for (;;) {
              const { value, done } = await reader.read()
              pending += decoder.decode(value, { stream: !done })
              const lines = pending.split('\n')
              pending = lines.pop()
              for (const line of lines) readLine(line)
              if (done) break
            }
            readLine(pending)
          } finally {
            reader.releaseLock()
          }
        } else {
          (await response.text()).split('\n').forEach(readLine)
        }
      } else {
        // Compatible with a host still serving the previous JSON endpoint.
        result = await response.json().catch(() => null)
      }
      if (!response.ok || !result?.ok || !result.turn) {
        throw Object.assign(new Error(result?.error || (response.ok ? '回复中断，请重试' : `请求失败（HTTP ${response.status}）`)),
          { status: result?.status ?? response.status })
      }
      return result
    }

    function useResource(path) {
      const [revision, setRevision] = useState(0)
      const [state, setState] = useState(null)
      useEffect(() => {
        if (!path) return undefined
        const controller = new AbortController()
        api(path, { signal: controller.signal }).then(
          (data) => {
            if (!controller.signal.aborted) setState({ path, data, error: '' })
          },
          (error) => {
            if (!controller.signal.aborted) {
              setState((old) => ({ path, data: old?.path === path ? old.data : null, error: error.message }))
            }
          },
        )
        return () => controller.abort()
      }, [path, revision])
      const current = state?.path === path ? state : null
      return {
        data: current?.data ?? null,
        error: current?.error ?? '',
        reload: () => setRevision((value) => value + 1),
      }
    }

    function useJournal(root, date, onSaved, organized = false) {
      const key = `${NS}:${organized ? 'ai-draft' : 'draft'}:${JSON.stringify([root, date])}`
      const entryPath = organized ? '/entry/ai' : '/entry'
      const savePath = organized ? '/save/ai' : '/save'
      const current = useRef(null)
      const onSavedRef = useRef(onSaved)
      onSavedRef.current = onSaved
      const [readAttempt, setReadAttempt] = useState(0)
      const [snapshot, setSnapshot] = useState(null)

      function publish(record) {
        if (record.live) setSnapshot({
          key: record.key, text: record.text, ready: record.ready, status: record.status, error: record.error,
        })
      }

      function persistDraft(record) {
        remember(record.key, record.text === record.saved && !record.saving ? '' :
          JSON.stringify({ text: record.text, version: record.version }))
      }

      function flush(record = current.current) {
        if (!record?.ready) return Promise.resolve(true)
        window.clearTimeout(record.timer)
        if (record.status === 'conflict') return Promise.resolve(false)
        if (record.saving) return record.saving
        if (record.text === record.saved) return Promise.resolve(true)
        record.saving = (async () => {
          try {
            while (record.text !== record.saved) {
              const text = record.text
              record.status = 'saving'
              record.error = ''
              publish(record)
              const saved = await post(savePath, {
                root: record.root, date: record.date, content: text, expected: record.version,
              })
              record.saved = text
              record.version = saved.version
              persistDraft(record)
            }
            record.status = 'saved'
            if (record.live) onSavedRef.current?.()
            return true
          } catch (error) {
            record.status = error.status === 409 ? 'conflict' : 'error'
            record.error = error.message
            return false
          } finally {
            record.saving = null
            persistDraft(record)
            publish(record)
          }
        })()
        return record.saving
      }

      useEffect(() => {
        if (!root) return undefined
        const controller = new AbortController()
        const record = {
          key, root, date, text: '', saved: '', version: '', status: 'loading', error: '',
          live: true, ready: false, saving: null, timer: null,
        }
        current.current = record
        publish(record)
        api(query(entryPath, { root, date }), { signal: controller.signal }).then((body) => {
          if (!record.live) return
          const recovery = storedDraft(key)
          record.ready = true
          record.saved = body.content
          record.version = body.version
          const recovered = typeof recovery?.text === 'string' && recovery.text !== body.content
          record.text = recovered ? recovery.text : body.content
          if (recovered && recovery.version !== body.version) {
            record.status = 'conflict'
            record.error = '磁盘上的日志有新版本。可以保留草稿，或重新载入磁盘版本。'
          } else {
            record.status = recovered ? 'pending' : 'ready'
            if (recovered) record.timer = window.setTimeout(() => flush(record), 700)
            else remember(key, '')
          }
          publish(record)
        }).catch((error) => {
          if (!record.live) return
          record.status = 'read-error'
          record.error = error.message
          publish(record)
        })
        return () => {
          controller.abort()
          record.live = false
          flush(record)
        }
      }, [key, readAttempt])

      function change(text) {
        const record = current.current
        if (!record?.ready || record.key !== key) return false
        if (record.text === text) return true
        record.text = text
        if (record.status === 'conflict') {
          const recovery = storedDraft(record.key)
          remember(record.key, JSON.stringify({ text, version: recovery?.version ?? record.version }))
        } else {
          record.status = text === record.saved && !record.saving ? 'ready' : 'pending'
          record.error = ''
          persistDraft(record)
          window.clearTimeout(record.timer)
          record.timer = window.setTimeout(() => flush(record), 700)
        }
        publish(record)
        return true
      }

      function append(value, ref) {
        const record = current.current
        const text = record?.key === key ? record.text : ''
        if (!value.trim() || (ref && text.includes(`](${ref})`))) return false
        return change([text.trimEnd(), value.trim()].filter(Boolean).join('\n\n'))
      }

      async function resolveConflict(useDraft) {
        const record = current.current
        if (!record?.ready || record.status !== 'conflict') return false
        try {
          const latest = await api(query(entryPath, { root: record.root, date: record.date }))
          record.saved = latest.content
          record.version = latest.version
          if (!useDraft) record.text = latest.content
          record.status = 'ready'
          record.error = ''
          persistDraft(record)
          publish(record)
          return flush(record)
        } catch (error) {
          record.error = error.message
          publish(record)
          return false
        }
      }

      function forget() {
        const record = current.current
        if (record?.key === key) {
          window.clearTimeout(record.timer)
          record.text = record.saved
          remember(key, '')
        }
        setReadAttempt((value) => value + 1)
      }

      const shown = snapshot?.key === key ? snapshot : { status: 'loading', ready: false, text: '', error: '' }
      return {
        ...shown, change, append, flush: () => flush(), resolveConflict,
        version: () => current.current?.key === key ? current.current.version : '',
        retry: () => setReadAttempt((value) => value + 1), forget,
      }
    }

    function Button({ children, variant = '', className = '', ...props }) {
      return h('button', { type: 'button', className: `wr-btn ${variant ? `wr-btn-${variant}` : ''} ${className}`, ...props }, children)
    }

    function Field({ label, children }) {
      return h('label', { className: 'wr-field' }, h('span', null, label), children)
    }

    function Notice({ children, error = false }) {
      return h('p', { className: `wr-notice${error ? ' wr-danger' : ''}`, role: error ? 'alert' : 'status' }, children)
    }

    function Segments({ value, items, onChange, label }) {
      return h('div', { className: 'wr-segments', role: 'group', 'aria-label': label },
        items.map(([id, title]) => h(Button, { key: id, 'aria-pressed': value === id, onClick: () => onChange(id) }, title)))
    }

    function attachmentUrl(root, ref, name = '') {
      return API + query('/attachment', { root, ref, name })
    }

    function attachmentsIn(source) {
      const result = new Map()
      for (const match of source.matchAll(/!?\[([^\]\n]*)\]\((附件\/[^)\s]+)\)/g)) {
        const [full, name, ref] = match
        if (attachmentPath.test(ref)) result.set(ref, { full, name, ref, image: imagePath.test(ref) })
      }
      return [...result.values()]
    }

    const documentReference = /\d{4}(?:(?:-\d{2}-\d{2}(?: AI 整理)?|-W\d{2} (?:总结|评价)|-\d{2} (?:月报|目标复盘))\.md|-\d{2} 目标\.json)/.source
    const documentPath = new RegExp(`^${documentReference}$`)
    const inlineTokens = new RegExp([
      /!?\[([^\]\n]*)\]\((<[^>\n]+>|[^)\n]+)\)/.source,
      /`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|~~([^~\n]+)~~/.source,
      `(?<![\\\\/\\w])(${documentReference})(?![-.\\w])`,
      /\b(\d{4}-\d{2}-\d{2})(?=\s*(?:的)?(?:日志|记录))/.source,
    ].join('|'), 'g')

    function relativeReference(value) {
      if (!value) return ''
      const path = value.trim().replace(/^<(.+)>$/, '$1')
      try { return decodeURIComponent(path).replace(/^\.\//, '') } catch { return '' }
    }

    function citation(root, ref, label, openSource, props) {
      return h('a', {
        ...props,
        className: 'wr-source-link',
        href: API + query('/evidence', { root, ref }),
        title: `查看来源 ${ref}`,
        onClick(event) {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          openSource({ ref, label })
        },
      }, label)
    }

    function inline(source, root, openSource) {
      const nodes = []
      let offset = 0
      for (const match of source.matchAll(inlineTokens)) {
        const [raw, label, url, code, bold, under, italic, strike, bareFile, bareDate] = match
        if (offset < match.index) nodes.push(source.slice(offset, match.index))
        const props = { key: match.index }
        const ref = relativeReference(url)
        const impliedRef = bareFile ?? (bareDate ? `${bareDate}.md` : code)
        if (root && attachmentPath.test(ref)) {
          const href = attachmentUrl(root, ref, label)
          if (raw.startsWith('!') && imagePath.test(ref)) {
            nodes.push(h('img', { ...props, src: href, alt: label, loading: 'lazy' }))
          } else if (openSource) {
            nodes.push(citation(root, ref, label || '数据附件', openSource, props))
          } else {
            nodes.push(h('a', { ...props, href, download: label }, label || '下载附件'))
          }
        } else if (root && openSource && documentPath.test(ref)) {
          nodes.push(citation(root, ref, label || ref, openSource, props))
        } else if (root && openSource && documentPath.test(impliedRef ?? '')) {
          nodes.push(citation(root, impliedRef, bareDate ?? bareFile ?? code, openSource, props))
        } else if (url && !raw.startsWith('!') && /^https?:\/\/\S+$/i.test(url)) {
          nodes.push(h('a', { ...props, href: url, target: '_blank', rel: 'noopener noreferrer' }, label || url))
        } else if (code) nodes.push(h('code', props, code))
        else if (bold || under) nodes.push(h('strong', props, inline(bold || under, root, openSource)))
        else if (italic) nodes.push(h('em', props, inline(italic, root, openSource)))
        else if (strike) nodes.push(h('del', props, inline(strike, root, openSource)))
        else nodes.push(raw)
        offset = match.index + raw.length
      }
      if (offset < source.length) nodes.push(source.slice(offset))
      return nodes
    }

    function Markdown({ source, root, evidence = false }) {
      const openSource = React.useContext(SourceNavigation)
      const renderInline = (text) => inline(text, root, evidence ? openSource : null)
      const lines = source.replace(/\r\n?/g, '\n')
        .replace(/^<!-- (?:wr-merged-organized:[a-f0-9]{64}|\/wr-merged-organized) -->\n?/gm, '')
        .split('\n')
      const blocks = []
      const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
      const listLine = /^\s*(?:([-+*])|(\d+)[.)])\s+(.*)$/
      const fenceLine = /^\s{0,3}([`~])\1{2,}/
      const tableDivider = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/
      let cursor = 0
      while (cursor < lines.length) {
        const key = cursor
        const line = lines[cursor++]
        const body = line.trim()
        if (!body) continue
        const fence = fenceLine.exec(line)
        const heading = /^(#{1,6})\s+(.+)$/.exec(body)
        const list = listLine.exec(line)
        if (fence) {
          const content = []
          while (cursor < lines.length && fenceLine.exec(lines[cursor])?.[1] !== fence[1]) content.push(lines[cursor++])
          if (cursor < lines.length) cursor++
          blocks.push(h('pre', { key }, h('code', null, content.join('\n'))))
        } else if (heading) {
          blocks.push(h(`h${Math.min(4, heading[1].length + 1)}`, { key }, renderInline(heading[2])))
        } else if (body.includes('|') && tableDivider.test(lines[cursor] || '')) {
          const header = cells(body)
          const rows = []
          cursor++
          while (lines[cursor]?.includes('|')) rows.push(cells(lines[cursor++]))
          blocks.push(h('div', { key, className: 'wr-table-wrap' }, h('table', null,
            h('thead', null, h('tr', null, header.map((cell, index) => h('th', { key: index }, renderInline(cell))))),
            h('tbody', null, rows.map((row, index) => h('tr', { key: index },
              header.map((_cell, column) => h('td', { key: column }, renderInline(row[column] || '')))))))))
        } else if (list) {
          const items = []
          const ordered = list[2] !== undefined
          let item = list
          while (item && (item[2] !== undefined) === ordered) {
            const task = /^\[([xX ])\]\s*(.*)$/.exec(item[3])
            items.push(h('li', { key: items.length }, task
              ? [h('input', { key: 'task', type: 'checkbox', checked: task[1] !== ' ', disabled: true }), ...renderInline(task[2])]
              : renderInline(item[3])))
            item = listLine.exec(lines[cursor] || '')
            if (item && (item[2] !== undefined) === ordered) cursor++
          }
          blocks.push(h(ordered ? 'ol' : 'ul', { key, start: ordered ? Number(list[2]) : undefined }, items))
        } else if (/^(?:---+|\*\*\*+|___+)$/.test(body)) {
          blocks.push(h('hr', { key }))
        } else if (body.startsWith('> ')) {
          const quote = [body.slice(2)]
          while (lines[cursor]?.trimStart().startsWith('> ')) quote.push(lines[cursor++].trimStart().slice(2))
          blocks.push(h('blockquote', { key }, renderInline(quote.join('\n'))))
        } else {
          const paragraph = [line]
          while (
            lines[cursor]?.trim() && !/^\s*(?:#{1,6}\s|>\s|---+\s*$|!?\[[^\]]*\]\(附件\/)/.test(lines[cursor]) &&
            !listLine.test(lines[cursor]) && !fenceLine.test(lines[cursor]) &&
            !tableDivider.test(lines[cursor + 1] || '')
          ) paragraph.push(lines[cursor++])
          blocks.push(h('p', { key }, renderInline(paragraph.join('\n'))))
        }
      }
      return h('div', { className: 'wr-markdown' }, blocks)
    }

    function ReportedMarkdown({ source, root }) {
      const sources = new Set()
      const marker = /^<!-- wr-evidence -->\r?\n## 资料来源\r?\n\r?\n((?:- \[[^\r\n]+\]\([^\r\n]+\)(?:\r?\n|$))+)/gm
      const content = source.replace(/^<!-- \/?wr-task-archive -->(?:\r?\n|$)/gm, '').replace(marker, (_block, links) => {
        for (const link of links.trim().split(/\r?\n/)) sources.add(link)
        return '\n'
      })
      return h(React.Fragment, null,
        h(Markdown, { source: content, root, evidence: true }),
        sources.size ? h('details', { className: 'wr-evidence-index' },
          h('summary', null, '资料来源'),
          h(Markdown, { source: [...sources].join('\n'), root, evidence: true })) : null)
    }

    function routeFromValue(value) {
      const [provider, model] = value.split('\u0000')
      return provider && model ? { provider, model } : {}
    }

    function isFreeLane(provider, id) {
      return provider.endsWith('-free') || id.startsWith('free:')
    }

    function ModelField({ options, settings, vision = false }) {
      const { choice, showFree, select, toggleFree } = settings
      const groups = options.data?.groups ?? []
      const defaultRoute = options.data?.defaultRoute
      const freeCount = groups.reduce((total, group) =>
        total + group.models.filter((model) => isFreeLane(group.id, model.id)).length, 0)
      const selected = routeFromValue(choice)
      const selectedInfo = groups.find((group) => group.id === selected.provider)?.models.find((model) => model.id === selected.model)
      return h('div', { className: 'wr-model' },
        h(Field, { label: '模型' }, h('select', { className: 'wr-select', value: choice, onChange: (event) => select(event.target.value) },
          h('option', { value: '' }, defaultRoute ? `默认 · ${defaultRoute.model}` : 'DSH 默认模型'),
          groups.map((group) => {
            const models = group.models.filter((model) => showFree || !isFreeLane(group.id, model.id))
            return models.length ? h('optgroup', { key: group.id, label: group.name }, models.map((model) => h('option', {
              key: model.id, value: `${group.id}\u0000${model.id}`, title: `${group.id} · ${model.id}`,
            }, [model.name, model.inputModalities?.includes('image') ? '支持图片' : '', model.badge].filter(Boolean).join(' · ')))) : null
          }))),
        freeCount ? h('label', { className: 'wr-toggle' }, h('input', {
          type: 'checkbox', checked: showFree, onChange: (event) => toggleFree(event.target.checked),
        }), `显示免费模型（${freeCount}）`) : null,
        vision && selectedInfo && !selectedInfo.inputModalities?.includes('image')
          ? h('p', { className: 'wr-muted' }, '读图时请选择标注「支持图片」的模型。') : null,
        options.error ? h('p', { className: 'wr-muted' }, '暂时无法读取模型列表，可用默认模型。') :
          !options.data ? h('p', { className: 'wr-muted' }, '正在读取模型…') :
          !groups.length && options.data.failures?.length ? h('p', { className: 'wr-muted' }, '模型目录暂不可用。') : null)
    }

    const glyphs = {
      daily: 'M5 3h12a2 2 0 0 1 2 2v15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v17m3-12h6m-6 4h4',
      chat: 'M7 18l-4 3 1-5a8 8 0 0 1-1-4V9a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v3a6 6 0 0 1-6 6H7Zm1-7h.1m3.9 0h.1m3.9 0h.1',
      weekly: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h5',
      monthly: 'M3 20h18M5 16V9h3v7m3 0V4h3v12m3 0v-5h3v5',
      history: 'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
      photo: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 17l5-5 4 4 4-5 5 6M16 8a1 1 0 1 0-2 0 1 1 0 1 0 2 0Z',
      spark: 'M10 3c.8 6.4 2.6 8.2 9 9-6.4.8-8.2 2.6-9 9-.8-6.4-2.6-8.2-9-9 6.4-.8 8.2-2.6 9-9ZM19 2v5m-2.5-2.5h5',
      pen: 'M14 5l5 5M4 20l4.5-1L21 6.5 17.5 3 5 15.5 4 20ZM14 20h7',
      arrow: 'M4 12h16m-6-6 6 6-6 6',
      merge: 'M6 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 0 5-5V3m-4 4 4-4 4 4M6 4v3a5 5 0 0 0 2 4',
      check: 'M5 12l4 4L19 6',
      chevron: 'm9 5 7 7-7 7',
    }

    function Glyph({ name, size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false }, h('path', { d: glyphs[name] }))
    }

    function JournalTitle({ organized, name, detail }) {
      return h('div', { className: 'wr-journal-title' },
        h('span', { className: 'wr-tile' }, h(Glyph, { name: organized ? 'spark' : 'pen', size: 18 })),
        h('div', { className: 'wr-card-title' },
          h('h3', null, name), h('span', { className: 'wr-meta wr-date' }, detail)))
    }

    function WeekPeriod({ date, today, move, choose, days }) {
      const total = days?.reduce((sum, day) => sum + day.tasks, 0)
      const complete = days?.reduce((sum, day) => sum + day.completed, 0)
      const start = mondayOf(date)
      const end = shiftDay(start, 6)
      return h('div', { className: 'wr-period' },
        h('div', { className: 'wr-period-label' },
          h('h2', { className: 'wr-date' }, `${shortDate(start)} – ${shortDate(end)}`),
          h('span', { className: 'wr-muted wr-header-year' }, start.slice(0, 4) === end.slice(0, 4)
            ? `${start.slice(0, 4)} 年${start === mondayOf(today) ? ' · 本周' : ''}`
            : `${start.slice(0, 4)} – ${end.slice(0, 4)} 年`)),
        days ? h('div', { className: 'wr-week-summary' },
          h('span', null, '已记录 ', h('strong', null, days.filter((day) => day.hasEntry).length), ' / 7 天'),
          total ? h('span', null, '完成任务 ', h('strong', null, complete + ' / ' + total)) : null,
          total ? h('progress', { value: complete, max: total, 'aria-label': '本周任务完成进度' }) : null) : null,
        h('div', { className: 'wr-row' },
          h(Button, { variant: 'icon', 'aria-label': '上一周', title: '上一周', onClick: () => move(-7) }, '‹'),
          h(Button, { variant: 'icon', 'aria-label': '下一周', title: '下一周', onClick: () => move(7) }, '›'),
          h(Button, { variant: 'quiet', disabled: date === today, onClick: () => choose(today) }, '回到今天')))
    }

    function Metrics({ items }) {
      return h('div', { className: 'wr-metrics' }, items.map(([label, value, icon]) => h('div', {
        className: 'wr-metric', key: label,
      }, h('span', { className: 'wr-muted' }, label), h('strong', null, value),
      icon ? h(Glyph, { name: icon, size: 18 }) : null)))
    }

    function DayStrip({ date, today, days, choose }) {
      const start = mondayOf(date)
      return h('div', { className: 'wr-days', role: 'group', 'aria-label': '选择日志日期' },
        Array.from({ length: 7 }, (_unused, index) => {
          const day = shiftDay(start, index)
          const entry = days.find((item) => item.date === day)
          return h('button', {
            key: day, type: 'button', className: 'wr-day', 'aria-pressed': day === date,
            'aria-current': day === today ? 'date' : undefined,
            title: `${day} · ${entry?.hasEntry ? '有记录' : '无记录'}`, onClick: () => choose(day),
          }, h('span', null, `周${weekdays[parseDate(day).getDay()]}`),
          h('strong', null, day.slice(-2)),
          h('span', { className: `wr-dot${entry?.hasEntry ? '' : ' wr-dot-empty'}`, 'aria-hidden': true }))
        }))
    }

    function SaveStatus({ status }) {
      const stateLabels = {
        loading: '读取中…', ready: '自动保存', pending: '等待保存', saving: '保存中…',
        saved: '已保存', error: '保存失败', 'read-error': '读取失败', conflict: '保存冲突',
      }
      return h('span', { className: 'wr-meta wr-save', role: 'status', 'data-state': status }, stateLabels[status])
    }

    function DailyView({ root, date, journal, uploading, onUpload, onReadImages }) {
      const [mode, setMode] = useState('edit')
      const [dragging, setDragging] = useState(false)
      const imageInput = useRef(null)
      const attachments = attachmentsIn(journal.text)
      const images = attachments.filter((item) => item.image)
      const editable = journal.ready && journal.status !== 'conflict'
      return h('section', { className: 'wr-card', 'aria-label': '每日日志' },
        h('div', { className: 'wr-card-head' },
          h(JournalTitle, { name: '实际记录', detail: shortDate(date) + ' · 周' + weekdays[parseDate(date).getDay()] }),
          h(SaveStatus, { status: journal.status })),
        h('div', { className: 'wr-editor-menu' },
          h(Segments, { label: '日志模式', value: mode, items: [['edit', '编辑'], ['preview', '预览']], onChange: setMode }),
          h(Button, { variant: 'quiet', disabled: !editable || uploading, onClick: () => imageInput.current?.click() }, h(Glyph, { name: 'photo' }), '插入图片'),
          h('input', {
            ref: imageInput, type: 'file', hidden: true, accept: 'image/png,image/jpeg,image/webp,image/gif',
            multiple: true, 'aria-label': '选择图片文件',
            onChange(event) {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              onUpload(files)
            },
          })),
        h('div', {
          className: `wr-journal${dragging ? ' wr-dragging' : ''}`,
          onDragOver(event) {
            if (!event.dataTransfer.types.includes('Files')) return
            event.preventDefault()
            if (editable) setDragging(true)
          },
          onDragLeave(event) {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
          },
          onDrop(event) {
            if (!event.dataTransfer.files.length) return
            event.preventDefault()
            setDragging(false)
            if (editable) onUpload(Array.from(event.dataTransfer.files))
          },
        }, mode === 'edit' ? h('textarea', {
          className: 'wr-textarea', value: journal.text, disabled: !journal.ready, spellCheck: false,
          'aria-label': '当天日志',
          placeholder: journal.ready ? '写下今天想记的事，也可以直接粘贴或拖入图片。' : '正在读取所选日期的日志…',
          onChange: (event) => journal.change(event.target.value),
          onBlur: () => journal.flush(),
          onPaste(event) {
            const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith('image/'))
            if (!files.length || !editable) return
            event.preventDefault()
            onUpload(files)
          },
        }) : journal.text.trim() ? h(Markdown, { source: journal.text, root }) : h('p', { className: 'wr-note' }, '写下内容或添加图片后，可在这里预览。'),
        mode === 'edit' && attachments.length ? h('div', { className: 'wr-attachments', 'aria-label': '日志附件' },
          attachments.map((item) => h('a', {
            key: item.ref, className: 'wr-attachment', href: attachmentUrl(root, item.ref, item.name),
            ...(item.image ? { target: '_blank', rel: 'noopener noreferrer' } : { download: item.name }),
          }, item.image ? h('img', { src: attachmentUrl(root, item.ref), alt: item.name, loading: 'lazy' }) : null,
          h('span', { title: item.name }, item.name)))) : null,
        journal.error ? h(Notice, { error: true }, journal.error) : null),
        h('div', { className: 'wr-card-foot' },
          h('span', { className: 'wr-muted', role: 'status' }, uploading
            ? '正在保存图片…' : images.length ? `${images.length} 张图片 · 原件已保存` : '支持 Markdown、粘贴截图和拖入图片'),
          journal.status === 'error' ? h(Button, { onClick: () => journal.flush() }, '重试保存')
            : journal.status === 'read-error' ? h(Button, { onClick: journal.retry }, '重新读取')
              : journal.status === 'conflict' ? h('div', { className: 'wr-row' },
                h(Button, { onClick: () => journal.resolveConflict(false) }, '载入磁盘版本'),
                h(Button, { variant: 'primary', onClick: () => journal.resolveConflict(true) }, '用草稿覆盖'))
                : images.length ? h(Button, { variant: 'primary', disabled: uploading, onClick: () => onReadImages(images) }, '用 AI 读图') : null))
    }

    // Manual toggles are independent. A successful generation focuses only its own result.
    function useReportPanels(scope, reload) {
      const [panels, setPanels] = useState({ scope })
      useEffect(() => setPanels({ scope }), [scope])
      return (kind) => ({
        expanded: panels.scope === scope && !!panels[kind],
        toggle: () => setPanels((old) => ({ ...old, [kind]: !old[kind] })),
        generated() {
          setPanels((old) => old.scope === scope ? { scope, [kind]: true } : old)
          reload()
        },
      })
    }

    function WritingEditor({ root, writing, draft, setDraft, reload }) {
      const { preset, prompt, version } = draft ?? writing
      const [saving, setSaving] = useState(false)
      const [saved, setSaved] = useState(false)
      const [error, setError] = useState('')
      const inputId = React.useId()
      const title = writing.kind === 'month' ? '月报模板与提示词' : '周报评价模板与提示词'
      function change(next) {
        setSaved(false)
        const values = { preset, prompt, version, ...next }
        setDraft(values.preset === writing.preset && values.prompt === writing.prompt ? null : values)
      }
      function cancel() {
        setDraft(null)
        setSaved(false)
        if (error) reload()
        setError('')
      }
      const choice = writing.choices.find((item) => item.id === preset)
      const custom = preset === 'custom'
      const count = Array.from(prompt).length
      const invalid = count > writing.limit ? '提示词超出长度限制，请精简后保存。'
        : custom && !prompt.trim() ? '请输入你希望 AI 遵循的写作要求。' : ''
      async function save() {
        if (saving || invalid) return
        setSaving(true)
        setError('')
        try {
          await post('/report-style/save', { root, kind: writing.kind, preset, prompt, expected: version })
          setSaved(true)
          setDraft(null)
          reload()
        } catch (err) {
          setError(err.message)
        } finally {
          setSaving(false)
        }
      }
      return h('div', { className: 'wr-writing', role: 'group', 'aria-label': title },
        h('h3', { className: 'wr-writing-title' }, title),
        writing.warning && h(Notice, { error: true }, writing.warning),
        h('div', { className: 'wr-writing-choices' }, writing.choices.map(({ id, label }) =>
          h(Button, { key: id, 'aria-pressed': preset === id, disabled: saving, onClick: () => change({ preset: id }) },
            preset === id && h(Glyph, { name: 'check', size: 14 }), label))),
        h('p', { className: 'wr-writing-rule' }, choice.body),
        h('label', { htmlFor: inputId }, custom ? '自定义提示词' : '补充提示词（可选）',
          h('span', { className: 'wr-meta', 'aria-hidden': true }, count + ' / ' + writing.limit)),
        h('textarea', {
          className: 'wr-textarea', id: inputId, value: prompt, disabled: saving, required: custom,
          placeholder: writing.hint, rows: 3,
          onChange: (event) => change({ prompt: event.target.value }),
        }),
        error && h(Notice, { error: true }, error),
        h('div', { className: 'wr-writing-actions' },
          h('span', { className: 'wr-meta', role: 'status' },
            invalid || (saved ? '已保存，下次生成时使用。' : '仅对当前工作区生效，下次生成时使用。')),
          h(Button, { variant: 'quiet', disabled: saving, onClick: () => change({ preset: 'brief', prompt: '' }) }, '恢复默认'),
          h(Button, { disabled: saving || (!draft && !error), onClick: cancel }, '取消修改'),
          h(Button, {
            variant: 'primary', disabled: saving || !!invalid || (!draft && !writing.warning), onClick: save,
          }, saving ? '正在保存…' : '保存设置')))
    }

    function ReportCard({ root, title, report, description, empty, action, expanded, toggle, generated }) {
      const [copyState, setCopyState] = useState('')
      const heading = useRef(null)
      const reveal = useRef(null)
      const bodyId = React.useId()
      function showResult() {
        reveal.current = { previous: report }
        generated()
      }
      React.useLayoutEffect(() => {
        // Wait for the fresh report. The old shorter result can have very different scroll bounds.
        if (!reveal.current || !report || reveal.current.previous === report) return
        reveal.current = null
        if (!expanded || !heading.current) return
        const header = heading.current.closest('.wr-card-head')
        const viewport = header.closest('.wr-page').getBoundingClientRect()
        const rect = header.getBoundingClientRect()
        if (rect.top < viewport.top || rect.bottom > viewport.bottom - 100) {
          header.scrollIntoView({ block: 'start' })
        }
      }, [report, expanded])
      useEffect(() => setCopyState(''), [report?.content])
      async function copy() {
        try {
          await navigator.clipboard.writeText(report.content)
          setCopyState('已复制')
        } catch {
          setCopyState('复制失败')
        }
      }
      function collapseFromEnd() {
        toggle()
        const button = heading.current
        if (!button) return
        button.focus({ preventScroll: true })
        button.scrollIntoView({ block: 'nearest' })
      }
      const label = expanded ? '收起' : '展开'
      const subtitle = [report?.name, description, report?.stale && '依据已更新'].filter(Boolean).join(' · ')
      return h('section', { className: 'wr-card wr-report', 'aria-label': title, 'data-collapsed': !!report && !expanded },
        h('div', { className: 'wr-card-head' },
          h('h3', { className: 'wr-report-heading', 'aria-label': title }, report ? h('button', {
            ref: heading, type: 'button', className: 'wr-report-toggle',
            'aria-label': label + title, 'aria-expanded': expanded, 'aria-controls': bodyId,
            'aria-describedby': bodyId + '-description', onClick: toggle,
          },
          h('span', { className: 'wr-tile' }, h(Glyph, { name: 'chevron' })),
          h('span', { className: 'wr-card-title' },
            h('span', { className: 'wr-report-name' }, title, h('span', { className: 'wr-report-state' }, label)),
            h('span', { className: 'wr-meta', id: bodyId + '-description' }, subtitle))) : title),
          h('div', { className: 'wr-row' },
            report ? h(Button, { variant: 'quiet', onClick: copy }, copyState || '复制 Markdown') : null,
            action(showResult))),
        !report ? h('p', { className: 'wr-note' }, empty) :
          h('div', { id: bodyId, hidden: !expanded }, expanded && h(React.Fragment, null,
            report.stale ? h('p', { className: 'wr-note' }, '依据已更新，可重新生成以核对最新记录。') : null,
            h('div', { className: 'wr-card-body' }, h(ReportedMarkdown, { root, source: report.content })),
            h('div', { className: 'wr-report-bottom' },
              h(Button, { variant: 'quiet', onClick: collapseFromEnd }, h(Glyph, { name: 'chevron' }), '收起正文')))))
    }

    function TemplateSettings({ root, templates, selected, chooseTemplate, reload, start, end }) {
      const renderDates = (body) => start && end ? body.replaceAll('<起止日期>', start + ' 至 ' + end) : body
      const [editing, setEditing] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [previewing, setPreviewing] = useState(false)
      const preview = useResource(previewing ? query('/template/preview', { root, id: selected }) : '')
      async function open(id) {
        setError('')
        if (id === null) {
          setEditing({ original: '', name: '', body: '' })
          return
        }
        setBusy(true)
        try {
          if (id.startsWith('custom:')) {
            const item = await api(query('/template/get', { root, name: id.slice(7) }))
            setEditing({ original: item.name, name: item.name, body: item.body, expected: item.version })
          } else {
            const item = await api(query('/template/preview', { root, id }))
            setEditing({ original: '', name: item.copyName || item.name + '副本', body: item.content })
          }
        } catch (error) {
          setError(error.message)
        } finally {
          setBusy(false)
        }
      }

      async function save(remove) {
        setBusy(true)
        setError('')
        try {
          if (remove) {
            await post('/template/delete', { root, name: editing.original })
            if (selected === `custom:${editing.original}`) chooseTemplate('')
          } else {
            const result = await post('/template/save', { root, ...editing })
            chooseTemplate(`custom:${result.name}`)
            setPreviewing(true)
          }
          setEditing(null)
          reload()
          preview.reload()
        } catch (error) {
          setError(error.message)
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'wr-stack wr-template-settings' },
        h(Field, { label: '周报模板' },
          h('select', { className: 'wr-select', value: selected, disabled: !!editing || busy,
            onChange: (event) => chooseTemplate(event.target.value) },
            h('option', { value: '' }, '默认四段结构'),
            templates.map(({ id, name }) => h('option', { key: id, value: id }, name)))),
        !editing ? h('div', { className: 'wr-row' },
          h(Button, { 'aria-expanded': previewing, onClick: () => setPreviewing(!previewing) }, previewing ? '收起模板预览' : '预览模板'),
          h(Button, { disabled: busy, onClick: () => open(selected) }, h(Glyph, { name: 'pen' }), '编辑所选模板'),
          h(Button, { disabled: busy, onClick: () => open(null) }, '新建模板')) : null,
        previewing && !editing ? h('section', { className: 'wr-card wr-template-preview', 'aria-label': '模板预览' },
          preview.error ? h(Notice, { error: true }, preview.error)
            : preview.data ? h(React.Fragment, null,
              h('div', { className: 'wr-card-title' }, h('strong', null, preview.data.name)),
              h(Markdown, { source: renderDates(preview.data.content) }))
              : h('p', { className: 'wr-muted' }, '正在读取模板…')) : null,
        editing ? h('div', { className: 'wr-template-workbench' },
          h('section', { className: 'wr-stack', 'aria-label': '编辑模板' },
          h(Field, { label: '模板名称' }, h('input', {
            className: 'wr-field-input', value: editing.name, maxLength: 60,
            onChange: (event) => setEditing({ ...editing, name: event.target.value }),
          })),
          h(Field, { label: 'Markdown 模板' }, h('textarea', {
            className: 'wr-textarea', value: editing.body, maxLength: 20000,
            onChange: (event) => setEditing({ ...editing, body: event.target.value }),
          })),
          h('div', { className: 'wr-row' },
            h(Button, { variant: 'primary', disabled: busy || !editing.name.trim() || !editing.body.trim(), onClick: () => save(false) }, h(Glyph, { name: 'check' }), '保存模板'),
            editing.original ? h(Button, { disabled: busy, onClick: () => save(true) }, '删除模板') : null,
            h(Button, { variant: 'quiet', disabled: busy, onClick: () => setEditing(null) }, '取消'))),
          h('section', { className: 'wr-card wr-template-preview', 'aria-label': '模板实时预览' },
            h('div', { className: 'wr-card-title' }, h('strong', null, '模板效果')),
            editing.body.trim() ? h(Markdown, { source: renderDates(editing.body) })
              : h('p', { className: 'wr-muted' }, '开始编辑后可在这里查看预览。'))) : null,
        error ? h(Notice, { error: true }, error) : null)
    }

    function ReportSettings({ options, settings, children, root, writing, draft, setDraft, reload }) {
      return h('details', { className: 'wr-card wr-settings' },
        h('summary', null, '模型设置',
          writing && draft && h('span', { className: 'wr-writing-pending' }, '模板修改尚未保存')),
        h('div', { className: 'wr-settings-grid' }, h(ModelField, { options, settings }), children),
        writing && h(WritingEditor, { root, writing, draft, setDraft, reload }))
    }

    function JobNotice({ job, tag }) {
      if (job?.tag !== tag) return null
      if (job.error) return h(Notice, { error: true }, job.error)
      return job.busy ? h(Notice, null, job.label) : null
    }

    function JournalError({ journal }) {
      if (!journal.error) return null
      return h('div', { className: 'wr-stack' },
        h(Notice, { error: true }, journal.error),
        journal.status === 'error' ? h('div', null, h(Button, { onClick: journal.flush }, '重试保存日志')) : null,
        journal.status === 'read-error' ? h('div', null, h(Button, { onClick: journal.retry }, '重新读取日志')) : null,
        journal.status === 'conflict' ? h('div', { className: 'wr-row' },
          h(Button, { onClick: () => journal.resolveConflict(false) }, '载入磁盘版本'),
          h(Button, { variant: 'primary', onClick: () => journal.resolveConflict(true) }, '用草稿覆盖')) : null)
    }

    function WeeklyView({ root, data, error, reload, options, settings, selection, chooseTemplate, job, tag, run }) {
      const panel = useReportPanels(tag, reload)
      const [draft, setDraft] = useState(null)
      const [generated, setGenerated] = useState(null)
      const provenance = generated && generated.name === data?.summary?.name && generated.content === data.summary.content
        ? [generated.model, options.data?.templates.find((item) => item.id === generated.template)?.name].filter(Boolean).join(' · ') : ''
      const tasks = data?.days.reduce((sum, day) => sum + day.tasks, 0) ?? 0
      const completed = data?.days.reduce((sum, day) => sum + day.completed, 0) ?? 0
      const days = data?.days.filter((day) => day.hasEntry).length ?? 0
      return h('div', { className: 'wr-stack' },
        h(Metrics, { items: [
          ['记录天数', data ? `${days} / 7 天` : '—', 'daily'],
          ['已勾选任务', data ? `${completed} / ${tasks}` : '—', 'check'],
          ['周报状态', data ? data.summary ? '已生成' : '待生成' : '—', 'weekly'],
        ] }),
        error ? h(Notice, { error: true }, error) : null,
        h(ReportSettings, { options, settings, root, writing: data?.writing, draft, setDraft, reload }, h(TemplateSettings, {
          root, templates: options.data?.templates ?? [], selected: selection, chooseTemplate, reload: options.reload,
          start: data?.start, end: data?.end,
        })),
        h(JobNotice, { job, tag }),
        h(ReportCard, {
          ...panel('summary'), root, title: '周报', report: data?.summary, description: provenance,
          empty: !data ? '正在读取周报…' : days ? '根据本周日志生成一份周报。' : '本周已有日志后即可生成周报。',
          action: (show) => h(Button, {
            variant: 'primary', disabled: !!job?.busy || !days,
            onClick: () => run(tag, '正在整理当周日志并生成周报…', () =>
              post('/summarize', { root, start: data.start, template: selection, ...settings.route }), (result) => {
              setGenerated(result)
              show()
            }),
          }, h(Glyph, { name: 'spark' }), data?.summary ? '重新生成周报' : '生成周报'),
        }),
        h(ReportCard, {
          ...panel('review'), root, title: '周报评价', report: data?.review,
          empty: data?.summary ? '对照本周日志评价周报。' : '生成周报后即可评价。',
          action: (show) => h(Button, {
            disabled: !!job?.busy || !data?.summary || !!draft,
            onClick: () => run(tag, '正在对照日志评价周报…', () =>
              post('/week/review', { root, start: data.start, writingVersion: data.writing?.version, ...settings.route }), show),
          }, data?.review ? '重新评价' : 'AI 评价周报'),
        }))
    }

    function Goals({ root, month, data, reload, job, tag, run, settings, reviewPanel }) {
      const key = `${NS}:goals:${JSON.stringify([root, month])}`
      const [draft, setDraft] = useState(() => {
        const cached = storedDraft(key)
        return Array.isArray(cached?.goals) ? cached : null
      })
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState('')
      const goals = draft?.goals ?? data.goals
      const conflict = draft && draft.version !== data.goalsVersion

      function edit(goals, version = draft?.version ?? data.goalsVersion) {
        const next = { goals, version }
        setDraft(next)
        remember(key, JSON.stringify(next))
      }

      async function save(useLatest = false) {
        setSaving(true)
        setError('')
        try {
          const expected = useLatest ? data.goalsVersion : draft?.version ?? data.goalsVersion
          const saved = await post('/month/goals', { root, month, goals, expected })
          remember(key, '')
          // Keep the saved values visible while the month snapshot refreshes.
          setDraft({ goals: saved.goals, version: saved.version, saved: true })
          reload()
        } catch (error) {
          setError(error.message)
          if (error.status === 409) reload()
        } finally {
          setSaving(false)
        }
      }

      useEffect(() => {
        if (draft?.saved && draft.version === data.goalsVersion) setDraft(null)
      }, [draft, data.goalsVersion])

      const invalid = goals.some((item) => !item.title.trim())
      const needsSave = !!draft && !draft.saved
      return h('div', { className: 'wr-stack' },
        h('section', { className: 'wr-card', 'aria-label': '月目标' },
          h('div', { className: 'wr-card-head' },
            h('div', { className: 'wr-card-title' },
              h('h3', null, '本月目标'),
              h('span', { className: 'wr-meta', role: 'status' }, saving ? '保存中…' : needsSave ? '有未保存的修改' : `${data.goals.length} 个已保存目标`)),
            h(Button, {
              disabled: saving || goals.length >= 30, onClick: () => edit([...goals, { title: '', criterion: '' }]),
            }, '添加目标')),
          h('div', { className: 'wr-card-body wr-stack' },
            goals.length ? goals.map((item, index) => h('div', { key: index, className: 'wr-goal' },
              h(Field, { label: '目标' }, h('input', {
                className: 'wr-field-input', value: item.title, maxLength: 120, disabled: saving,
                placeholder: '例如：完成三组对照实验',
                onChange: (event) => edit(goals.map((goal, row) => row === index ? { ...goal, title: event.target.value } : goal)),
              })),
              h(Field, { label: '验收标准' }, h('input', {
                className: 'wr-field-input', value: item.criterion, maxLength: 500, disabled: saving,
                placeholder: '例如：提交三组实验记录，含条件、结果和误差',
                onChange: (event) => edit(goals.map((goal, row) => row === index ? { ...goal, criterion: event.target.value } : goal)),
              })),
              h('div', { className: 'wr-goal-actions' }, h(Button, {
                variant: 'quiet', disabled: saving, onClick: () => edit(goals.filter((_goal, row) => row !== index)),
                'aria-label': item.title ? `移除目标 ${item.title}` : '移除空目标',
              }, '移除')))) : h('p', { className: 'wr-muted' }, '添加一个想在月底验收的目标。'),
            error ? h(Notice, { error: true }, error) : null,
            needsSave && conflict ? h(Notice, { error: true }, '磁盘上的目标有新版本，草稿仍保留在这里。') : null),
          needsSave ? h('div', { className: 'wr-card-foot' },
            h('span', { className: 'wr-muted' }, '保存后即可纳入月末复盘。'),
            h('div', { className: 'wr-row' }, conflict ? h(Button, { onClick: () => {
              setDraft(null)
              setError('')
              remember(key, '')
            }, disabled: saving }, '载入已保存目标') : null,
            h(Button, { variant: 'primary', disabled: saving || invalid, onClick: () => save(!!conflict) },
              conflict ? '用草稿覆盖目标' : '保存目标'))) : null),
        h(ReportCard, {
          ...reviewPanel, root, title: '目标达成情况', report: data.review,
          empty: goals.length ? '按验收标准检查日志、周报和月报，结果会标明达成状态、依据和差距。' : '保存目标后可以开始复盘。',
          action: (show) => h(Button, {
            variant: 'primary', disabled: !!job?.busy || saving || needsSave || !goals.length,
            onClick: () => run(tag, '正在逐条核对目标与报告依据…', () =>
              post('/month/review', { root, month, ...settings.route }), show),
          }, data.review ? '重新复盘目标' : '复盘本月目标'),
        }))
    }

    function MonthlyView({ root, month, today, choose, openWeek, options, settings, resource, job, tag, run, mode, setMode }) {
      const { data, reload, error } = resource
      const panel = useReportPanels(tag + mode, reload)
      const [draft, setDraft] = useState(null)
      const count = data?.weeks.filter((week) => week.hasReport).length
      const [year, monthNumber] = month.split('-')
      return h('div', { className: 'wr-stack' },
        h('div', { className: 'wr-period' },
          h('h2', null, `${year} 年 ${Number(monthNumber)} 月`),
          h('div', { className: 'wr-row' },
            h(Button, { variant: 'icon', 'aria-label': '上个月', title: '上个月', onClick: () => choose(shiftMonth(month, -1)) }, '‹'),
            h('input', {
              className: 'wr-field-input', 'aria-label': '选择月份', type: 'month', value: month,
              onChange: (event) => { if (/^\d{4}-\d{2}$/.test(event.target.value)) choose(event.target.value) },
            }),
            h(Button, { variant: 'icon', 'aria-label': '下个月', title: '下个月', onClick: () => choose(shiftMonth(month, 1)) }, '›'),
            h(Button, { variant: 'quiet', disabled: month === today.slice(0, 7), onClick: () => choose(today.slice(0, 7)) }, '回到本月'))),
        h(Metrics, { items: [
          ['记录天数', data ? `${data.journalDays} 天` : '—', 'daily'],
          ['已生成周报', data ? `${count} / ${data.weeks.length} 份` : '—', 'weekly'],
          ['已保存目标', data ? `${data.goals.length} 个` : '—', 'monthly'],
        ] }),
        h('div', { className: 'wr-row' },
          h(Segments, {
            value: mode, items: [['summary', '月报'], ['goals', '月度目标']], onChange: setMode, label: '月报与目标视图',
          })),
        h(ReportSettings, { options, settings, root, writing: mode === 'summary' ? data?.writing : null, draft, setDraft, reload }),
        error ? h(Notice, { error: true }, error) : null,
        h(JobNotice, { job, tag }),
        !data ? h('p', { className: 'wr-note' }, error ? '无法读取当月数据。' : '正在读取当月数据…')
          : mode === 'goals' ? h(Goals, { key: JSON.stringify([root, month]), root, month, data, reload, job, tag, run, settings, reviewPanel: panel('review') })
            : h('div', { className: 'wr-stack' },
              h('div', { className: 'wr-wknames', role: 'group', 'aria-label': '当月各周的周报状态' },
                data.weeks.map((week) => h(Button, {
                  key: week.key, className: 'wr-wk-link', 'data-ready': !!week.hasReport, title: `${week.start} 至 ${week.end}`,
                  onClick: () => openWeek(week.start),
                }, h('strong', null, `${shortDate(week.start)}起`), h('span', { className: 'wr-muted' },
                  week.hasReview ? '已评价' : week.hasReport ? '有周报' : '待生成')))),
              h(ReportCard, {
                ...panel('summary'), root, title: '月报', report: data.summary,
                empty: count ? '汇总各周周报和评价，并用当月日志补充。'
                  : data.journalDays ? '已有当月日志，可以先用日志生成月报。' : '有当月日志或周报后即可生成月报。',
                action: (show) => h(Button, {
                  variant: 'primary', disabled: !!job?.busy || !!draft || (!count && !data.journalDays),
                  onClick: () => run(tag, '正在合并周报与当月日志…', () =>
                    post('/month/summarize', { root, month, writingVersion: data.writing?.version, ...settings.route }), show),
                }, h(Glyph, { name: 'spark' }), data.summary ? '重新生成月报' : '生成月报'),
              })))
    }

    function OrganizedView({ root, date, journal, settings, job, tag, run, available, updated, openChat }) {
      const [mode, setMode] = useState('preview')
      const [draft, setDraft] = useState(null)
      const [comparison, setComparison] = useState(null)
      const [message, setMessage] = useState('')
      const disabled = !available || !!job?.busy || !journal.ready || journal.status === 'conflict'

      function reorganize() {
        setMessage('')
        run(tag, 'AI 正在归并整理记录…', () => post('/journal/organized/review', {
          root, date, ...settings.route,
        }), setDraft)
      }

      function adopt() {
        run(tag, '正在保存整理记录…', () => post('/save/ai', {
          root, date, content: draft.content, expected: draft.expected,
        }), () => {
          updated(`${date} AI 整理.md`)
          setDraft(null)
          setMessage('已采用整理结果，可以并入实际记录。')
        })
      }

      function merge() {
        setMessage('')
        run(tag, '正在核对整理记录…', () => post('/journal/organized/merge', {
          root, date, expected: comparison?.expected ?? journal.version(),
          actualVersion: comparison?.actualVersion, addition: comparison?.addition,
        }), (result) => {
          if (result.review) {
            setComparison(result)
            return
          }
          setComparison(null)
          updated(result.name)
          setMessage(result.unchanged ? '这些内容已在实际记录中。' : '已并入 ' + shortDate(date) + ' 的实际记录。')
        })
      }

      return h('section', { className: 'wr-card wr-organized', 'aria-label': '整理记录' },
        h('div', { className: 'wr-card-head' },
          h(JournalTitle, { name: '整理记录', organized: true, detail: '确认并入后用于周报和月报' }),
          h(SaveStatus, { status: journal.status })),
        h('div', { className: 'wr-editor-menu' },
          h(Segments, { label: '整理记录模式', value: mode, items: [['preview', '预览'], ['edit', '编辑']], onChange: setMode })),
        h('div', { className: 'wr-journal' },
          mode === 'edit' ? h('textarea', {
            className: 'wr-textarea', value: journal.text, disabled: !journal.ready, spellCheck: false,
            'aria-label': '当天整理记录', placeholder: '编辑已经加入的整理内容',
            onChange: (event) => journal.change(event.target.value), onBlur: () => journal.flush(),
          }) : journal.text.trim() ? h(ReportedMarkdown, { root, source: journal.text })
            : journal.ready ? h('div', { className: 'wr-empty-journal' },
              h('span', { className: 'wr-tile' }, h(Glyph, { name: 'spark', size: 24 })),
              h('p', null, '当天还没有整理记录。'),
              h(Button, { variant: 'quiet', onClick: () => openChat() }, '去 AI 对话整理', h(Glyph, { name: 'arrow' })))
              : h('p', { className: 'wr-note' }, '正在读取整理记录…'),
          h(JournalError, { journal })),
        h('div', { className: 'wr-card-body wr-stack' },
          h(JobNotice, { job, tag }),
          message ? h(Notice, null, message) : null,
          comparison ? h('section', { className: 'wr-comparison wr-stack', 'aria-label': '核对并入内容' },
            h('h3', null, '核对并入内容'),
            h('p', { className: 'wr-muted' }, '两份记录有差异。请核对数字，确认后只追加下方的内容。'),
            h('details', { open: true }, h('summary', null, '已有的实际记录'),
              h(ReportedMarkdown, { root, source: comparison.current })),
            h(Field, { label: '要追加的内容' }, h('textarea', {
              className: 'wr-textarea', value: comparison.addition, disabled: !!job?.busy,
              onChange: (event) => setComparison({ ...comparison, addition: event.target.value }),
            })),
            h('div', { className: 'wr-row' },
              h(Button, { variant: 'primary', disabled: disabled || !comparison.addition.trim(), onClick: merge }, '确认追加'),
              h(Button, { disabled: !!job?.busy, onClick: () => setComparison(null) }, '保留原记录'))) : null,
          draft ? h('section', { className: 'wr-card wr-card-body wr-stack', 'aria-label': '归并后的整理稿' },
            h('h3', null, '归并后的整理稿'),
            h(ReportedMarkdown, { root, source: draft.content }),
            h('div', { className: 'wr-row' },
              h(Button, { variant: 'primary', disabled, onClick: adopt }, '采用整理结果'),
              h(Button, { disabled: !!job?.busy, onClick: () => setDraft(null) }, '取消'))) : null),
        !draft && !comparison ? h('div', { className: 'wr-card-foot' },
          h(Button, { disabled: disabled || !journal.text.trim(), onClick: reorganize }, h(Glyph, { name: 'spark' }), '用 AI 再整理'),
          h(Button, { variant: 'primary', disabled: disabled || !journal.text.trim(), onClick: merge }, h(Glyph, { name: 'merge' }), '并入实际记录')) : null)
    }

    function ConversationDialog({ mode, root, id, date, name, route, hasTurns, close, updated }) {
      const [title, setTitle] = useState(name ?? '')
      const [pending, setPending] = useState('')
      const [error, setError] = useState('')
      const dialogRef = useRef(null)
      const deleting = mode === 'delete'
      const saving = pending === 'save'
      useEffect(() => {
        const dialog = dialogRef.current
        dialog.showModal()
        return () => dialog.close()
      }, [])

      async function suggest() {
        if (pending || !hasTurns) return
        setPending('suggest')
        setError('')
        try {
          const result = await post('/chat/title/suggest', { root, id, ...route })
          setTitle(result.title)
        } catch (failure) {
          setError(failure.message)
        } finally {
          setPending('')
        }
      }

      async function save(event) {
        event.preventDefault()
        if (pending || (!deleting && !title.trim())) return
        setPending('save')
        setError('')
        try {
          if (deleting) await post('/chat/delete', { root, id })
          else await post('/chat/title', { root, id, date, title })
          close()
          updated(mode)
        } catch (failure) {
          setError(failure.message)
        } finally {
          setPending('')
        }
      }

      return h('dialog', {
        ref: dialogRef, className: 'wr-source-dialog wr-chat-dialog',
        'aria-labelledby': 'wr-chat-dialog-title', onClose: close,
        onCancel: (event) => { if (saving) event.preventDefault() },
      },
      h('form', { onSubmit: save },
        h('div', { className: 'wr-card-head' },
          h('h3', { id: 'wr-chat-dialog-title' }, deleting ? '删除这段对话？' : '重命名对话')),
        h('div', { className: 'wr-card-body wr-stack' },
          deleting ? h('p', null, `「${name || '当前对话'}」将移到此工作区的本地回收站。`)
            : h(React.Fragment, null,
              h(Field, { label: '对话名称' }, h('input', {
                type: 'text', className: 'wr-field-input', autoFocus: true, value: title, maxLength: 60,
                disabled: !!pending, placeholder: '给这段对话取个名字',
                onChange: (event) => setTitle(event.target.value),
              })),
              h('div', null, h(Button, {
                disabled: !!pending || !hasTurns, onClick: suggest,
                title: hasTurns ? undefined : '发一条消息后即可根据内容拟标题',
              }, pending === 'suggest' ? '正在拟标题…' : '根据内容拟标题'))),
          error ? h(Notice, { error: true }, error) : null),
        h('div', { className: 'wr-card-foot' },
          h(Button, { variant: 'quiet', disabled: saving, onClick: close }, '取消'),
          h(Button, {
            type: 'submit', variant: deleting ? 'danger' : 'primary',
            disabled: !!pending || (!deleting && !title.trim()),
          }, saving ? deleting ? '删除中…' : '保存中…' : deleting ? '删除对话' : '保存名称'))))
    }

    function ConversationMenu({ root, id, date, name, route, hasTurns, canDelete, updated }) {
      const [mode, setMode] = useState('')
      const menu = useRef(null)

      function choose(action) {
        menu.current.open = false
        setMode(action)
      }

      return h(React.Fragment, null,
        h('details', {
          ref: menu, className: 'wr-chat-menu',
          onBlur(event) {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
          },
          onKeyDown(event) {
            if (event.key === 'Escape') event.currentTarget.open = false
          },
        },
        h('summary', { className: 'wr-btn' }, '管理对话'),
        h('div', { className: 'wr-chat-menu-panel' },
          h(Button, { variant: 'quiet', onClick: () => choose('rename') }, '重命名'),
          h(Button, {
            variant: 'quiet', className: 'wr-danger-text', disabled: !canDelete, onClick: () => choose('delete'),
          }, '删除对话'))),
        mode ? h(ConversationDialog, {
          mode, root, id, date, name, route, hasTurns, close: () => setMode(''), updated,
        }) : null)
    }

    const taskScopes = {
      all: '不限时间',
      week: '本周',
      'last-week': '上周',
      month: '本月',
      'last-month': '上月',
      year: '今年',
      'last-year': '去年',
      rolling: '近一年',
    }
    const emptyTaskFilters = { keyword: '', scope: 'all', page: 1 }

    function taskRangeText(range) {
      return range.start ? `${range.label}（${range.start} 至 ${range.end}）` : range.label
    }

    function archiveTaskNote(content) {
      return '<!-- wr-task-archive -->\n' + content + '\n<!-- /wr-task-archive -->'
    }

    function useJournalRecorder(root, date, journal) {
      const [recording, setRecording] = useState(false)
      const [feedback, setFeedback] = useState(null)
      const disabled = recording || !journal.ready || journal.status === 'conflict'

      async function record(load) {
        if (disabled) return
        setRecording(true)
        setFeedback(null)
        try {
          const text = (await load()).trim()
          if (!text) throw new Error('没有可保存的内容')
          if (('\n' + journal.text.trim() + '\n').includes('\n' + text + '\n')) {
            setFeedback({ text: '这段内容已在当天整理记录中。' })
            return
          }
          const content = [journal.text.trimEnd(), text].filter(Boolean).join('\n\n')
          const requestBody = JSON.stringify({ root, date, content, expected: '0'.repeat(64) })
          if (new TextEncoder().encode(requestBody).byteLength > 1024 * 1024) {
            throw new Error('当天日志已接近 1 MB，请减少要保存的内容。')
          }
          if (!journal.append(text)) throw new Error('请切回要保存的日期后重试')
          if (await journal.flush()) setFeedback({ text: `已加入 ${shortDate(date)} 的整理记录。` })
          else setFeedback({ error: true, text: '暂未写入，请在每日日志里检查保存状态。' })
        } catch (error) {
          setFeedback({ text: error.message, error: true })
        } finally {
          setRecording(false)
        }
      }

      return { record, disabled, feedback }
    }

    function highlightedSnippet(text, keyword) {
      if (!keyword) return text
      const literal = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return text.split(new RegExp(`(${literal})`, 'gi')).map((part, index) =>
        index % 2 ? h('mark', { key: index }, part) : part)
    }

    function TaskLookup({ root, date, today, visible, filters, setFilters, journal }) {
      const openSource = React.useContext(SourceNavigation)
      const { keyword, scope, page } = filters
      const q = keyword.trim()
      const [submitted, setSubmitted] = useState(q)
      const [savedSearch, setSavedSearch] = useState('')
      const resultHead = useRef(null)
      const { record, disabled: saveDisabled, feedback } = useJournalRecorder(root, date, journal)
      const searching = !!q || scope !== 'all'
      const path = visible && searching && q === submitted ? query('/tasks/search', { root, scope, q, page, anchor: today }) : ''
      const resource = useResource(path)
      const result = resource.data

      useEffect(() => {
        if (q === submitted) return undefined
        const timer = window.setTimeout(() => setSubmitted(q), 250)
        return () => window.clearTimeout(timer)
      }, [q, submitted])

      function filter(changes) {
        setFilters((current) => ({ ...current, page: 1, ...changes }))
      }

      function changePage(page) {
        resultHead.current?.scrollIntoView({ block: 'start' })
        filter({ page })
      }

      function savePage() {
        const title = `## 任务查找 · ${result.query || '工作记录'}\n\n范围：${taskRangeText(result.range)} · 第 ${result.page} / ${result.pages} 页`
        const items = result.records.map(({ name, snippet }) =>
          `- [${name}](${encodeURI(name)})\n\n${snippet.split('\n').map((line) => `> ${line}`).join('\n')}`)
        setSavedSearch(path)
        return record(() => archiveTaskNote([title, ...items].join('\n\n')))
      }

      return h('section', { className: 'wr-stack', 'aria-label': '查任务' },
        h('div', { className: 'wr-card wr-card-body wr-stack' },
          h('form', { className: 'wr-task-form', role: 'search', onSubmit: (event) => {
            event.preventDefault()
            if (q === submitted && path) resource.reload()
            else setSubmitted(q)
          } },
          h(Field, { label: '搜历史任务' }, h('input', {
            className: 'wr-field-input', type: 'search', value: keyword, maxLength: 160,
            placeholder: '项目名、任务名或关键词',
            onChange: (event) => filter({ keyword: event.target.value }),
          })),
          h(Field, { label: '时间范围' }, h('select', {
            className: 'wr-select', value: scope, onChange: (event) => filter({ scope: event.target.value }),
          }, Object.entries(taskScopes).map(([value, label]) => h('option', { key: value, value }, label))))),
          !searching ? h('div', { className: 'wr-row' },
            h('span', { className: 'wr-muted' }, '按周期回看'),
            ['week', 'month', 'year'].map((value) => h(Button, {
              key: value, onClick: () => filter({ scope: value }),
            }, taskScopes[value]))) : null),
        resource.error ? h(Notice, { error: true }, resource.error) : null,
        searching && !result && !resource.error ? h(Notice, null, '正在查找工作记录…') : null,
        result ? h('section', { className: 'wr-card', 'aria-label': '查找结果' },
          h('div', { className: 'wr-card-head', ref: resultHead },
            h('div', { className: 'wr-card-title' },
              h('h3', null, result.query ? `“${result.query}”` : `${result.range.label}的工作记录`),
              h('span', { className: 'wr-meta', role: 'status' }, `${taskRangeText(result.range)} · ${result.total} 份记录`))),
          result.records.length ? h(React.Fragment, null,
            h('ul', { className: 'wr-task-results', 'aria-label': '任务查找结果' },
              result.records.map((item) => h('li', { className: 'wr-task-result', key: item.name },
                h('p', { className: 'wr-task-snippet' }, highlightedSnippet(item.snippet, result.query)),
                h('div', { className: 'wr-row wr-meta' },
                  h('span', null, item.kind === 'goals' ? '月度目标' : historyKinds[item.kind]),
                  citation(root, item.name, item.name, openSource),
                  result.range.start && (item.start < result.range.start || item.end > result.range.end)
                    ? h('span', null, `覆盖 ${item.start} 至 ${item.end}`) : null)))),
            h('div', { className: 'wr-card-foot' },
              h(Button, {
                variant: 'quiet', disabled: saveDisabled || !!resource.error, onClick: savePage,
                title: `保存本页摘录到 ${date} 的整理记录`,
              }, `保存摘录到 ${shortDate(date)}`),
              result.pages > 1 ? h('div', { className: 'wr-row' },
                h(Button, { disabled: result.page === 1, onClick: () => changePage(result.page - 1) }, '上一页'),
                h('span', { className: 'wr-meta' }, `第 ${result.page} / ${result.pages} 页`),
                h(Button, { disabled: result.page === result.pages, onClick: () => changePage(result.page + 1) }, '下一页')) : null,
              path === savedSearch && feedback ? h(Notice, { error: feedback.error }, feedback.text) : null))
            : h('div', { className: 'wr-card-body wr-row' },
              h('p', { className: 'wr-muted' }, result.query ? '这个范围没有找到匹配记录。' : '这个范围还没有工作记录。'),
              result.scope !== 'all' && result.query ? h(Button, { onClick: () => filter({ scope: 'all' }) }, '搜索不限时间') : null))
          : null)
    }

    // Keep earlier Markdown replies stable while the current reply streams.
    const ChatMarkdown = React.memo ? React.memo(ReportedMarkdown) : ReportedMarkdown

    function ChatView({
      root, date, threadId, journal, organized, threads, resource, options, settings, job, tag, run,
      webSearchAvailable, chatSummaryAvailable, journalUpdated,
      initialImages = [], newConversation, chooseConversation, chooseDate, afterDelete, review = false, today = date,
    }) {
      const draftScope = review ? [root, threadId] : threadId === 'legacy' ? [root, date] : [root, threadId, date]
      const key = `${NS}:chat-draft:${JSON.stringify(draftScope)}`
      const [prompt, setPrompt] = useState(() => pref(key) || (initialImages.length ? IMAGE_DRAFT : ''))
      const [memory, setMemory] = useState(() => pref(`${NS}:chat-memory`) !== '0')
      const [imageRefs, setImageRefs] = useState(initialImages)
      const [referenceScope, setReferenceScope] = useState(null)
      const [includeToday, setIncludeToday] = useState(() => pref(NS + ':chat-today') !== '0')
      const [webSearch, setWebSearch] = useState(false)
      const [logOpen, setLogOpen] = useState(false)
      const [organizedOpen, setOrganizedOpen] = useState(false)
      const [summaryMessage, setSummaryMessage] = useState('')
      const summaryKey = `${NS}:summary-draft:${JSON.stringify([root, threadId, date])}`
      const [summaryDraft, setSummaryDraft] = useState(() => pref(summaryKey))
      const [coverage, setCoverage] = useState(() => pref(summaryKey + ':coverage'))
      const [summaryEdit, setSummaryEdit] = useState(() => {
        const edit = storedDraft(summaryKey + ':edit')
        return summaryDraft && edit?.base === summaryDraft && typeof edit.text === 'string' ? edit.text : null
      })
      const editingSummary = summaryEdit !== null
      const [older, setOlder] = useState([])
      const [loadingOlder, setLoadingOlder] = useState(false)
      const [loadError, setLoadError] = useState('')
      const latest = resource.data?.turns ?? []
      const loadedIds = new Set(older.map((item) => item.id))
      const turns = older.length ? [...older, ...latest.filter((turn) => !loadedIds.has(turn.id))] : latest
      const [pendingTurn, setPendingTurn] = useState(null)
      const saved = pendingTurn && turns.some((turn) => turn.id === pendingTurn.id)
      const visibleTurns = pendingTurn && !saved ? [...turns, pendingTurn] : turns
      useEffect(() => {
        if (saved) setPendingTurn(null)
      }, [saved])
      const reviewScope = review ? referenceScope ?? turns.at(-1)?.reviewScope ?? '' : ''
      const conversations = threads.data?.conversations ?? []
      const currentThread = conversations.find(({ id }) => id === threadId)
      const images = review ? [] : attachmentsIn(journal.text).filter((item) => item.image)
      const selected = images.filter((item) => imageRefs.includes(item.ref))
      const sendDisabled = !!job?.busy || loadingOlder || !threadId || (review ? !resource.data : !journal.ready)
      const canSummarize = chatSummaryAvailable && turns.length > 0 && !job?.busy && !editingSummary
      const scroll = useRef(null)
      const request = useRef(null)
      const composer = useRef(null)
      const draftCard = useRef(null)
      const revealDraft = useRef(false)

      React.useLayoutEffect(() => {
        // Reveal only a newly requested result. Restoring a draft must not move the chat.
        if (!revealDraft.current || job?.busy) return
        revealDraft.current = false
        const card = draftCard.current
        if (!card || !card.getClientRects().length) return
        const page = card.closest('.wr-page')
        const bounds = page.getBoundingClientRect()
        const result = card.getBoundingClientRect()
        const overflow = result.bottom - bounds.bottom + 16
        // Leave the composer above the draft, even when the draft exceeds one screen.
        const top = composer.current.getBoundingClientRect().top
        const start = Math.max(top, result.top - bounds.height / 3)
        if (overflow > 0) page.scrollTop += Math.max(0, Math.min(overflow, start - bounds.top - 12))
      }, [summaryDraft, editingSummary, job?.busy])

      const follow = useRef(true)
      React.useLayoutEffect(() => {
        const node = scroll.current
        if (node && follow.current) node.scrollTop = node.scrollHeight
      }, [visibleTurns.at(-1)?.id, visibleTurns.at(-1)?.reply])

      function change(text) {
        setPrompt(text)
        remember(key, text)
      }

      function toggleImage(ref, active) {
        setImageRefs((old) => active ? [...old.filter((item) => item !== ref), ref] : old.filter((item) => item !== ref))
      }

      async function loadOlder() {
        if (loadingOlder || !turns.length) return
        setLoadingOlder(true)
        setLoadError('')
        try {
          const packet = await api(query('/chat/thread', { root, id: threadId, before: turns[0].id }))
          const container = scroll.current
          const height = container?.scrollHeight
          setOlder([...packet.turns, ...turns])
          window.requestAnimationFrame(() => {
            if (container && height) container.scrollTop += container.scrollHeight - height
          })
        } catch (error) {
          setLoadError(error.message)
        } finally {
          setLoadingOlder(false)
        }
      }

      function send(text = prompt) {
        if (!text.trim() || sendDisabled) return
        const imagePaths = selected.map((item) => item.ref)
        const chatDate = review ? today : date
        const online = webSearchAvailable && webSearch
        const inputs = JSON.stringify([text, includeToday, memory, imagePaths, settings.route, reviewScope, chatDate, online])
        if (request.current?.inputs !== inputs) request.current = { inputs, id: crypto.randomUUID() }
        const id = request.current.id
        const submitted = prompt
        run(tag, 'AI 正在回复…',
          async () => {
            try {
              follow.current = true
              setPendingTurn({ id, prompt: text, date: chatDate, reply: '', imageCount: imagePaths.length })
              if (submitted === text) setPrompt('')
              return await streamChat(review ? '/review/send' : '/chat/send', {
                root, date: chatDate, id, conversation: threadId, prompt: text,
                includeToday: !review && includeToday, memory: !review && memory, images: imagePaths, webSearch: online, ...settings.route,
                ...(review ? { reviewScope } : {}),
              }, (delta) => setPendingTurn((turn) => turn?.id === id ? { ...turn, reply: turn.reply + delta } : turn))
            } catch (error) {
              setPendingTurn(null)
              setPrompt((current) => current || submitted)
              if (review && error.status === 404) throw new Error('请重新启用周报插件，再继续复盘。')
              throw error
            }
          },
          ({ turn }) => {
            setPendingTurn(turn)
            request.current = null
            if (text === submitted && (pref(key) === submitted || !pref(key))) {
              remember(key, '')
            }
            if (older.length) setOlder(turns)
            resource.reload()
            threads.reload()
          },
          { flushJournal: !review })
      }

      function summarize() {
        if (!canSummarize) return
        setSummaryMessage('')
        run(tag, '正在整理这次对话…', () => post('/chat/journal-summary', {
          root, date, id: threadId, ...settings.route,
        }), (result) => {
          const info = result.turnCount ? '已整理当天 ' + result.turnCount + ' 轮对话' +
            (result.batchCount > 1 ? ' · 分 ' + result.batchCount + ' 段汇总' : '') : ''
          setCoverage(info)
          remember(summaryKey + ':coverage', info)
          revealDraft.current = true
          editSummary(null)
          setSummaryDraft(result.content)
          remember(summaryKey, result.content)
        }, { flushJournal: false })
      }

      function editSummary(text) {
        setSummaryEdit(text)
        remember(summaryKey + ':edit', text === null ? '' : JSON.stringify({ base: summaryDraft, text }))
      }

      function saveSummaryEdit() {
        if (!summaryEdit?.trim()) return
        setSummaryDraft(summaryEdit)
        remember(summaryKey, summaryEdit)
        editSummary(null)
      }

      function discardSummary() {
        editSummary(null)
        setSummaryDraft('')
        remember(summaryKey, '')
        remember(summaryKey + ':coverage', '')
        setCoverage('')
      }

      function addSummary() {
        if (!summaryDraft || editingSummary || job?.busy || !organized.ready) return
        run(tag, '正在加入整理记录…', () => post('/journal/organized/add', {
          root, date, content: summaryDraft,
        }), (result) => {
          journalUpdated(result.name)
          discardSummary()
          setSummaryMessage(result.unchanged ? '这份整理稿已经加入过了。' : `已加入 ${shortDate(date)} 的整理记录。`)
        })
      }

      const picker = h(Field, { label: review ? '选择复盘对话' : '选择对话' },
        h('select', { className: 'wr-select', value: threadId, onChange: (event) => chooseConversation(event.target.value) },
          currentThread ? null : h('option', { value: threadId }, review ? '当前新复盘' : '当前新对话'),
          conversations.map((item) => h('option', { key: item.id, value: item.id }, `${item.lastDate} · ${item.title}`))))

      return h('div', { className: 'wr-stack' },
        h('div', { className: 'wr-chat-tools' },
        h('details', { className: 'wr-card wr-settings', open: initialImages.length ? true : undefined },
          h('summary', null, review ? '复盘模型' : '模型与参考记录'),
          h(ModelField, { options, settings, vision: selected.length > 0 }),
          !review ? h('label', { className: 'wr-toggle' }, h('input', {
            type: 'checkbox', checked: includeToday, onChange: (event) => {
              setIncludeToday(event.target.checked)
              remember(NS + ':chat-today', event.target.checked ? '1' : '0')
            },
          }), '参考当天日志和整理记录') : null,
          !review ? h('label', { className: 'wr-toggle' }, h('input', {
              type: 'checkbox', checked: memory, onChange: (event) => {
                setMemory(event.target.checked)
                remember(`${NS}:chat-memory`, event.target.checked ? '1' : '0')
              },
            }), '参考工作区的近期日志和报告') : null),
        h('details', { className: 'wr-card wr-settings', open: logOpen,
          onToggle: (event) => setLogOpen(event.currentTarget.open) },
        h('summary', null, `当天实际记录 · ${date}`),
        journal.ready && journal.text.trim() ? h(ReportedMarkdown, { root, source: journal.text })
          : h('p', { className: 'wr-muted' }, journal.ready ? '当天还没有日志。' : '正在读取当天日志…')),
        !review ? h('details', { className: 'wr-card wr-settings', open: organizedOpen,
          onToggle: (event) => setOrganizedOpen(event.currentTarget.open) },
        h('summary', null, `当天整理记录 · ${date}`),
        organized.ready && organized.text.trim() ? h(ReportedMarkdown, { root, source: organized.text })
          : h('p', { className: 'wr-muted' }, organized.ready ? '当天还没有整理记录。' : '正在读取整理记录…')) : null),
        resource.error || threads.error ? h(Notice, { error: true }, resource.error || threads.error) : null,
        h(JournalError, { journal }),
        h(JobNotice, { job, tag }),
        h('section', { className: 'wr-stack', 'aria-label': review ? '当前复盘对话' : '当前 AI 对话' },
        h('div', { className: 'wr-card wr-chat-window' },
          h('div', { className: 'wr-card-head wr-chat-controls' },
            h('div', { className: 'wr-thread-picker' },
              h('h3', { className: 'wr-sr-only' }, currentThread?.title ?? (review ? '复盘对话' : '当前对话')), picker),
            review ? h(Field, { label: '参考记录（可选）' },
              h('select', { className: 'wr-select', value: reviewScope, onChange: (event) => setReferenceScope(event.target.value) },
                h('option', { value: '' }, '仅当前对话'),
                Object.entries(taskScopes).filter(([scope]) => scope !== 'all')
                  .map(([scope, label]) => h('option', { key: scope, value: scope }, `${label}记录`))))
            : h(Field, { label: '记入日期' }, h('input', {
              className: 'wr-field-input', type: 'date', value: date, onChange: (event) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) chooseDate(event.target.value)
              },
            })),
            h('div', { className: 'wr-row' },
              h(Button, { onClick: newConversation }, review ? '新复盘' : '新对话'),
              !review && turns.length ? h(Button, {
                disabled: !canSummarize, onClick: summarize,
                title: chatSummaryAvailable ? `整理 ${date} 的对话内容` : '重新加载周报插件后可整理对话',
              }, '整理这次对话') : null,
              threadId && (!review || turns.length) ? h(ConversationMenu, {
                root, id: threadId, date, name: currentThread?.title, route: settings.route, hasTurns: !!turns.length,
                canDelete: !(job?.busy && job.tag === tag),
                updated(mode) {
                  threads.reload()
                  if (mode === 'delete') {
                    remember(key, '')
                    discardSummary()
                    afterDelete(threadId)
                  }
                },
              }) : null)),
          h('div', {
            className: 'wr-card-body wr-chat-scroll', ref: scroll, role: 'log', 'aria-live': 'polite',
            onScroll: ({ currentTarget: box }) => {
              follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40
            },
          },
            resource.data?.total > turns.length ? h(Button, { variant: 'quiet', disabled: loadingOlder || !!job?.busy, onClick: loadOlder },
              loadingOlder ? '正在加载…' : `查看更早的消息 · 显示最近 ${turns.length} / ${resource.data.total} 轮`) : null,
            loadError ? h(Notice, { error: true }, loadError) : null,
            !resource.data && !pendingTurn ? h('p', { className: 'wr-muted' }, resource.error ? '暂时无法读取这段对话。' : '正在读取对话…')
              : !visibleTurns.length ? h('p', { className: 'wr-muted' }, review
                ? '想复盘什么？可以说说实际发生了什么、哪一步卡住了，或你最想弄清楚的问题。'
                : '可以聊聊今天想记的事，或者让 AI 读图、整理已写下的内容。')
                : visibleTurns.map((turn) => {
                  const reference = turn.task?.range ? taskRangeText(turn.task.range) : ''
                  const caption = [turn.date, reference, turn.imageCount ? `${turn.imageCount} 张图片` : ''].filter(Boolean).join(' · ')
                  const sources = (turn.webSources ?? []).filter((source) => /^https?:\/\//i.test(source.url))
                  return h('article', { key: turn.id, className: 'wr-turn' },
                    h('div', { className: 'wr-chat-user' },
                      h('span', { className: 'wr-meta wr-chat-label' }, caption), turn.prompt),
                    h('div', { className: 'wr-chat-reply' },
                      h('span', {
                        className: 'wr-meta wr-chat-label',
                        title: turn.model ? `${turn.provider} · ${turn.model}` : undefined,
                      }, turn.task && !turn.model ? '查找结果' : 'AI'),
                      turn.reply ? h(ChatMarkdown, { root, source: turn.reply }) : '正在回复…',
                      turn.webSources ? h('details', { className: 'wr-muted' },
                        h('summary', null, sources.length ? `联网来源 · ${sources.length}` : '联网搜索暂无可引用链接'),
                        sources.length ? h('ul', null, sources.map(({ url, title }) => h('li', { key: url },
                          h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, title || url)))) : null) : null))
                })),
          h('form', { className: 'wr-chat-compose', ref: composer, onSubmit: (event) => { event.preventDefault(); send() } },
            h('textarea', {
              className: 'wr-textarea', 'aria-label': review ? '复盘内容' : '对话内容', value: prompt, maxLength: 12000,
              onChange: (event) => change(event.target.value), placeholder: review
                ? '例如，项目按时上线了，但返工了好几次。我想聊聊原因。'
                : '聊聊要记录的内容，或者问「我以前做过哪些任务？」',
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
                event.preventDefault()
                if (!event.repeat) send()
              },
            }),
            images.length ? h('div', { className: 'wr-chat-images', role: 'group', 'aria-label': '发送当天日志中的图片' },
              h('span', { className: 'wr-muted' }, `随消息发送的图片（${selected.length}/4）`),
              images.map((item) => h('label', { className: 'wr-toggle', key: item.ref },
                h('input', { type: 'checkbox', checked: imageRefs.includes(item.ref),
                  disabled: selected.length >= 4 && !imageRefs.includes(item.ref),
                  onChange: (event) => toggleImage(item.ref, event.target.checked) }),
                item.name))) : null,
            h('div', { className: 'wr-row' },
              h('label', { className: 'wr-toggle', title: webSearchAvailable ? '发送时用这条消息检索公开网页' : '当前 DSH 未提供网页搜索服务' },
                h('input', { type: 'checkbox', checked: webSearch, disabled: !webSearchAvailable || !!job?.busy,
                  onChange: (event) => setWebSearch(event.target.checked) }), '联网搜索'),
              h('span', { className: 'wr-meta wr-fill' }, '回车发送 · Shift + 回车换行'),
              h(Button, {
                type: 'submit', variant: 'primary', disabled: sendDisabled || !prompt.trim(),
              }, '发送')))),
        !review && summaryDraft ? h('section', {
          className: 'wr-card wr-chat-draft', 'aria-label': '本次对话整理稿', ref: draftCard,
        },
        h('div', { className: 'wr-card-head' },
          h(JournalTitle, { name: '本次对话整理稿', organized: true, detail: [date, coverage].filter(Boolean).join(' · ') }),
          h('span', { className: 'wr-draft-status' }, editingSummary ? '编辑中' : '待确认'),
          !editingSummary && h(Button, {
            disabled: !!job?.busy,
            onClick: () => {
              revealDraft.current = true
              editSummary(summaryDraft)
              requestAnimationFrame(() => draftCard.current?.querySelector('textarea')?.focus())
            },
          }, h(Glyph, { name: 'pen' }), '编辑')),
        h('div', { className: 'wr-card-body' }, editingSummary
          ? h('textarea', {
            className: 'wr-textarea', 'aria-label': '编辑本次对话整理稿', value: summaryEdit, spellCheck: false,
            onChange: (event) => editSummary(event.target.value),
          })
          : h(ReportedMarkdown, { root, source: summaryDraft })),
        editingSummary ? h('div', { className: 'wr-card-foot' },
          h('span', { className: 'wr-meta' }, summaryEdit.trim() ? '支持 Markdown，保存后可预览。' : '整理稿不能为空。'),
          h(Button, { variant: 'quiet', onClick: () => editSummary(null) }, '取消修改'),
          h(Button, { variant: 'primary', disabled: !summaryEdit.trim(), onClick: saveSummaryEdit }, '保存修改'))
        : h('div', { className: 'wr-card-foot' },
          h(Button, { variant: 'quiet', disabled: !!job?.busy, onClick: discardSummary }, '关闭整理稿'),
          h(Button, { variant: 'primary', disabled: !!job?.busy || !organized.ready || organized.status === 'conflict',
            onClick: addSummary }, '加入整理记录'))) : null,
        summaryMessage ? h(Notice, null, summaryMessage) : null))
    }

    const historyKinds = {
      journal: '每日日志',
      'daily-ai': 'AI 整理记录',
      week: '周报',
      'week-review': '周报评价',
      month: '月报',
      'goal-review': '目标复盘',
    }

    function EvidencePreview({ root, source, close, openHistory }) {
      const modal = useRef(null)
      const resource = useResource(query('/evidence', { root, ref: source.ref }))
      const item = resource.data
      const attachment = attachmentPath.test(source.ref)
      const hasHistory = !attachment && !source.ref.endsWith(' 目标.json')
      useEffect(() => {
        const dialog = modal.current
        dialog.showModal()
        return () => dialog.close()
      }, [])

      let body
      if (resource.error) {
        body = h(Notice, { error: true }, resource.error)
      } else if (!item) {
        body = h('p', { className: 'wr-muted' }, '正在读取来源…')
      } else if (item.kind === 'image') {
        body = h('img', { src: attachmentUrl(root, item.ref), alt: item.name })
      } else if (item.kind === 'data') {
        body = h('pre', { className: 'wr-source-data' }, item.content)
      } else if (item.current) {
        body = h(ReportedMarkdown, { source: item.content, root })
      } else {
        body = h('p', { className: 'wr-muted' }, hasHistory
          ? '当前文件没有正文。可在历史记录中查看已有备份。' : '这个月没有已保存的目标。')
      }

      return h('dialog', {
        ref: modal, className: 'wr-source-dialog', 'aria-labelledby': 'wr-source-title', onClose: close,
      },
      h('div', { className: 'wr-card-head' },
        h('div', { className: 'wr-card-title' },
          h('h3', { id: 'wr-source-title' }, item?.name || source.label || source.ref),
          h('span', { className: 'wr-meta' }, attachment ? item?.start || '原始附件' : '来源 · 当前文件')),
        h('div', { className: 'wr-row' },
          attachment && item ? h('a', {
            className: 'wr-btn', href: attachmentUrl(root, item.ref, item.name), download: item.name,
          }, '下载原件') : null,
          hasHistory ? h(Button, { onClick: () => openHistory(source.ref) }, '查看历史版本') : null,
          h(Button, { variant: 'quiet', onClick: close }, '关闭'))),
      h('div', { className: 'wr-card-body' }, body))
    }

    function versionLabel(stamp) {
      return new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23',
      }).format(new Date(stamp))
    }

    function HistoryDetail({ root, selection, onRestore, onDelete }) {
      const { name } = selection
      const [revision, setRevision] = useState(selection.revision || '')
      const [saving, setSaving] = useState('')
      const [confirmation, setConfirmation] = useState('')
      const [status, setStatus] = useState(null)
      const pending = useRef(false)
      const record = useResource(query('/history/document', { root, name }))
      const versions = record.data?.versions ?? []
      const version = versions.find((item) => item.id === revision)
      const snapshot = useResource(version ? query('/history/version', { root, name, id: version.id }) : '')
      const current = record.data?.current
      const canDelete = record.data?.canDeleteBackups === true
      const canDeleteDocument = !!record.data?.deletionVersion && (current || versions.length > 0)
      const content = version ? snapshot.data?.content : record.data?.content
      const hasPreview = !!(version ? snapshot.data : current)

      async function updateVersion(operation) {
        const deleting = operation !== 'restore'
        const wholeDocument = operation === 'delete-document'
        if (!record.data || pending.current ||
            (wholeDocument ? !canDeleteDocument : !version || (deleting ? !canDelete : !snapshot.data))) return
        pending.current = true
        setStatus(null)
        setSaving(operation)
        try {
          const result = await post('/history/' + operation, {
            root, name, ...(wholeDocument ? { expected: record.data.deletionVersion }
              : { id: version.id, ...(deleting ? {} : { expected: record.data.version }) }),
          })
          setRevision('')
          setConfirmation('')
          if (wholeDocument) {
            onDelete(false, result.cleanupPending ? '记录已移出历史，部分临时文件仍待清理。'
              : `已删除「${name}」及 ${result.backupCount} 份备份。`)
            return
          }
          setStatus({ text: deleting ? '已删除所选备份。' : '已恢复所选版本。', error: false })
          record.reload()
          if (deleting) onDelete(current || versions.length > 1)
          else onRestore(name)
        } catch (error) {
          setStatus({
            text: deleting && error.status === 405 ? '周报后台需要重新加载，才能删除备份。' : error.message,
            error: true,
          })
          if (error.status === 409 || error.status === 404) {
            setConfirmation('')
            record.reload()
          }
          if (error.status === 404) {
            setRevision('')
            onDelete(!wholeDocument && (current || versions.length > 1))
          }
        } finally {
          pending.current = false
          setSaving('')
        }
      }

      let description = '正在读取版本…'
      if (version) description = `备份于 ${versionLabel(version.stamp)}`
      else if (record.data) description = current ? '当前版本' : '仅有备份'
      return h('section', { className: 'wr-card', 'aria-label': '记录与版本预览' },
        h('div', { className: 'wr-card-head' },
          h('div', { className: 'wr-card-title' },
            h('h3', null, name),
            h('span', { className: 'wr-meta' }, description))),
        h('div', { className: 'wr-card-body wr-stack' },
          h('div', { className: 'wr-row wr-history-actions' },
            h('div', { className: 'wr-history-version' },
              h(Field, { label: '查看版本' },
                h('select', {
                  className: 'wr-select', value: version?.id ?? '', disabled: !record.data || !!saving || !!confirmation,
                  onChange: (event) => { setRevision(event.target.value); setStatus(null) },
                },
                h('option', { value: '' }, current ? '当前版本' : '当前无正文'),
                versions.map((item) => h('option', { key: item.id, value: item.id }, versionLabel(item.stamp)))))),
            version ? h(Button, {
              variant: 'primary', onClick: () => updateVersion('restore'),
              disabled: !!saving || !!confirmation || !snapshot.data || !!record.error,
              title: current ? '先备份当前版本，再恢复所选版本' : '用选中的备份恢复正文',
            }, saving === 'restore' ? '正在恢复…' : '恢复此版本') : null,
            version && !confirmation ? h(Button, {
              variant: 'quiet', className: 'wr-danger-text', disabled: !!saving || !!record.error || !canDelete,
              title: canDelete ? undefined : '重新加载周报插件后可删除备份',
              onClick: () => { setStatus(null); setConfirmation('delete') },
            }, '删除此备份') : null,
            canDeleteDocument && !confirmation ? h(Button, {
              variant: 'quiet', className: 'wr-danger-text', disabled: !!saving || !!record.error,
              onClick: () => { setStatus(null); setConfirmation('delete-document') },
            }, '删除记录及全部备份') : null),
          confirmation && (version || confirmation === 'delete-document') ? h('div', {
            className: 'wr-card wr-card-body wr-stack', role: 'group', 'aria-label': '确认删除备份',
          },
          h('p', null, confirmation === 'delete-document'
            ? `永久删除「${name}」及它的 ${versions.length} 份备份？`
            : `永久删除「${name}」在 ${versionLabel(version.stamp)} 的备份？`),
          h('div', { className: 'wr-row' },
            h(Button, { onClick: () => setConfirmation(''), disabled: !!saving }, '取消'),
            h(Button, { variant: 'danger', onClick: () => updateVersion(confirmation), disabled: !!saving },
              saving ? '正在删除…' : confirmation === 'delete-document' ? '确认删除记录及备份' : '确认删除备份'))) : null,
          status ? h(Notice, { error: status.error }, status.text) : null,
          version && !canDelete && !record.error ? h(Notice, null, '重新加载周报插件后可删除备份。') : null,
          record.error || snapshot.error ? h(Notice, { error: true }, record.error || snapshot.error) : null,
          hasPreview ? h(ReportedMarkdown, { source: content, root })
            : h('p', { className: 'wr-muted' },
              !record.data || version ? '正在读取正文…' : versions.length ? '从上方选择一个备份以查看正文。' : '当前没有可预览的正文。')))
    }

    function HistoryView({ root, initial, close, restored }) {
      const [search, setSearch] = useState('')
      const [phrase, setPhrase] = useState('')
      const [month, setMonth] = useState('')
      const [kind, setKind] = useState('')
      const [page, setPage] = useState(1)
      const [selection, setSelection] = useState(initial)
      const [deleteMessage, setDeleteMessage] = useState('')
      useEffect(() => {
        const timer = window.setTimeout(() => setPhrase(search.trim()), 240)
        return () => window.clearTimeout(timer)
      }, [search])
      const history = useResource(query('/history', { root, month, kind, q: phrase, page }))
      const items = history.data?.records ?? []
      const active = selection ?? items[0]
      const pages = history.data?.pages ?? 0

      function filter(update, value) {
        update(value)
        setSelection(null)
        setPage(1)
      }

      function pick(item) {
        setSelection({ name: item.name, revision: item.revision })
      }

      function changePage(offset) {
        setSelection(null)
        setPage((history.data?.page ?? 1) + offset)
      }

      return h('section', { className: 'wr-stack', 'aria-label': '历史记录' },
        h('div', { className: 'wr-period' }, h('h2', null, '历史记录'), h(Button, { onClick: close }, '返回工作日志')),
        h('div', { className: 'wr-card wr-card-body wr-history-filters' },
          h(Field, { label: '搜索记录或备份' }, h('input', {
            className: 'wr-field-input', type: 'search', maxLength: 160, placeholder: '搜索文件名、正文或过去的版本',
            value: search, onChange: (event) => filter(setSearch, event.target.value),
          })),
          h('div', { className: 'wr-stack', style: { gap: 4 } },
            h(Field, { label: '月份' }, h('input', {
              className: 'wr-field-input', type: 'month', value: month,
              onChange: (event) => filter(setMonth, event.target.value),
            })),
            month ? h(Button, { variant: 'quiet', onClick: () => filter(setMonth, '') }, '清除月份') : null),
          h(Field, { label: '记录类型' }, h('select', {
            className: 'wr-select', value: kind, onChange: (event) => filter(setKind, event.target.value),
          }, h('option', { value: '' }, '全部类型'),
          Object.entries(historyKinds).map(([key, label]) => h('option', { key, value: key }, label))))),
        deleteMessage ? h(Notice, null, deleteMessage) : null,
        history.error ? h(Notice, { error: true }, history.error) : null,
        h('div', { className: 'wr-history-layout' },
          h('section', { className: 'wr-card', 'aria-label': '检索结果' },
            h('div', { className: 'wr-card-head' },
              h('h3', null, '记录'),
              h('span', { className: 'wr-meta', role: 'status' }, history.data ? `${history.data.total} 条` : '读取中…')),
            items.length ? h('div', { className: 'wr-history-results' }, items.map((item) =>
              h(Button, {
                key: item.name, className: 'wr-history-result', 'aria-pressed': item.name === active?.name,
                onClick: () => pick(item),
              }, h('strong', null, item.name),
              h('span', { className: 'wr-meta wr-date' }, [
                historyKinds[item.kind],
                item.start === item.end ? item.start : `${item.start} 至 ${item.end}`,
                !item.current ? '仅备份' : item.backupCount ? `${item.backupCount} 份备份` : '',
              ].filter(Boolean).join(' · ')),
              item.excerpt ? h('span', { className: 'wr-muted' },
                `${item.revision ? '备份匹配 · ' : ''}${item.excerpt}`) : null)))
              : h('p', { className: 'wr-note' }, history.data ? '没有找到匹配的记录。' : '正在读取工作区记录…'),
            pages > 1 ? h('div', { className: 'wr-card-foot' },
              h(Button, { disabled: history.data.page <= 1, onClick: () => changePage(-1) }, '上一页'),
              h('span', { className: 'wr-muted' }, `${history.data.page} / ${pages}`),
              h(Button, { disabled: history.data.page >= pages, onClick: () => changePage(1) }, '下一页')) : null),
          active ? h(HistoryDetail, {
            key: JSON.stringify([active.name, active.revision]), root, selection: active,
            onRestore: (name) => {
              setSelection((selected) => selected ?? { name, revision: active.revision })
              history.reload()
              restored(name)
            },
            onDelete: (hasRecord, result) => {
              setSelection((selected) => hasRecord ? selected ?? { name: active.name, revision: active.revision } : null)
              if (result) {
                setDeleteMessage(result)
                restored(active.name, true)
              }
              history.reload()
            },
          }) : null))
    }

    function fileData(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('未能读取该文件'))
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.readAsDataURL(file)
      })
    }

    let pageMounted = false

    function WeeklyReportPage() {
      const today = dateText(new Date())
      const [root, setRoot] = useState('')
      const [date, setDate] = useState(today)
      const [month, setMonth] = useState(today.slice(0, 7))
      const [view, setView] = useState('daily')
      const [monthMode, setMonthMode] = useState('summary')
      const [chatMode, setChatMode] = useState('chat')
      const [taskFilters, setTaskFilters] = useState(emptyTaskFilters)
      const [reviewSelection, setReviewSelection] = useState(null)
      const [imageIntent, setImageIntent] = useState([])
      const [threadId, setThreadId] = useState('')
      const [modelChoice, setModelChoice] = useState(() => pref(MODEL_KEY))
      const [showFree, setShowFree] = useState(() => pref(FREE_KEY) === '1')
      const [templateChoice, setTemplateChoice] = useState(() => pref(TEMPLATE_KEY))
      const [job, setJob] = useState(null)
      const [upload, setUpload] = useState(null)
      const [moving, setMoving] = useState(false)
      const [evidence, setEvidence] = useState(null)
      const [history, setHistory] = useState(null)
      const jobRunning = useRef(false)
      const uploadRunning = useRef(false)
      const moveRunning = useRef(false)
      const activeThread = useRef(null)
      const boot = useResource('/bootstrap')
      const options = useResource(root ? query('/options', { root }) : '')
      const start = mondayOf(date)
      const week = useResource(root && ['daily', 'weekly'].includes(view) ? query('/week', { root, start }) : '')
      const monthly = useResource(root && view === 'monthly' ? query('/month', { root, month }) : '')
      const threads = useResource(root && view === 'chat' ? query('/chat/threads', { root }) : '')
      const conversation = useResource(root && view === 'chat' && threadId ? query('/chat/thread', { root, id: threadId }) : '')
      const allConversations = threads.data?.conversations ?? []
      const reviewConversations = allConversations.filter((item) => item.reviewThread)
      const reviewPreference = `${NS}:selected-review:${root}`
      const previousReview = pref(reviewPreference)
      const unfinishedReview = previousReview && pref(`${NS}:chat-draft:${JSON.stringify([root, previousReview])}`)
      const reviewId = reviewSelection?.root === root ? reviewSelection.id
        : reviewConversations.find((item) => item.id === previousReview)?.id
          || (unfinishedReview ? previousReview : reviewConversations[0]?.id ?? '')
      const reviewView = view === 'chat' && chatMode === 'review' && !history
      const review = useResource(root && reviewView && reviewId
        ? query('/chat/thread', { root, id: reviewId }) : '')
      activeThread.current = { root, date, threadId, reviewId }
      const journal = useJournal(root, date, week.reload)
      const organized = useJournal(root, date, null, true)

      useEffect(() => {
        pageMounted = true
        return () => { pageMounted = false }
      }, [])

      useEffect(() => {
        if (!boot.data || root) return
        const items = boot.data.workspaces
        const stored = pref(ROOT_KEY)
        setRoot(items.find((item) => item.path === stored)?.path ?? items[0]?.path ?? '')
      }, [boot.data, root])

      useEffect(() => {
        if (reviewView && threads.data && !reviewId) selectReview(crypto.randomUUID())
      }, [reviewView, threads.data, reviewId, root])

      const offered = options.data?.groups ?? []
      const selectedRoute = routeFromValue(modelChoice)
      const selectedInfo = offered.find((group) => group.id === selectedRoute.provider)?.models.find((model) => model.id === selectedRoute.model)
      const activeModel = !!selectedInfo && (showFree || !isFreeLane(selectedRoute.provider, selectedRoute.model))
      const settings = {
        choice: activeModel ? modelChoice : '', showFree, route: activeModel ? selectedRoute : {},
        select(value) { setModelChoice(value); remember(MODEL_KEY, value) },
        toggleFree(checked) {
          setShowFree(checked)
          remember(FREE_KEY, checked ? '1' : '0')
          if (!checked && activeModel && isFreeLane(selectedRoute.provider, selectedRoute.model)) {
            setModelChoice('')
            remember(MODEL_KEY, '')
          }
        },
      }
      const activeTemplate = options.data?.templates.some((item) => item.id === templateChoice) ? templateChoice : ''
      const chooseTemplate = (value) => {
        setTemplateChoice(value)
        remember(TEMPLATE_KEY, value)
      }

      async function move(apply) {
        if (moveRunning.current || uploadRunning.current) return
        moveRunning.current = true
        setMoving(true)
        try {
          const [journalSaved, organizedSaved] = await Promise.all([journal.flush(), organized.flush()])
          if ((!journalSaved && journal.status !== 'conflict') || (!organizedSaved && organized.status !== 'conflict')) return
          apply()
        } finally {
          moveRunning.current = false
          setMoving(false)
        }
      }

      function chooseView(target) {
        if (!history && target === view) return
        if (target === 'chat') {
          openChat()
          return
        }
        move(() => {
          setHistory(null)
          setImageIntent([])
          setView(target)
        })
      }

      function selectThread(id, workspace = root) {
        setThreadId(id)
        if (id) remember(`${NS}:selected-chat:${workspace}`, id)
      }

      function openChat(images = []) {
        move(() => {
          setHistory(null)
          if (images.length) {
            selectThread(crypto.randomUUID())
          } else if (!threadId) {
            const previous = pref(`${NS}:selected-chat:${root}`)
            const legacyDraft = pref(`${NS}:chat-draft:${JSON.stringify([root, date])}`)
            selectThread(previous || (legacyDraft ? 'legacy' : crypto.randomUUID()))
          }
          setImageIntent(images.slice(0, 4).map((image) => image.ref))
          setChatMode('chat')
          setView('chat')
        })
      }

      function newConversation() {
        move(() => {
          selectThread(crypto.randomUUID())
          setImageIntent([])
        })
      }

      function afterDelete(removedId) {
        if (activeThread.current.root !== root || activeThread.current.threadId !== removedId) return
        selectThread(crypto.randomUUID())
        setImageIntent([])
      }

      function changeDate(next) {
        setDate(next)
        setUpload(null)
        setImageIntent([])
      }

      function selectReview(id) {
        setReviewSelection({ root, id })
        remember(reviewPreference, id)
      }

      function afterDeleteReview(removedId) {
        if (activeThread.current.root !== root || activeThread.current.reviewId !== removedId) return
        const next = reviewConversations.find((item) => item.id !== removedId)?.id ?? crypto.randomUUID()
        selectReview(next)
      }

      function chooseConversation(id) {
        const thread = threads.data?.conversations.find((item) => item.id === id)
        if (!thread) return
        move(() => {
          selectThread(id)
          changeDate(thread.lastDate)
        })
      }

      function openHistory(name) {
        move(() => {
          setEvidence(null)
          setHistory(name ? { name } : {})
        })
      }

      function refreshAfterRestore(name, removed = false) {
        if (activeThread.current.root !== root) return
        if (name === `${activeThread.current.date} AI 整理.md`) {
          if (removed) organized.forget()
          else organized.retry()
          return
        }
        week.reload()
        monthly.reload()
        if (name === `${activeThread.current.date}.md`) {
          if (removed) journal.forget()
          else journal.retry()
        }
      }

      async function run(tag, label, work, done, { flushJournal = true } = {}) {
        if (jobRunning.current || uploadRunning.current) return
        jobRunning.current = true
        setJob({ tag, label, busy: true, error: '' })
        try {
          if (flushJournal) {
            const [journalSaved, organizedSaved] = await Promise.all([journal.flush(), organized.flush()])
            if (!journalSaved || !organizedSaved) throw new Error('请先处理实际记录或整理记录的保存错误，再继续。')
          }
          done(await work())
          setJob(null)
        } catch (error) {
          setJob({ tag, label, busy: false, error: error.message })
        } finally {
          jobRunning.current = false
        }
      }

      async function addFiles(files) {
        if (!files.length || !journal.ready || journal.status === 'conflict' || uploadRunning.current || moveRunning.current) return
        uploadRunning.current = true
        setUpload({ busy: true, errors: [] })
        const errors = []
        try {
          for (const file of files) {
            try {
              if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type) && !/\.(?:png|jpe?g|webp|gif)$/i.test(file.name)) {
                throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片')
              }
              if (file.size > 8 * 1024 * 1024) throw new Error('图片超过 8 MB')
              const data = await fileData(file)
              const { attachment } = await post('/attachment/save', { root, date, name: file.name, data })
              const markdown = `![${attachment.name}](${attachment.ref})`
              journal.append(markdown, attachment.ref)
            } catch (error) {
              errors.push(`${file.name}：${error.message}`)
            }
          }
          await journal.flush()
        } finally {
          uploadRunning.current = false
          setUpload(errors.length ? { busy: false, errors } : null)
        }
      }

      const workspaces = boot.data?.workspaces ?? []
      const labels = new Map()
      for (const item of workspaces) labels.set(item.title, (labels.get(item.title) ?? 0) + 1)
      const workspaceTitle = ({ path, title }) => labels.get(title) > 1
        ? `${title}（${path.split(/[\\/]/).filter(Boolean).at(-2) ?? path}）` : title
      const dateKey = JSON.stringify([root, date])
      const period = view === 'monthly' ? month : view === 'weekly' ? start : date
      const chatTag = JSON.stringify([root, 'chat', date, threadId])
      const reviewTag = JSON.stringify([root, 'review', reviewId])
      let tag = JSON.stringify([root, view, period, ''])
      if (view === 'chat' && chatMode === 'chat') tag = chatTag
      if (view === 'chat' && chatMode === 'review') tag = reviewTag
      const localJob = !history && job?.tag === tag
      const active = { root, options, settings, job, tag, run }
      const chatFeatures = {
        webSearchAvailable: boot.data?.webSearch === true,
        chatSummaryAvailable: boot.data?.chatSummary === true,
        journalUpdated: refreshAfterRestore,
      }
      const uploading = !!upload?.busy
      const nav = [['daily', '每日日志'], ['chat', 'AI 对话'], ['weekly', '周报'], ['monthly', '月报与目标']]

      let content
      if (!root) {
        content = h('div', { className: 'wr-card' }, h('p', { className: 'wr-note' },
          boot.error ? boot.error : boot.data ? '请在 DSH 打开一个工作区，再来记录日志。' : '正在读取工作区…'))
      } else if (history) {
        content = h(HistoryView, {
          key: JSON.stringify([root, history.name]), root, initial: history.name ? history : null,
          close: () => setHistory(null), restored: refreshAfterRestore,
        })
      } else if (view === 'monthly') {
        content = h(MonthlyView, {
          ...active, key: root, month, today, choose: setMonth, mode: monthMode, setMode: setMonthMode, resource: monthly,
          openWeek: (day) => move(() => { changeDate(day); setView('weekly') }),
        })
      } else if (view === 'chat') {
        content = h('div', { className: 'wr-stack' },
          h('div', { className: 'wr-period' },
            h(Segments, {
              value: chatMode, items: [['chat', '对话'], ['tasks', '查任务'], ['review', '复盘']],
              onChange: setChatMode, label: 'AI 对话操作',
            })),
          h('div', { hidden: chatMode !== 'chat' }, h(ChatView, {
            ...active, ...chatFeatures, tag: chatTag, key: JSON.stringify([root, date, threadId]), date, threadId, journal, organized,
            threads: { ...threads, data: { conversations: allConversations.filter((item) => !item.reviewThread) } },
            resource: conversation, initialImages: imageIntent, newConversation, chooseConversation, afterDelete,
            chooseDate: (next) => move(() => changeDate(next)),
          })),
          h('div', { hidden: chatMode !== 'tasks' }, h(TaskLookup, {
            root, key: root, date, today, journal: organized, visible: chatMode === 'tasks',
            filters: taskFilters, setFilters: setTaskFilters,
          })),
          h('div', { hidden: chatMode !== 'review' }, h(ChatView, {
            ...active, ...chatFeatures, review: true, tag: reviewTag, key: JSON.stringify([root, reviewId]), date, today,
            threadId: reviewId, journal, organized, resource: review,
            threads: { ...threads, data: { conversations: reviewConversations } },
            newConversation: () => selectReview(crypto.randomUUID()),
            chooseConversation: selectReview, afterDelete: afterDeleteReview,
          })))
      } else {
        content = h('div', { className: 'wr-stack' },
          h(WeekPeriod, {
            date, today, days: view === 'daily' ? week.data?.days : null, move: (days) => move(() => changeDate(shiftDay(date, days))),
            choose: (next) => move(() => changeDate(next)),
          }),
          view === 'weekly'
            ? h(WeeklyView, {
              ...active, key: root, data: week.data, error: week.error, reload: week.reload,
              selection: activeTemplate, chooseTemplate,
            })
            : h(React.Fragment, null,
              week.error ? h(Notice, { error: true }, week.error) : null,
              h(DayStrip, {
                date, today, days: week.data?.days ?? [],
                choose: (next) => { if (next !== date) move(() => changeDate(next)) },
              }),
              upload?.errors.map((message, index) => h(Notice, { key: index, error: true }, message)),
              h('div', { className: 'wr-journal-columns' },
              h(DailyView, { key: dateKey, root, date, journal, uploading, onUpload: addFiles, onReadImages: openChat }),
              h(OrganizedView, {
                ...active, key: `organized:${dateKey}`, date, journal: organized,
                available: chatFeatures.chatSummaryAvailable, updated: refreshAfterRestore, openChat,
              }))))
      }

      return h(SourceNavigation.Provider, { value: setEvidence },
        h('div', { className: 'wr-page' },
          h('style', null, CSS),
          h('div', { className: 'wr-shell' },
            h('header', { className: 'wr-top' }, h('h1', null, h('span', { className: 'wr-brand' }, h(PanelIcon, { size: 23 })), '工作日志'),
              workspaces.length ? h('div', { className: 'wr-row wr-top-tools' },
                h(Field, { label: '工作区' }, h('select', {
                  className: 'wr-select', value: root, title: root, disabled: moving || uploading,
                  onChange: (event) => {
                    const selected = event.target.value
                    move(() => {
                      remember(ROOT_KEY, selected)
                      setRoot(selected)
                      setTaskFilters(emptyTaskFilters)
                      setUpload(null)
                      setImageIntent([])
                      const previous = pref(`${NS}:selected-chat:${selected}`)
                      selectThread(view === 'chat' ? previous || crypto.randomUUID() : '', selected)
                      setHistory((open) => open ? {} : null)
                    })
                  },
                }, workspaces.map((item) => h('option', { key: item.path, value: item.path }, workspaceTitle(item))))),
                h(Button, {
                  disabled: !root || moving || uploading, 'aria-pressed': !!history,
                  onClick: () => history ? setHistory(null) : openHistory(),
                }, h(Glyph, { name: 'history' }), '历史记录')) : null),
            h('nav', { className: 'wr-nav', 'aria-label': '工作日志导航' }, nav.map(([id, title]) => h('button', {
              type: 'button', key: id, disabled: moving || uploading, 'aria-current': !history && view === id ? 'page' : undefined,
              onClick: () => chooseView(id),
            }, h(Glyph, { name: id, size: 17 }), title))),
            job?.busy && !localJob ? h(Notice, null, job.label) : null,
            content),
          evidence ? h(EvidencePreview, { root, source: evidence, close: () => setEvidence(null), openHistory }) : null))
    }

    /** The sidebar icon (ownerProps: { size, active }). */
    function PanelIcon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 16
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('rect', {
          x: 3,
          y: 4.5,
          width: 18,
          height: 16,
          rx: 3,
          stroke: 'currentColor',
          strokeWidth: 1.6,
        }),
        h('path', { d: 'M3 9.5h18', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', {
          d: 'M8 3v3M16 3v3',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M8.4 14.6l2.4 2.4 4.8-4.8',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    const inject = ['slots', 'layout']

    /**
     * Mount the sidebar icon and the panel as one pair.
     *
     * Both registrations wait for their slot declaration through
     * `slots.inject`, so load order between this package and the shell that
     * declares `sidebar.panellist` / `main` does not matter.
     */
    function apply(ctx) {
      const offRow = ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: PANEL_ID, order: 30, label: () => '周报' },
          PanelIcon,
        ),
      )

      const offPanel = ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: PANEL_ID }, WeeklyReportPage),
      )

      ctx.effect(
        () => () => {
          // A panel that is still on screen would otherwise leave the central
          // column pointing at a key nobody registers any more.
          if (pageMounted) {
            try {
              ctx.layout.selectPanel(null)
            } catch {
              // A layout that is already tearing down needs no panel reset.
            }
          }
          offRow()
          offPanel()
        },
        'dsh-weekly-goal: sidebar entry and panel',
      )
    }

    const name = 'dsh-weekly-goal'

    return { name, inject, apply }
  },
})
