/**
 * Page stylesheet in the apple.com manner: a soft grey page with white cards,
 * large tight headlines, inset grouped lists with hairline separators, pill
 * buttons and one blue accent. Two complete palettes: light by default, dark
 * when the shell sets `body[data-ds-dark-theme]` (the page follows the shell's
 * theme switch, not the OS). Every class is prefixed `dsf-`.
 */

const STYLE_KEY = 'dsh-client-ui-fileshare/page.css'

export const FILESHARE_CSS = `
.dsf-page {
  --dsf-page-bg: #f5f5f7;
  --dsf-card: #ffffff;
  --dsf-card-2: #f5f5f7;
  --dsf-field: #ffffff;
  --dsf-text: #1d1d1f;
  --dsf-text-2: #6e6e73;
  --dsf-text-3: #86868b;
  --dsf-sep: rgba(0, 0, 0, 0.08);
  --dsf-sep-strong: rgba(0, 0, 0, 0.14);
  --dsf-fill: rgba(120, 120, 128, 0.12);
  --dsf-fill-hover: rgba(120, 120, 128, 0.2);
  --dsf-row-hover: rgba(0, 0, 0, 0.03);
  --dsf-accent: #0071e3;
  --dsf-accent-hover: #0077ed;
  --dsf-accent-soft: rgba(0, 113, 227, 0.1);
  --dsf-on-accent: #ffffff;
  --dsf-ok: #34c759;
  --dsf-warn: #ff9500;
  --dsf-bad: #ff3b30;
  --dsf-idle: #aeaeb2;
  --dsf-indigo: #5856d6;
  --dsf-pink: #ff2d55;
  --dsf-teal: #30b0c7;
  --dsf-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 4px 18px rgba(0, 0, 0, 0.05);
  --dsf-shadow-pop: 0 2px 6px rgba(0, 0, 0, 0.08);
  --dsf-code-bg: #f5f5f7;
  --dsf-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  height: 100%; min-height: 0; overflow-y: auto; background: var(--dsf-page-bg); color: var(--dsf-text);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 14px; line-height: 1.47; letter-spacing: -0.01em; -webkit-font-smoothing: antialiased; container-type: inline-size;
  color-scheme: light;
}
body[data-ds-dark-theme] .dsf-page {
  --dsf-page-bg: #000000;
  --dsf-card: #1c1c1e;
  --dsf-card-2: #2c2c2e;
  --dsf-field: #2c2c2e;
  --dsf-text: #f5f5f7;
  --dsf-text-2: #a1a1a6;
  --dsf-text-3: #86868b;
  --dsf-sep: rgba(255, 255, 255, 0.1);
  --dsf-sep-strong: rgba(255, 255, 255, 0.16);
  --dsf-fill: rgba(118, 118, 128, 0.24);
  --dsf-fill-hover: rgba(118, 118, 128, 0.34);
  --dsf-row-hover: rgba(255, 255, 255, 0.04);
  --dsf-accent: #2997ff;
  --dsf-accent-hover: #47a6ff;
  --dsf-accent-soft: rgba(41, 151, 255, 0.16);
  --dsf-on-accent: #ffffff;
  --dsf-ok: #30d158;
  --dsf-warn: #ff9f0a;
  --dsf-bad: #ff453a;
  --dsf-idle: #636366;
  --dsf-indigo: #5e5ce6;
  --dsf-pink: #ff375f;
  --dsf-teal: #40c8e0;
  --dsf-shadow: 0 0 0 1px rgba(255, 255, 255, 0.04);
  --dsf-shadow-pop: 0 2px 8px rgba(0, 0, 0, 0.5);
  --dsf-code-bg: #000000;
  color-scheme: dark;
}
.dsf-page *, .dsf-page *::before, .dsf-page *::after { box-sizing: border-box; }
.dsf-page button, .dsf-page input, .dsf-page select { font: inherit; color: inherit; letter-spacing: inherit; }
.dsf-page a { color: inherit; text-decoration: none; }
.dsf-col { width: 100%; max-width: 1040px; margin: 0 auto; padding: 0 28px 64px; display: flex; flex-direction: column; gap: 28px; }
.dsf-mono { font-family: var(--dsf-mono); font-size: 12.5px; letter-spacing: 0; overflow-wrap: anywhere; }
.dsf-glyph { display: block; flex: none; }

/* Headline. */
.dsf-head { padding-top: 48px; display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.dsf-head-main { display: flex; align-items: center; gap: 16px; min-width: 0; }
.dsf-title { margin: 0; font-size: 40px; line-height: 1.1; font-weight: 600; letter-spacing: -0.025em; }
.dsf-sub { margin: 8px 0 0; font-size: 17px; line-height: 1.47; color: var(--dsf-text-2); max-width: 620px; letter-spacing: -0.015em; }

/* Glyph tiles: a rounded square tinted per kind. */
.dsf-tile {
  --dsf-tone: var(--dsf-accent);
  flex: none; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 9px;
  color: var(--dsf-tone); background: color-mix(in srgb, var(--dsf-tone) 13%, transparent);
}
.dsf-tile[data-size="lg"] { width: 56px; height: 56px; border-radius: 14px; color: #fff; background: linear-gradient(180deg, color-mix(in srgb, var(--dsf-tone) 80%, #fff), var(--dsf-tone)); box-shadow: var(--dsf-shadow-pop); }
.dsf-tile[data-tone="blue"] { --dsf-tone: var(--dsf-accent); }
.dsf-tile[data-tone="green"] { --dsf-tone: var(--dsf-ok); }
.dsf-tile[data-tone="orange"] { --dsf-tone: var(--dsf-warn); }
.dsf-tile[data-tone="indigo"] { --dsf-tone: var(--dsf-indigo); }
.dsf-tile[data-tone="pink"] { --dsf-tone: var(--dsf-pink); }
.dsf-tile[data-tone="teal"] { --dsf-tone: var(--dsf-teal); }
.dsf-tile[data-tone="gray"] { --dsf-tone: var(--dsf-text-2); }

/* Buttons: pills. Primary is the one blue; the rest are a quiet grey fill. */
.dsf-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 36px; padding: 0 18px; border: 0;
  border-radius: 980px; background: var(--dsf-fill); color: var(--dsf-text); cursor: pointer; font-size: 14px; font-weight: 500;
  white-space: nowrap; transition: background-color .2s ease, color .2s ease, opacity .2s ease, transform .1s ease;
}
.dsf-btn:hover:not(:disabled) { background: var(--dsf-fill-hover); }
.dsf-btn:active:not(:disabled) { transform: scale(0.97); }
.dsf-btn:disabled { opacity: .4; cursor: default; }
.dsf-btn:focus-visible, .dsf-segment:focus-visible, .dsf-input:focus-visible, .dsf-select:focus-visible, .dsf-media-card:focus-visible {
  outline: 0; box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsf-accent) 35%, transparent);
}
.dsf-btn[data-primary="true"] { background: var(--dsf-accent); color: var(--dsf-on-accent); }
.dsf-btn[data-primary="true"]:hover:not(:disabled) { background: var(--dsf-accent-hover); }
.dsf-btn[data-tinted="true"] { background: var(--dsf-accent-soft); color: var(--dsf-accent); }
.dsf-btn[data-tinted="true"]:hover:not(:disabled) { background: color-mix(in srgb, var(--dsf-accent) 20%, transparent); }
.dsf-btn[data-danger="true"] { color: var(--dsf-bad); background: color-mix(in srgb, var(--dsf-bad) 11%, transparent); }
.dsf-btn[data-danger="true"]:hover:not(:disabled) { background: color-mix(in srgb, var(--dsf-bad) 18%, transparent); }
.dsf-btn[data-done="true"] { color: var(--dsf-ok); background: color-mix(in srgb, var(--dsf-ok) 14%, transparent); }
.dsf-btn-sm { height: 30px; padding: 0 14px; font-size: 13px; }
.dsf-btn-lg { height: 44px; padding: 0 24px; font-size: 15px; }

/* Public address bar: a quiet status line. */
.dsf-base {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 12px 18px; border-radius: 14px;
  background: var(--dsf-card); box-shadow: var(--dsf-shadow); font-size: 13px; color: var(--dsf-text-2);
}
.dsf-base::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--dsf-ok); flex: none; }
.dsf-base[data-missing="true"]::before { background: var(--dsf-warn); }
.dsf-base[data-missing="true"] { background: color-mix(in srgb, var(--dsf-warn) 10%, var(--dsf-card)); color: var(--dsf-text); }
.dsf-base b { color: var(--dsf-text); font-weight: 600; }

/* The two action cards. */
.dsf-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.dsf-card { display: flex; flex-direction: column; gap: 16px; padding: 28px; border-radius: 18px; background: var(--dsf-card); box-shadow: var(--dsf-shadow); }
.dsf-card-head { display: flex; align-items: center; gap: 14px; }
.dsf-card-title { margin: 0; font-size: 21px; line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; }
.dsf-card-sub { margin: 2px 0 0; font-size: 14px; color: var(--dsf-text-2); }
.dsf-field { display: flex; flex-direction: column; gap: 6px; }
.dsf-label { font-size: 12px; font-weight: 600; color: var(--dsf-text-2); text-transform: none; padding-left: 2px; }
.dsf-hint { font-size: 12px; line-height: 1.45; color: var(--dsf-text-3); overflow-wrap: anywhere; padding-left: 2px; }
.dsf-row { display: flex; gap: 12px; flex-wrap: wrap; }
.dsf-row > .dsf-field { flex: 1 1 120px; }
.dsf-input, .dsf-select {
  height: 44px; padding: 0 14px; border: 0; border-radius: 12px; background: var(--dsf-field); min-width: 0; width: 100%;
  box-shadow: inset 0 0 0 1px var(--dsf-sep-strong); transition: box-shadow .2s ease;
}
.dsf-input::placeholder { color: var(--dsf-text-3); }
.dsf-input:hover, .dsf-select:hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsf-text) 28%, transparent); }
.dsf-input:focus-visible, .dsf-select:focus-visible { box-shadow: inset 0 0 0 1px var(--dsf-accent), 0 0 0 4px color-mix(in srgb, var(--dsf-accent) 25%, transparent); }
.dsf-select {
  appearance: none; -webkit-appearance: none; padding-right: 36px; cursor: pointer;
  background-image: linear-gradient(45deg, transparent 50%, var(--dsf-text-2) 50%), linear-gradient(135deg, var(--dsf-text-2) 50%, transparent 50%);
  background-position: calc(100% - 19px) 20px, calc(100% - 14px) 20px; background-size: 5px 5px; background-repeat: no-repeat;
}
.dsf-input { font-family: var(--dsf-mono); font-size: 13px; letter-spacing: 0; }
.dsf-card > .dsf-btn[data-primary="true"] { align-self: flex-start; }

/* A freshly made link. */
.dsf-created { display: flex; flex-direction: column; gap: 10px; padding: 16px; border-radius: 14px; background: var(--dsf-accent-soft); }
.dsf-created-title { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; color: var(--dsf-accent); }
.dsf-created-url { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.dsf-created-url .dsf-mono { flex: 1 1 220px; min-width: 0; padding: 9px 12px; border-radius: 10px; background: var(--dsf-field); user-select: all; }
.dsf-created-note { font-size: 12px; color: var(--dsf-text-2); }
.dsf-error { font-size: 13px; color: var(--dsf-bad); padding: 10px 14px; border-radius: 12px; background: color-mix(in srgb, var(--dsf-bad) 9%, transparent); }

/* Sections and grouped lists. */
.dsf-section { display: flex; flex-direction: column; gap: 12px; }
.dsf-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 0 2px; }
.dsf-section-title { margin: 0; font-size: 24px; line-height: 1.17; font-weight: 600; letter-spacing: -0.02em; }
.dsf-section-sub { margin: 4px 0 0; font-size: 14px; color: var(--dsf-text-2); }
.dsf-segmented { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9px; background: var(--dsf-fill); }
.dsf-segment { height: 28px; padding: 0 16px; border: 0; border-radius: 7px; background: transparent; cursor: pointer; font-size: 13px; font-weight: 500; color: var(--dsf-text); }
.dsf-segment[data-on="true"] { background: var(--dsf-card); font-weight: 600; box-shadow: var(--dsf-shadow-pop); }
body[data-ds-dark-theme] .dsf-segment[data-on="true"] { background: #636366; }

.dsf-list, .dsf-media-list { display: flex; flex-direction: column; border-radius: 16px; background: var(--dsf-card); box-shadow: var(--dsf-shadow); overflow: hidden; }
.dsf-item, .dsf-media-card {
  position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 14px; align-items: center;
  padding: 12px 18px; width: 100%; border: 0; background: transparent; text-align: left; color: inherit;
}
.dsf-item + .dsf-item::before, .dsf-media-card + .dsf-media-card::before {
  content: ""; position: absolute; top: 0; left: 66px; right: 0; height: 1px; background: var(--dsf-sep);
}
button.dsf-media-card { cursor: pointer; transition: background-color .15s ease; }
button.dsf-media-card:hover, .dsf-item:hover, .dsf-media-card:hover { background: var(--dsf-row-hover); }
.dsf-item-main, .dsf-media-main { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.dsf-item-name, .dsf-media-name { font-weight: 500; font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsf-item-meta, .dsf-media-meta { font-size: 12.5px; color: var(--dsf-text-2); display: flex; gap: 2px 10px; flex-wrap: wrap; }
.dsf-item-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
.dsf-chevron { color: var(--dsf-text-3); font-size: 18px; line-height: 1; padding-right: 2px; }
.dsf-state { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; color: var(--dsf-text-2); }
.dsf-state::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--dsf-tone, var(--dsf-idle)); }
.dsf-state[data-state="active"] { --dsf-tone: var(--dsf-ok); color: var(--dsf-ok); }
.dsf-state[data-state="revoked"] { --dsf-tone: var(--dsf-bad); }
.dsf-files { grid-column: 2 / -1; display: flex; flex-direction: column; gap: 6px; margin-top: 6px; padding: 10px 12px; border-radius: 12px; background: var(--dsf-card-2); font-size: 12.5px; color: var(--dsf-text-2); }
.dsf-file-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }

.dsf-empty {
  display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 36px 24px; text-align: center;
  color: var(--dsf-text-2); border-radius: 16px; background: var(--dsf-card); box-shadow: var(--dsf-shadow); font-size: 14px;
}
.dsf-empty .dsf-tile { width: 44px; height: 44px; border-radius: 12px; }
.dsf-roots { display: flex; flex-direction: column; border-radius: 16px; background: var(--dsf-card); box-shadow: var(--dsf-shadow); overflow: hidden; }
.dsf-root { position: relative; display: flex; align-items: center; gap: 12px; padding: 11px 18px; color: var(--dsf-text-2); }
.dsf-root + .dsf-root::before { content: ""; position: absolute; top: 0; left: 64px; right: 0; height: 1px; background: var(--dsf-sep); }
.dsf-root .dsf-tile { width: 30px; height: 30px; border-radius: 8px; }

/* Preview picker. */
.dsf-preview-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.dsf-preview-bar .dsf-input { flex: 1 1 320px; width: auto; }
.dsf-folder { display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 18px; background: var(--dsf-card-2); }
body[data-ds-dark-theme] .dsf-folder { background: #111113; }
.dsf-folder-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dsf-folder-path { flex: 1 1 200px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsf-text-2); }

/* Left column + sticky preview pane. */
.dsf-layout { width: 100%; max-width: 1480px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 7fr) minmax(340px, 5fr); gap: 0 24px; align-items: start; padding-right: 28px; }
.dsf-layout > .dsf-col { max-width: none; margin: 0; }
.dsf-pane {
  position: sticky; top: 24px; align-self: start; display: flex; flex-direction: column; gap: 12px;
  margin-top: 48px; padding: 22px; border-radius: 18px; background: var(--dsf-card); box-shadow: var(--dsf-shadow);
  min-height: 360px; max-height: calc(100vh - 48px);
}
.dsf-pane-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.dsf-pane-title { margin: 0; font-size: 21px; font-weight: 600; letter-spacing: -0.02em; }
.dsf-pane-empty { flex: 1; display: flex; flex-direction: column; gap: 10px; align-items: center; justify-content: center; text-align: center; color: var(--dsf-text-2); padding: 32px 24px; font-size: 15px; }
.dsf-pane-empty .dsf-tile { width: 64px; height: 64px; border-radius: 18px; }
.dsf-pane-file { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dsf-pane-file-main { display: flex; flex-direction: column; min-width: 0; }
.dsf-pane-name { font-weight: 600; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsf-pane-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsf-text-3); }
.dsf-pane-body { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 8px; }
.dsf-pane-body .dsf-video { max-height: calc(100vh - 300px); }
.dsf-pane-body .dsf-empty { box-shadow: none; background: var(--dsf-card-2); }
.dsf-text-wrap { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.dsf-text-pre { margin: 0; padding: 14px 16px; border-radius: 12px; background: var(--dsf-code-bg); white-space: pre-wrap; overflow-wrap: anywhere; max-height: calc(100vh - 320px); overflow: auto; line-height: 1.55; }

.dsf-video { display: block; width: 100%; max-height: 68vh; border-radius: 12px; background: #000; }
.dsf-audio { width: 100%; margin: 16px 0; }
.dsf-image { display: block; max-width: 100%; max-height: 68vh; object-fit: contain; border-radius: 12px; margin: 0 auto; }

/* One-tap choices instead of dropdowns. */
.dsf-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.dsf-chip {
  height: 32px; padding: 0 14px; border: 0; border-radius: 980px; cursor: pointer; font-size: 13px; font-weight: 500;
  background: var(--dsf-fill); color: var(--dsf-text); transition: background-color .15s ease, color .15s ease;
}
.dsf-chip:hover { background: var(--dsf-fill-hover); }
.dsf-chip[data-on="true"] { background: var(--dsf-text); color: var(--dsf-card); }
.dsf-chip:focus-visible { outline: 0; box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsf-accent) 35%, transparent); }

/* Drop zone: files go straight to the server. */
.dsf-drop-wrap { display: flex; flex-direction: column; gap: 8px; }
.dsf-drop {
  display: flex; align-items: center; gap: 14px; padding: 18px; border-radius: 14px; cursor: pointer;
  border: 1.5px dashed color-mix(in srgb, var(--dsf-text) 22%, transparent); background: var(--dsf-card-2);
  transition: border-color .15s ease, background-color .15s ease;
}
.dsf-drop:hover, .dsf-drop[data-over="true"] { border-color: var(--dsf-ok); background: color-mix(in srgb, var(--dsf-ok) 8%, var(--dsf-card)); }
.dsf-drop[data-busy="true"] { cursor: progress; }
.dsf-drop:focus-visible { outline: 0; box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsf-accent) 30%, transparent); }
.dsf-drop-text { display: flex; flex-direction: column; min-width: 0; }
.dsf-drop-title { font-weight: 600; font-size: 15px; }
.dsf-drop-list { display: flex; flex-direction: column; gap: 6px; }
.dsf-drop-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; font-size: 13px; }
.dsf-drop-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsf-drop-size { color: var(--dsf-text-2); white-space: nowrap; }
.dsf-drop-item[data-state="error"] .dsf-drop-size { color: var(--dsf-bad); white-space: normal; }
.dsf-progress { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: var(--dsf-fill); overflow: hidden; }
.dsf-progress > span { display: block; height: 100%; border-radius: 2px; background: var(--dsf-accent); transition: width .2s ease; }
.dsf-drop-item[data-state="done"] .dsf-progress > span { background: var(--dsf-ok); }
.dsf-drop-item[data-state="error"] .dsf-progress > span { background: var(--dsf-bad); }
.dsf-drop-done { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 13px; font-weight: 600; color: var(--dsf-ok); }
.dsf-drop-done > span { display: inline-flex; align-items: center; gap: 6px; }

/* Row extras: the link a row just made, or why it failed. */
.dsf-row-extra { grid-column: 2 / -1; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dsf-row-link .dsf-mono { flex: 1 1 220px; min-width: 0; padding: 6px 10px; border-radius: 8px; background: var(--dsf-card-2); user-select: all; }
.dsf-error-sm { padding: 6px 10px; font-size: 12.5px; }
.dsf-row-open { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; height: 100%; padding: 6px 0; border: 0; background: transparent; cursor: pointer; text-align: left; }
.dsf-row-open:hover .dsf-media-name { color: var(--dsf-accent); }

/* Time left, in words; orange when under 10 minutes. */
.dsf-left { font-weight: 500; color: var(--dsf-text); }
.dsf-left[data-soon="true"] { color: var(--dsf-warn); font-weight: 600; }
.dsf-item[data-ended="true"] .dsf-item-name { color: var(--dsf-text-2); }
.dsf-base-summary { margin-left: auto; padding: 3px 10px; border-radius: 980px; background: var(--dsf-fill); color: var(--dsf-text); font-weight: 500; }
.dsf-base-summary[data-soon="true"] { background: color-mix(in srgb, var(--dsf-warn) 16%, transparent); }

/* Brief confirmation at the bottom: copied, revoked. */
.dsf-toast {
  position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 20;
  display: inline-flex; align-items: center; gap: 8px; max-width: calc(100vw - 32px); padding: 10px 18px; border-radius: 980px;
  background: var(--dsf-text); color: var(--dsf-card); font-size: 14px; font-weight: 500; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
  animation: dsf-toast-in .2s ease;
}
@keyframes dsf-toast-in { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
@media (prefers-reduced-motion: reduce) { .dsf-toast { animation: none; } .dsf-btn, .dsf-chip, .dsf-progress > span { transition: none; } }

@container (max-width: 1080px) {
  .dsf-layout { grid-template-columns: minmax(0, 1fr); padding: 0 0 40px; }
  .dsf-pane { position: static; max-height: none; margin: 0 28px; }
  .dsf-pane-body .dsf-video { max-height: 60vh; }
  .dsf-text-pre { max-height: 50vh; }
}
@container (max-width: 760px) {
  .dsf-col { padding: 0 16px 40px; gap: 22px; }
  .dsf-head { padding-top: 28px; }
  .dsf-title { font-size: 32px; }
  .dsf-sub { font-size: 15px; }
  .dsf-head-main > .dsf-tile { display: none; }
  .dsf-cards { grid-template-columns: minmax(0, 1fr); }
  .dsf-card { padding: 20px; }
  .dsf-pane { margin: 0 16px; padding: 18px; }
  .dsf-item, .dsf-media-card { grid-template-columns: auto minmax(0, 1fr); padding: 12px 14px; }
  .dsf-item-actions { grid-column: 2 / -1; justify-content: flex-start; }
  .dsf-media-card > .dsf-item-actions { grid-column: 2 / -1; justify-content: flex-start; }
  .dsf-base-summary { margin-left: 0; }
  .dsf-item + .dsf-item::before, .dsf-media-card + .dsf-media-card::before { left: 62px; }
  .dsf-files { grid-column: 1 / -1; }
}
`

export function installStyles(): void {
  if (typeof document === 'undefined') return
  const selector = `style[data-plugin-css=${JSON.stringify(STYLE_KEY)}]`
  if (document.querySelector(selector) !== null) return
  const tag = document.createElement('style')
  tag.dataset['plugin'] = 'dsh-client-ui-fileshare'
  tag.dataset['pluginCss'] = STYLE_KEY
  tag.textContent = FILESHARE_CSS
  document.head.appendChild(tag)
}
