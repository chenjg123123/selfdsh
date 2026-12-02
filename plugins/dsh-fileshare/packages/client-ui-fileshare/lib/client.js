window.__ModuleLoader__.load({id:"dsh-client-ui-fileshare",factory:require=>{var module={exports:{}};var exports=module.exports;Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  PANEL_ID: () => PANEL_ID,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/client/FileshareIcon.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function FileshareIcon({ size = 18, active = false }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: size, height: size, viewBox: "0 0 18 18", fill: "none", "aria-hidden": "true", style: { opacity: active ? 1 : 0.72 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6 14V4m0 0L3 7m3-3 3 3M12 4v10m0 0-3-3m3 3 3-3", stroke: "currentColor", strokeWidth: "1.4", strokeLinecap: "round", strokeLinejoin: "round" }) });
}

// src/client/FilesharePage.tsx
var import_react = require("react");

// src/client/Glyphs.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var PATHS = {
  download: "M10 3.5v9m0 0-3.5-3.5M10 12.5l3.5-3.5M4.5 15.5h11",
  upload: "M10 12.5v-9m0 0L6.5 7M10 3.5 13.5 7M4.5 15.5h11",
  video: "M3.5 6a1.5 1.5 0 0 1 1.5-1.5h6.5A1.5 1.5 0 0 1 13 6v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 14V6Zm9.5 2.5 3.5-2v7l-3.5-2",
  audio: "M8 14.5V5l7-1.5V13M8 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7-1.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  image: "M4.5 3.5h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm-1 10 4-4 3.5 3.5 2-2 3.5 3.5M12.5 7.5h.01",
  text: "M6 3.5h5.5L15 7v9.5H6a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm5-0v4h4M7.5 10.5h5M7.5 13h5",
  dir: "M3.5 6V5a1.5 1.5 0 0 1 1.5-1.5h3l1.5 2h5.5A1.5 1.5 0 0 1 16.5 7v7.5A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5V6Z",
  file: "M6 3.5h5.5L15 7v9.5H6a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm5-0v4h4",
  link: "M8.5 11.5a3 3 0 0 0 4.24 0l2.5-2.5a3 3 0 0 0-4.24-4.24l-.75.75M11.5 8.5a3 3 0 0 0-4.24 0l-2.5 2.5a3 3 0 0 0 4.24 4.24l.75-.75",
  check: "M4.5 10.5 8 14l7.5-8",
  inbox: "M3.5 11.5 5.5 4.5h9l2 7M3.5 11.5V15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-3.5M3.5 11.5h4l1 2h3l1-2h4",
  eye: "M2.5 10s2.75-5.5 7.5-5.5S17.5 10 17.5 10 14.75 15.5 10 15.5 2.5 10 2.5 10Zm7.5 2.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z"
};
function Glyph({ name, size = 18 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("svg", { className: "dsf-glyph", width: size, height: size, viewBox: "0 0 20 20", fill: "none", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: PATHS[name], stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" }) });
}
function GlyphTile({ name, tone, label, size = "md" }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsf-tile", "data-tone": tone, "data-size": size, ...label !== void 0 ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Glyph, { name, size: size === "lg" ? 22 : 18 }) });
}

// src/client/source.ts
var ROUTE_BASE = "/api/fileshare";
var VIDEO_EXTENSIONS = [".mp4", ".webm", ".mov", ".m4v", ".ogv"];
function isVideoName(name) {
  const lower = name.toLowerCase();
  return VIDEO_EXTENSIONS.some((extension) => lower.endsWith(extension));
}
var AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a", ".ogg", ".oga", ".flac"];
var IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"];
var TEXT_EXTENSIONS = [
  ".txt",
  ".log",
  ".md",
  ".csv",
  ".tsv",
  ".json",
  ".jsonl",
  ".ndjson",
  ".yml",
  ".yaml",
  ".toml",
  ".ini",
  ".conf",
  ".cfg",
  ".xml",
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".css",
  ".sh",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".sql",
  ".diff",
  ".patch",
  ".srt",
  ".vtt"
];
function paneKindOfName(name) {
  const lower = name.toLowerCase();
  if (isVideoName(name)) return "video";
  if (AUDIO_EXTENSIONS.some((extension) => lower.endsWith(extension))) return "audio";
  if (IMAGE_EXTENSIONS.some((extension) => lower.endsWith(extension))) return "image";
  if (TEXT_EXTENSIONS.some((extension) => lower.endsWith(extension))) return "text";
  return "binary";
}
function mediaUrl(path) {
  return `${ROUTE_BASE}/media?path=${encodeURIComponent(path)}`;
}
function joinPath(dir, name) {
  return `${dir.replace(/[\\/]+$/, "")}/${name}`;
}
function browse(dir) {
  const query = dir === void 0 || dir === "" ? "" : `?dir=${encodeURIComponent(dir)}`;
  return call(`browse${query}`);
}
function recentMedia() {
  return call("recent");
}
var SourceError = class extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = "SourceError";
    this.status = status;
  }
};
async function call(path, payload, signal) {
  let response;
  try {
    response = await fetch(`${ROUTE_BASE}/${path}`, payload === void 0 ? { method: "GET", credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" }, signal } : {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json", "content-type": "application/json", "x-dsh-fileshare": "1" },
      body: JSON.stringify(payload),
      signal
    });
  } catch (error) {
    throw new SourceError(error instanceof Error ? error.message : String(error));
  }
  const text = await response.text();
  let body;
  try {
    body = text.trim() === "" ? void 0 : JSON.parse(text);
  } catch {
    body = void 0;
  }
  if (!response.ok) {
    const message = body?.error?.message;
    throw new SourceError(typeof message === "string" ? message : `HTTP ${response.status}`, response.status);
  }
  return body;
}
function fetchOverview(signal) {
  return call("links", void 0, signal);
}
function hello() {
  return call("hello", {});
}
function createDownload(input) {
  return call("create", { kind: "download", ...input });
}
function createUpload(input) {
  return call("create", { kind: "upload", ...input });
}
function revoke(id) {
  return call("revoke", { id });
}
function uploadFile(link, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `${link.path}${encodeURIComponent(file.name)}`);
    xhr.upload.onprogress = (event) => {
      onProgress(event.loaded);
    };
    xhr.onerror = () => reject(new SourceError("network error"));
    xhr.onload = () => {
      let body;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = void 0;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok === true) resolve({ name: body.name ?? file.name, size: body.size ?? file.size });
      else reject(new SourceError(body?.error ?? `HTTP ${xhr.status}`, xhr.status));
    };
    xhr.send(file);
  });
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// src/client/FilesharePage.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var DOWNLOAD_TTLS = [15, 60, 1440, 10080];
var UPLOAD_TTLS = [30, 120, 1440];
var UPLOAD_SIZES = [100, 512, 2048];
var LIMITS = [0, 1, 5];
var MIB = 1024 * 1024;
var SOON_MS = 10 * 60 * 1e3;
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}
function formatTime(iso) {
  const date = new Date(iso);
  return date.toLocaleString(void 0, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
function formatLeft(iso, t) {
  const ms = Date.parse(iso) - Date.now();
  if (!(ms > 6e4)) return t("left.now");
  const minutes = Math.ceil(ms / 6e4);
  if (minutes < 60) return t("left.min", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("left.hour", { n: hours });
  return t("left.day", { n: Math.round(hours / 24) });
}
function isSoon(iso) {
  return Date.parse(iso) - Date.now() < SOON_MS;
}
var knownRoots = [];
function describeError(error, t) {
  const message = error instanceof Error ? error.message : String(error);
  const status = error instanceof SourceError ? error.status : void 0;
  if (status === 401) return t("err.login");
  if (/outside every allowed/.test(message)) return t("err.outside", { roots: knownRoots.length > 0 ? knownRoots.join("\u3001") : "\u2014" });
  if (/file not found|directory not found|no existing parent/.test(message)) return t("err.notFound");
  if (/deny pattern/.test(message)) return t("err.deny");
  if (/too many active links/.test(message)) return t("err.tooMany");
  if (/larger than 3\.9 GB|more than \d+ files/.test(message)) return t("err.tooBig");
  if (/path is empty|dir is empty/.test(message)) return t("err.empty");
  if (/relative (path|dir)/.test(message)) return t("err.relative");
  if (status === void 0 && /network error|failed to fetch|networkerror|load failed/i.test(message)) return t("err.network");
  if (status === 413) return t("err.capacity", { message });
  return t("error.action", { message });
}
function kindLook(kind, t) {
  switch (kind) {
    case "audio":
      return { glyph: "audio", tone: "pink", label: t("preview.kind.audio") };
    case "image":
      return { glyph: "image", tone: "orange", label: t("preview.kind.image") };
    case "text":
      return { glyph: "text", tone: "gray", label: t("preview.kind.text") };
    case "dir":
      return { glyph: "dir", tone: "blue", label: t("preview.kind.dir") };
    case "binary":
      return { glyph: "file", tone: "gray", label: "" };
    default:
      return { glyph: "video", tone: "indigo", label: t("preview.kind.video") };
  }
}
function fullUrl(created) {
  return created.url ?? created.path;
}
function CopyButton({ text, t, label }) {
  const [done, setDone] = (0, import_react.useState)(false);
  const copy = () => {
    void copyText(text).then((ok) => {
      if (!ok) return;
      setDone(true);
      window.setTimeout(() => setDone(false), 1600);
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-tinted": done ? "false" : "true", "data-done": done ? "true" : "false", onClick: copy, children: [
    done ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "check", size: 14 }) : null,
    done ? t("created.copied") : label ?? t("created.copy")
  ] });
}
function Chips({ label, value, options, onChange }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-field", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-label", children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-chips", role: "radiogroup", "aria-label": label, children: options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "button",
      {
        type: "button",
        role: "radio",
        "aria-checked": option.value === value,
        className: "dsf-chip",
        "data-on": option.value === value ? "true" : "false",
        onClick: () => onChange(option.value),
        children: option.label
      },
      option.value
    )) })
  ] });
}
function CreatedBox({ created, copied, t, onPlay }) {
  const text = fullUrl(created);
  const filePath = created.filePath;
  const playable = created.kind === "download" && created.dir !== true && filePath !== void 0 && isVideoName(created.name) && onPlay !== void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-created", role: "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-created-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: copied === true ? "check" : "link", size: 16 }),
      created.url === null ? t("created.pathOnly") : copied === true ? t("created.autoCopied") : t("created.title")
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-created-url", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-mono", children: text }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CopyButton, { text, t }),
      playable ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-tinted": "true", onClick: () => onPlay(filePath, created.name), children: t("preview.show") }) : null,
      created.url !== null && created.kind === "upload" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("a", { className: "dsf-btn dsf-btn-sm", "data-tinted": "true", href: created.url, target: "_blank", rel: "noreferrer noopener", children: t("created.open") }) : null
    ] }),
    copied === false && created.url !== null ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-created-note", children: t("created.copyFailed") }) : null,
    created.dir === true ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-created-note", children: t("created.folder", { count: created.fileCount ?? 0 }) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-created-note", children: [
      formatLeft(created.expiresAt, t),
      "\u3002",
      t("created.once")
    ] })
  ] });
}
function QuickShareButton({ state, t, onShare, label }) {
  const copied = state?.shared?.copied === true;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-primary": copied ? "false" : "true", "data-done": copied ? "true" : "false", disabled: state?.busy === true, onClick: onShare, children: [
    copied ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "check", size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "link", size: 14 }),
    state?.busy === true ? t("row.sharing") : copied ? t("row.shared") : label ?? t("row.share")
  ] });
}
function QuickShareResult({ state, t }) {
  if (state?.error !== void 0) return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-row-extra", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-error dsf-error-sm", children: state.error }) });
  if (state?.shared === void 0) return null;
  const text = fullUrl(state.shared.created);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-row-extra dsf-row-link", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-mono", children: text }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CopyButton, { text, t }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: formatLeft(state.shared.created.expiresAt, t) })
  ] });
}
function DropZone({ t, state, onFiles, onReset }) {
  const [over, setOver] = (0, import_react.useState)(false);
  const input = (0, import_react.useRef)(null);
  const busy = state?.phase === "uploading";
  const take = (list) => {
    const files = list === null ? [] : Array.from(list);
    if (files.length > 0 && !busy) onFiles(files);
  };
  const onDrop = (event) => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  };
  const done = state?.items.filter((item) => item.saved !== void 0).length ?? 0;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-drop-wrap", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "div",
      {
        className: "dsf-drop",
        "data-over": over ? "true" : "false",
        "data-busy": busy ? "true" : "false",
        role: "button",
        tabIndex: 0,
        "aria-label": t("drop.title"),
        onClick: () => {
          if (!busy) input.current?.click();
        },
        onKeyDown: (event) => {
          if ((event.key === "Enter" || event.key === " ") && !busy) {
            event.preventDefault();
            input.current?.click();
          }
        },
        onDragOver: (event) => {
          event.preventDefault();
          if (!busy) setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "upload", tone: "green" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-drop-text", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-drop-title", children: over ? t("drop.active") : busy ? t("drop.uploading", { done, total: state?.items.length ?? 0 }) : t("drop.title") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("drop.hint") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { ref: input, type: "file", multiple: true, hidden: true, onChange: (event) => {
            take(event.target.files);
            event.target.value = "";
          } })
        ]
      }
    ),
    state !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-drop-list", role: "status", children: [
      state.error !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error dsf-error-sm", children: state.error }) : null,
      state.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-drop-item", "data-state": item.error !== void 0 ? "error" : item.saved !== void 0 ? "done" : "sending", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-drop-name", children: item.saved ?? item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-drop-size", children: item.error ?? formatBytes(item.size) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-progress", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: { width: `${item.size === 0 ? item.saved !== void 0 ? 100 : 0 : Math.min(100, Math.round(item.sent / item.size * 100))}%` } }) })
      ] }, item.name)),
      state.phase === "done" && state.dir !== void 0 && done > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-drop-done", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "check", size: 14 }),
          t("drop.done", { count: done, dir: state.dir })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: onReset, children: t("drop.again") })
      ] }) : null
    ] }) : null
  ] });
}
function PreviewMedia({ item, t }) {
  const [failure, setFailure] = (0, import_react.useState)(void 0);
  const onError = () => {
    setFailure(t("player.failed"));
    void fetch(item.url, { method: "HEAD", headers: { range: "bytes=0-0" } }).then(
      (response) => {
        if (response.ok) return;
        setFailure(t("player.failedStatus", { status: `${String(response.status)} ${response.statusText}`.trim() }));
      },
      () => void 0
    );
  };
  if (item.kind === "audio") {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("audio", { className: "dsf-audio", controls: true, autoPlay: true, src: item.url, onError });
  }
  if (item.kind === "image") {
    return failure === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("img", { className: "dsf-image", src: item.url, alt: item.name, onError }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: failure });
  }
  return failure === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("video", { className: "dsf-video", controls: true, playsInline: true, preload: "metadata", autoPlay: true, src: item.url, onError }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: failure });
}
var PANE_POLL_MS = 5e3;
var TEXT_BYTES = 256 * 1024;
var TEXT_MAX_LINES = 2e3;
function TextPreview({ item, t }) {
  const [state, setState] = (0, import_react.useState)(void 0);
  (0, import_react.useEffect)(() => {
    let stopped = false;
    const last = { value: null };
    setState(void 0);
    const pull = () => {
      void fetch(mediaUrl(item.path), {
        credentials: "same-origin",
        cache: "no-store",
        headers: { range: `bytes=0-${TEXT_BYTES - 1}` }
      }).then(async (response) => {
        if (stopped) return;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const total = Number((response.headers.get("content-range") ?? "").split("/")[1] ?? response.headers.get("content-length") ?? "0");
        const body = await response.text();
        if (stopped || body === last.value) return;
        last.value = body;
        const lines = body.split("\n");
        const lineCut = lines.length > TEXT_MAX_LINES;
        setState({
          text: lineCut ? lines.slice(0, TEXT_MAX_LINES).join("\n") : body,
          truncated: total > TEXT_BYTES || body.length >= TEXT_BYTES || lineCut,
          error: void 0
        });
      }, (error) => {
        if (!stopped) setState({ text: "", truncated: false, error: error instanceof Error ? error.message : String(error) });
      }).catch(() => void 0);
    };
    pull();
    const timer = window.setInterval(pull, PANE_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [item.path]);
  if (state === void 0) return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-empty", children: t("preview.loading") });
  if (state.error !== void 0) return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: t("error.action", { message: state.error }) });
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-text-wrap", children: [
    state.truncated ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-hint", children: t("pane.truncated", { size: formatBytes(TEXT_BYTES), lines: TEXT_MAX_LINES }) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("pre", { className: "dsf-text-pre dsf-mono", children: state.text })
  ] });
}
function MediaPreview({ item, t }) {
  const [version, setVersion] = (0, import_react.useState)(0);
  (0, import_react.useEffect)(() => {
    let stopped = false;
    const last = { stamp: null };
    const check = () => {
      void fetch(mediaUrl(item.path), { method: "HEAD", credentials: "same-origin", cache: "no-store", headers: { range: "bytes=0-0" } }).then((response) => {
        if (stopped || !response.ok) return;
        const stamp = `${response.headers.get("last-modified") ?? ""}|${response.headers.get("content-range") ?? response.headers.get("content-length") ?? ""}`;
        if (last.stamp !== null && stamp !== last.stamp) setVersion((previous) => previous + 1);
        last.stamp = stamp;
      }).catch(() => void 0);
    };
    check();
    const timer = window.setInterval(check, PANE_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [item.path]);
  const asItem = { name: item.name, path: item.path, url: mediaUrl(item.path), kind: item.kind === "audio" ? "audio" : item.kind === "image" ? "image" : "video" };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(PreviewMedia, { item: asItem, t }, `${item.path}#${version}`);
}
function PreviewPane({ item, t, onClose, onShare }) {
  const [shared, setShared] = (0, import_react.useState)(void 0);
  const share = () => {
    if (item === void 0) return;
    const wanted = item.path;
    setShared({ path: wanted, busy: true });
    onShare(wanted).then(
      (result) => setShared((previous) => previous?.path === wanted ? { path: wanted, shared: result, busy: false } : previous),
      (error) => setShared((previous) => previous?.path === wanted ? { path: wanted, error: describeError(error, t), busy: false } : previous)
    );
  };
  const current = shared !== void 0 && item !== void 0 && shared.path === item.path ? shared : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "dsf-pane", "aria-label": t("pane.title"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-pane-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-pane-title", children: t("pane.title") }),
      item !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-primary": "true", disabled: current?.busy === true, onClick: share, children: current?.busy === true ? t("pane.sharing") : t("pane.share") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("a", { className: "dsf-btn dsf-btn-sm", "data-tinted": "true", href: mediaUrl(item.path), target: "_blank", rel: "noreferrer noopener", children: t("player.open") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: onClose, children: t("pane.stop") })
      ] }) : null
    ] }),
    item === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-pane-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "eye", tone: "blue" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("pane.empty") }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("pane.emptyHint") })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-pane-file", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: kindLook(item.kind, t).glyph, tone: kindLook(item.kind, t).tone }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-pane-file-main", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-pane-name", title: item.name, children: item.name }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-mono dsf-pane-path", title: item.path, children: item.path })
        ] })
      ] }),
      current?.error !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: current.error }) : null,
      current?.shared !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CreatedBox, { created: current.shared.created, copied: current.shared.copied, t }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-pane-body", children: item.kind === "text" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(TextPreview, { item, t }) : item.kind === "binary" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-empty", children: t("pane.binary") }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(MediaPreview, { item, t }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("pane.live") })
    ] })
  ] });
}
function MediaCard({ entry, t, onPlay, quick, onShare }) {
  const look = kindLook(entry.kind ?? "video", t);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-media-card", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: look.glyph, tone: look.tone, label: look.label }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-media-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-media-name", title: entry.path, children: entry.name }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-media-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: look.label }),
        entry.size !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: formatBytes(entry.size) }) : null,
        entry.mtime !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: formatTime(entry.mtime) }) : null
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-tinted": "true", onClick: () => onPlay(entry), children: t("preview.show") }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareButton, { state: quick, t, onShare: () => onShare(entry.path) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareResult, { state: quick, t })
  ] });
}
function FolderRow({ entry, t, onOpen, quick, onShare }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-media-card", "data-dir": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "dir", tone: "blue", label: t("preview.kind.dir") }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "dsf-row-open", title: entry.path, onClick: () => onOpen(entry.path), children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-media-name", children: entry.name }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-chevron", "aria-hidden": "true", children: "\u203A" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-item-actions", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareButton, { state: quick, t, onShare: () => onShare(entry.path) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareResult, { state: quick, t })
  ] });
}
function FilesharePage({ t }) {
  const [overview, setOverview] = (0, import_react.useState)(void 0);
  const [loadError, setLoadError] = (0, import_react.useState)(void 0);
  const [filter, setFilter] = (0, import_react.useState)("active");
  const [urls, setUrls] = (0, import_react.useState)({});
  const [notice, setNotice] = (0, import_react.useState)(void 0);
  const noticeTimer = (0, import_react.useRef)(void 0);
  const [path, setPath] = (0, import_react.useState)("");
  const [shareTtl, setShareTtl] = (0, import_react.useState)(60);
  const [shareLimit, setShareLimit] = (0, import_react.useState)(0);
  const [shareResult, setShareResult] = (0, import_react.useState)(void 0);
  const [shareError, setShareError] = (0, import_react.useState)(void 0);
  const [dir, setDir] = (0, import_react.useState)("");
  const [uploadTtl, setUploadTtl] = (0, import_react.useState)(30);
  const [uploadMb, setUploadMb] = (0, import_react.useState)(512);
  const [uploadResult, setUploadResult] = (0, import_react.useState)(void 0);
  const [uploadError, setUploadError] = (0, import_react.useState)(void 0);
  const [drop, setDrop] = (0, import_react.useState)(void 0);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [revoking, setRevoking] = (0, import_react.useState)(void 0);
  const inflight = (0, import_react.useRef)(null);
  const [pane, setPane] = (0, import_react.useState)(void 0);
  const [previewPath, setPreviewPath] = (0, import_react.useState)("");
  const [previewError, setPreviewError] = (0, import_react.useState)(void 0);
  const [recent, setRecent] = (0, import_react.useState)([]);
  const [recentBusy, setRecentBusy] = (0, import_react.useState)(false);
  const [folder, setFolder] = (0, import_react.useState)(void 0);
  const [quick, setQuick] = (0, import_react.useState)({});
  const say = (text) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(void 0), 2600);
  };
  const load = (0, import_react.useCallback)(() => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    fetchOverview(controller.signal).then(
      (next) => {
        knownRoots = next.roots;
        setOverview(next);
        setLoadError(void 0);
      },
      (error) => {
        if (!controller.signal.aborted) setLoadError(describeError(error, t));
      }
    );
  }, [t]);
  (0, import_react.useEffect)(() => {
    load();
    const timer = window.setInterval(load, 15e3);
    return () => {
      window.clearInterval(timer);
      inflight.current?.abort();
      window.clearTimeout(noticeTimer.current);
    };
  }, [load]);
  const loadRecent = (0, import_react.useCallback)(() => {
    setRecentBusy(true);
    recentMedia().then(
      (result) => {
        setRecent(result.entries);
        setPreviewError(void 0);
      },
      (error) => setPreviewError(describeError(error, t))
    ).finally(() => setRecentBusy(false));
  }, [t]);
  (0, import_react.useEffect)(() => {
    loadRecent();
  }, [loadRecent]);
  const openPreview = (itemPath, name) => {
    setPreviewError(void 0);
    setPane({ name, path: itemPath, kind: paneKindOfName(name) });
  };
  const openEntry = (entry) => openPreview(entry.path, entry.name);
  const playTyped = () => {
    const wanted = previewPath.trim();
    if (wanted === "") return;
    const name = wanted.split(/[\\/]/).pop() ?? wanted;
    openPreview(wanted, name);
  };
  const openFolder = (wanted) => {
    setPreviewError(void 0);
    browse(wanted).then(
      (result) => setFolder(result),
      (error) => setPreviewError(describeError(error, t))
    );
  };
  const makeShared = async (input) => {
    const created = await createDownload(input);
    const text = fullUrl(created);
    setUrls((previous) => ({ ...previous, [created.id]: text }));
    const copied = created.url !== null && await copyText(text);
    load();
    return { created, copied };
  };
  const onShare = async () => {
    setShareError(void 0);
    if (path.trim() === "") {
      setShareError(t("err.empty"));
      return;
    }
    setBusy(true);
    try {
      const result = await makeShared({ path: path.trim(), ttlMinutes: shareTtl, ...shareLimit > 0 ? { maxDownloads: shareLimit } : {} });
      setShareResult(result);
      if (result.copied) say(t("created.autoCopied"));
    } catch (error) {
      setShareError(describeError(error, t));
    } finally {
      setBusy(false);
    }
  };
  const quickShare = (itemPath) => {
    setQuick((previous) => ({ ...previous, [itemPath]: { busy: true } }));
    makeShared({ path: itemPath, ttlMinutes: shareTtl, ...shareLimit > 0 ? { maxDownloads: shareLimit } : {} }).then(
      (shared) => {
        setQuick((previous) => ({ ...previous, [itemPath]: { busy: false, shared } }));
        if (shared.copied) say(t("created.autoCopied"));
      },
      (error) => setQuick((previous) => ({ ...previous, [itemPath]: { busy: false, error: t("row.shareFailed", { message: describeError(error, t) }) } }))
    );
  };
  const shareFromPane = async (itemPath) => {
    const shared = await makeShared({ path: itemPath, ttlMinutes: shareTtl, ...shareLimit > 0 ? { maxDownloads: shareLimit } : {} });
    if (shared.copied) say(t("created.autoCopied"));
    return shared;
  };
  const onReceive = async () => {
    setBusy(true);
    setUploadError(void 0);
    try {
      const created = await createUpload({ ...dir.trim() !== "" ? { dir: dir.trim() } : {}, ttlMinutes: uploadTtl, maxMb: uploadMb });
      const text = fullUrl(created);
      setUrls((previous) => ({ ...previous, [created.id]: text }));
      const copied = created.url !== null && await copyText(text);
      setUploadResult({ created, copied });
      if (copied) say(t("created.autoCopied"));
      load();
    } catch (error) {
      setUploadError(describeError(error, t));
    } finally {
      setBusy(false);
    }
  };
  const onDropFiles = async (files) => {
    const items = files.map((file) => ({ name: file.name, size: file.size, sent: 0 }));
    setDrop({ phase: "uploading", items });
    const update = (index, change) => {
      items[index] = { ...items[index], ...change };
      setDrop((previous) => previous === void 0 ? previous : { ...previous, items: [...items] });
    };
    const total = files.reduce((sum, file) => sum + file.size, 0);
    let created;
    try {
      created = await createUpload({
        ...dir.trim() !== "" ? { dir: dir.trim() } : {},
        ttlMinutes: 30,
        maxFiles: Math.min(1e3, files.length),
        maxMb: Math.max(1, Math.ceil(total / MIB)),
        note: t("drop.title")
      });
    } catch (error) {
      setDrop({ phase: "done", items, error: describeError(error, t) });
      return;
    }
    for (const [index, file] of files.entries()) {
      try {
        const saved = await uploadFile(created, file, (sent) => update(index, { sent }));
        update(index, { sent: file.size, saved: saved.name });
      } catch (error) {
        update(index, { error: describeError(error, t) });
      }
    }
    await revoke(created.id).catch(() => void 0);
    setDrop({ phase: "done", items: [...items], dir: created.name });
    load();
  };
  const onRevoke = async (link) => {
    setRevoking(link.id);
    try {
      await revoke(link.id);
      say(t("list.revoked", { name: link.name }));
    } catch (error) {
      setLoadError(describeError(error, t));
    } finally {
      setRevoking(void 0);
    }
    load();
  };
  const allLinks = overview?.links ?? [];
  const active = allLinks.filter((link) => link.state === "active");
  const links = filter === "all" ? allLinks : active;
  const nextExpiry = active.map((link) => link.expiresAt).sort()[0];
  const base = overview?.base ?? null;
  const ttlChoices = (values) => values.map((value) => ({ value, label: t(`ttl.${value}`) }));
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-layout", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-col", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "dsf-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-head-main", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "link", tone: "blue", size: "lg" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h1", { className: "dsf-title", children: t("page.title") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dsf-sub", children: t("page.subtitle") })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn", onClick: () => {
            load();
            loadRecent();
          }, children: t("page.refresh") })
        ] }),
        overview !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-base", "data-missing": base === null ? "true" : "false", children: [
          base === null ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("base.none") }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("base.label") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { className: "dsf-mono", children: base }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t(overview.baseSource === "config" ? "base.config" : "base.browser") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-base-summary", "data-soon": nextExpiry !== void 0 && isSoon(nextExpiry) ? "true" : "false", children: active.length === 0 ? t("head.none") : `${t("head.active", { count: active.length })}\uFF0C${t("head.next", { left: formatLeft(nextExpiry ?? "", t) })}` })
        ] }) : null,
        loadError !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: loadError }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-cards", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsf-card", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "download", tone: "blue" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-card-title", children: t("share.title") }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dsf-card-sub", children: t("share.sub") })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "dsf-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-label", children: t("share.path") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "input",
                {
                  className: "dsf-input",
                  value: path,
                  placeholder: "/srv/project/out/report.zip",
                  onChange: (event) => setPath(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === "Enter" && !busy) void onShare();
                  }
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("share.path.hint") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Chips, { label: t("share.ttl"), value: shareTtl, options: ttlChoices(DOWNLOAD_TTLS), onChange: setShareTtl }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              Chips,
              {
                label: t("share.limit"),
                value: shareLimit,
                options: LIMITS.map((value) => ({ value, label: t(value === 0 ? "share.limit.none" : value === 1 ? "share.limit.one" : "share.limit.five") })),
                onChange: setShareLimit
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-lg", "data-primary": "true", disabled: busy, onClick: () => {
              void onShare();
            }, children: t("share.submit") }),
            shareError !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: shareError }) : null,
            shareResult !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CreatedBox, { created: shareResult.created, copied: shareResult.copied, t, onPlay: openPreview }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsf-card", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "upload", tone: "green" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-card-title", children: t("receive.title") }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dsf-card-sub", children: t("receive.sub") })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "dsf-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-label", children: t("receive.dir") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "dsf-input", value: dir, placeholder: overview?.defaults.inboxDir ?? "", onChange: (event) => setDir(event.target.value) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("receive.dir.hint", { inbox: overview?.defaults.inboxDir ?? "" }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(DropZone, { t, state: drop, onFiles: (files) => {
              void onDropFiles(files);
            }, onReset: () => setDrop(void 0) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Chips, { label: t("share.ttl"), value: uploadTtl, options: ttlChoices(UPLOAD_TTLS), onChange: setUploadTtl }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              Chips,
              {
                label: t("receive.size"),
                value: uploadMb,
                options: UPLOAD_SIZES.map((value) => ({ value, label: value >= 1024 ? `${value / 1024} GB` : `${value} MB` })),
                onChange: setUploadMb
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-lg", "data-primary": "true", disabled: busy, onClick: () => {
              void onReceive();
            }, children: t("receive.submit") }),
            uploadError !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: uploadError }) : null,
            uploadResult !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CreatedBox, { created: uploadResult.created, copied: uploadResult.copied, t }) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsf-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-section-title", children: t("preview.title") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dsf-section-sub", children: t("preview.sub") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: () => openFolder(folder?.dir), children: t("preview.browse") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", disabled: recentBusy, onClick: loadRecent, children: recentBusy ? t("preview.loading") : t("preview.refresh") })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-preview-bar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                className: "dsf-input",
                value: previewPath,
                placeholder: t("preview.placeholder"),
                onChange: (event) => setPreviewPath(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === "Enter") playTyped();
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn", "data-primary": "true", disabled: previewPath.trim() === "", onClick: playTyped, children: t("preview.show") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("preview.hint") }),
          previewError !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-error", children: previewError }) : null,
          folder !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-folder", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-folder-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: () => openFolder(parentOf(folder.dir)), children: t("preview.up") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-mono dsf-folder-path", children: folder.dir }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareButton, { state: quick[folder.dir], t, label: t("preview.shareFolder"), onShare: () => quickShare(folder.dir) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: () => setFolder(void 0), children: t("preview.closeFolder") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareResult, { state: quick[folder.dir], t }),
            folder.entries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "dir", tone: "gray" }),
              t("preview.emptyFolder")
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-media-list", children: folder.entries.map((entry) => entry.dir ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(FolderRow, { entry, t, onOpen: openFolder, quick: quick[entry.path], onShare: quickShare }, entry.path) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(MediaCard, { entry, t, onPlay: openEntry, quick: quick[entry.path], onShare: quickShare }, entry.path)) })
          ] }) : null,
          recent.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "video", tone: "gray" }),
            t("preview.empty")
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-media-list", children: recent.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(MediaCard, { entry, t, onPlay: openEntry, quick: quick[entry.path], onShare: quickShare }, entry.path)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsf-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-section-title", children: t("list.title") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-segmented", role: "tablist", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", role: "tab", className: "dsf-segment", "data-on": filter === "active" ? "true" : "false", onClick: () => setFilter("active"), children: [
                t("list.active"),
                " ",
                active.length
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", role: "tab", className: "dsf-segment", "data-on": filter === "all" ? "true" : "false", onClick: () => setFilter("all"), children: [
                t("list.all"),
                " ",
                allLinks.length
              ] })
            ] })
          ] }),
          links.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "link", tone: "gray" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("list.empty") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-hint", children: t("list.emptyHint") })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-list", children: links.map((link) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            LinkRow,
            {
              link,
              url: urls[link.id],
              t,
              revoking: revoking === link.id,
              onRevoke,
              onPlay: openPreview,
              quick: quick[link.path],
              onReshare: quickShare
            },
            link.id
          )) })
        ] }),
        overview !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsf-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "dsf-section-title", children: t("roots.title") }),
          overview.roots.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "dir", tone: "gray" }),
            t("roots.none")
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-roots", children: overview.roots.map((root) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-root", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GlyphTile, { name: "dir", tone: "blue" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-mono", children: root })
          ] }, root)) })
        ] }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(PreviewPane, { item: pane, t, onClose: () => setPane(void 0), onShare: shareFromPane })
    ] }),
    notice !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-toast", role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "check", size: 16 }),
      notice
    ] }) : null
  ] });
}
function parentOf(dir) {
  const trimmed = dir.replace(/[\\/]+$/, "");
  const cut = trimmed.lastIndexOf("/");
  return cut <= 0 ? trimmed : trimmed.slice(0, cut);
}
function LinkRow({ link, url, t, revoking, onRevoke, onPlay, quick, onReshare }) {
  const ended = link.state !== "active";
  const soon = !ended && isSoon(link.expiresAt);
  const usage = link.kind === "download" ? link.maxDownloads !== null && link.maxDownloads !== void 0 ? t("list.downloadsOf", { count: link.downloads ?? 0, max: link.maxDownloads }) : t("list.downloads", { count: link.downloads ?? 0 }) : t("list.received", { count: link.files?.length ?? 0, max: link.maxFiles ?? 0, size: formatBytes(link.receivedBytes ?? 0) });
  const reshare = !ended && url === void 0 && link.kind === "download";
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item", "data-ended": ended ? "true" : "false", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      GlyphTile,
      {
        name: link.dir === true ? "dir" : link.kind === "download" ? "download" : "inbox",
        tone: ended ? "gray" : link.kind === "download" ? "blue" : "green",
        label: t(link.kind === "download" ? "list.kind.download" : "list.kind.upload")
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-item-name", title: link.path, children: [
        link.name,
        link.size !== void 0 ? ` \xB7 ${formatBytes(link.size)}` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-item-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-state", "data-state": link.state, children: t(`list.state.${link.state}`) }),
        ended ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("list.ended", { time: formatTime(link.revokedAt ?? link.expiresAt) }) }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsf-left", "data-soon": soon ? "true" : "false", title: t("list.expires", { time: formatTime(link.expiresAt) }), children: formatLeft(link.expiresAt, t) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: usage }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t(link.by === "page" ? "list.by.page" : "list.by.agent") }),
        link.dir === true ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("list.folder", { count: link.fileCount ?? 0 }) }) : null,
        link.note !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: link.note }) : null
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsf-item-actions", children: [
      !ended && url !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CopyButton, { text: url, t, label: t("list.copy") }) : null,
      reshare ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { title: t("list.noUrl"), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareButton, { state: quick, t, label: t("list.reshare"), onShare: () => onReshare(link.path) }) }) : null,
      link.dir !== true ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: () => onPlay(link.path, link.name), children: t("preview.show") }) : null,
      !ended ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", "data-danger": "true", disabled: revoking, onClick: () => {
        void onRevoke(link);
      }, children: t("list.revoke") }) : null
    ] }),
    reshare ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuickShareResult, { state: quick, t }) : null,
    link.kind === "upload" && (link.files?.length ?? 0) > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsf-files", children: link.files?.map((file) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-file-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsf-mono", children: [
        file.name,
        " \xB7 ",
        formatBytes(file.size)
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dsf-btn dsf-btn-sm", onClick: () => onPlay(joinPath(link.path, file.name), file.name), children: t("preview.show") })
    ] }, `${file.name}-${file.at}`)) }) : null
  ] });
}

// src/client/locales.ts
var NS = "fileshare";
var zh = {
  "page.nav": "\u6587\u4EF6\u4E2D\u8F6C",
  "page.title": "\u6587\u4EF6\u4E2D\u8F6C",
  "page.subtitle": "\u7ED9\u6587\u4EF6\u751F\u6210\u4E34\u65F6\u4E0B\u8F7D\u3001\u4E0A\u4F20\u94FE\u63A5\uFF0C\u4E0D\u7528\u518D scp\u3002\u94FE\u63A5\u5C31\u662F\u51ED\u8BC1\uFF0C\u8FC7\u671F\u6216\u64A4\u9500\u540E\u7ACB\u523B\u5931\u6548\u3002",
  "page.refresh": "\u5237\u65B0",
  "base.label": "\u94FE\u63A5\u5730\u5740",
  "base.config": "\u6765\u81EA\u914D\u7F6E",
  "base.browser": "\u6765\u81EA\u4F60\u8BBF\u95EE DSH \u7684\u5730\u5740",
  "base.none": "\u8FD8\u4E0D\u77E5\u9053\u5BF9\u5916\u5730\u5740\uFF0C\u94FE\u63A5\u53EA\u80FD\u7ED9\u51FA\u8DEF\u5F84\u3002\u5728 dsh-fileshare \u914D\u7F6E\u91CC\u8BBE publicBaseUrl\uFF0C\u6216\u4ECE\u5BF9\u5916\u57DF\u540D\u6253\u5F00\u4E00\u6B21 DSH\u3002",
  "share.title": "\u5206\u4EAB\u6587\u4EF6",
  "share.sub": "\u751F\u6210\u4E0B\u8F7D\u94FE\u63A5\uFF0C\u6D4F\u89C8\u5668\u6216 curl \u90FD\u80FD\u76F4\u63A5\u4E0B\u3002\u586B\u6587\u4EF6\u5939\u5C31\u6253\u5305\u6210 zip \u4E0B\u8F7D\u3002",
  "share.path": "\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u8DEF\u5F84",
  "share.path.hint": "\u7EDD\u5BF9\u8DEF\u5F84\uFF0C\u8981\u5728\u5141\u8BB8\u7684\u6587\u4EF6\u5939\u91CC\uFF1B\u6587\u4EF6\u5939\u4E0B\u8F7D\u65F6\u73B0\u6253\u5305\u6210 zip\uFF08\u8DF3\u8FC7 node_modules\u3001.git\u3001\u8F6F\u94FE\u63A5\u548C\u654F\u611F\u6587\u4EF6\uFF09",
  "share.ttl": "\u6709\u6548\u671F",
  "share.limit": "\u6B21\u6570",
  "share.limit.none": "\u4E0D\u9650",
  "share.limit.one": "1 \u6B21",
  "share.limit.five": "5 \u6B21",
  "share.submit": "\u751F\u6210\u4E0B\u8F7D\u94FE\u63A5",
  "receive.title": "\u6536\u6587\u4EF6",
  "receive.sub": "\u751F\u6210\u4E0A\u4F20\u94FE\u63A5\uFF0C\u5BF9\u65B9\u62D6\u8FDB\u7F51\u9875\u6216 curl -T \u5C31\u80FD\u4F20\u4E0A\u6765\u3002",
  "receive.dir": "\u653E\u5230",
  "receive.dir.hint": "\u7559\u7A7A\u5C31\u653E\u8FDB\u6536\u4EF6\u7BB1 {inbox}",
  "receive.size": "\u5BB9\u91CF",
  "receive.submit": "\u751F\u6210\u4E0A\u4F20\u94FE\u63A5",
  "ttl.15": "15 \u5206\u949F",
  "ttl.30": "30 \u5206\u949F",
  "ttl.60": "1 \u5C0F\u65F6",
  "ttl.120": "2 \u5C0F\u65F6",
  "ttl.1440": "1 \u5929",
  "ttl.10080": "7 \u5929",
  "created.title": "\u94FE\u63A5\u5DF2\u751F\u6210",
  "created.once": "\u5B8C\u6574\u94FE\u63A5\u53EA\u663E\u793A\u8FD9\u4E00\u6B21\uFF0C\u5173\u6389\u9875\u9762\u540E\u5217\u8868\u91CC\u4E0D\u4F1A\u518D\u663E\u793A\u3002",
  "created.copy": "\u590D\u5236",
  "created.copied": "\u5DF2\u590D\u5236",
  "created.open": "\u6253\u5F00",
  "created.pathOnly": "\u8FD8\u4E0D\u77E5\u9053\u5BF9\u5916\u5730\u5740\uFF0C\u53EA\u80FD\u7ED9\u51FA\u8DEF\u5F84\uFF1A",
  "created.folder": "\u6587\u4EF6\u5939\u6253\u5305\u6210 zip\uFF0C\u5171 {count} \u4E2A\u6587\u4EF6\uFF0C\u4E0B\u8F7D\u65F6\u73B0\u6253\u5305\u3002",
  "roots.title": "\u5141\u8BB8\u7684\u6587\u4EF6\u5939",
  "roots.none": "\u8FD8\u6CA1\u6709\u5141\u8BB8\u7684\u6587\u4EF6\u5939\u3002\u5728\u914D\u7F6E roots \u91CC\u52A0\uFF0C\u6216\u8BA9 agent \u5728\u5B83\u7684\u5DE5\u4F5C\u76EE\u5F55\u91CC\u5206\u4EAB\u4E00\u6B21\u3002",
  "list.title": "\u94FE\u63A5",
  "list.active": "\u6709\u6548",
  "list.all": "\u5168\u90E8",
  "list.empty": "\u8FD8\u6CA1\u6709\u94FE\u63A5\u3002",
  "list.revoke": "\u64A4\u9500",
  "list.copy": "\u590D\u5236\u94FE\u63A5",
  "list.kind.download": "\u4E0B\u8F7D",
  "list.kind.upload": "\u4E0A\u4F20",
  "list.state.active": "\u6709\u6548",
  "list.state.expired": "\u5DF2\u8FC7\u671F",
  "list.state.revoked": "\u5DF2\u64A4\u9500",
  "list.state.used-up": "\u5DF2\u7528\u5B8C",
  "list.expires": "{time} \u5230\u671F",
  "list.ended": "{time} \u7ED3\u675F",
  "list.downloads": "\u4E0B\u8F7D {count} \u6B21",
  "list.downloadsOf": "\u4E0B\u8F7D {count}/{max} \u6B21",
  "list.received": "\u6536\u5230 {count}/{max} \u4E2A \xB7 {size}",
  "list.by.agent": "agent \u751F\u6210",
  "list.by.page": "\u9875\u9762\u751F\u6210",
  "list.folder": "\u6587\u4EF6\u5939 \xB7 {count} \u4E2A\u6587\u4EF6",
  "preview.title": "\u9009\u62E9\u6587\u4EF6",
  "preview.sub": "\u5DE6\u4FA7\u9009\u6587\u4EF6\uFF0C\u70B9\u300C\u5C55\u793A\u300D\u540E\u5728\u53F3\u4FA7\u9884\u89C8\u533A\u52A0\u8F7D\uFF1B\u89C6\u9891\u3001\u97F3\u9891\u3001\u56FE\u7247\u3001\u6587\u672C\u90FD\u652F\u6301\uFF0C\u5185\u5BB9\u53D8\u5316\u4F1A\u81EA\u52A8\u66F4\u65B0\u3002",
  "preview.placeholder": "\u4E5F\u53EF\u4EE5\u76F4\u63A5\u7C98\u8D34\u8DEF\u5F84\uFF0C\u4F8B\u5982 /opt/dsh-warroom/.dsh-artifacts/xxx/motion/v3-motion-01-editorial-hook.mp4",
  "preview.hint": "\u53EA\u80FD\u64AD\u653E\u5141\u8BB8\u7684\u6587\u4EF6\u5939\u91CC\u7684\u6587\u4EF6\uFF1B\u652F\u6301\u62D6\u52A8\u8FDB\u5EA6\u6761\uFF08Range \u8BF7\u6C42\uFF09\u3002",
  "preview.play": "\u64AD\u653E",
  "preview.show": "\u5C55\u793A",
  "pane.title": "\u9884\u89C8",
  "pane.empty": "\u9009\u62E9\u6587\u4EF6\u540E\u70B9\u300C\u5C55\u793A\u300D",
  "pane.emptyHint": "\u4E0D\u70B9\u300C\u5C55\u793A\u300D\u4E0D\u4F1A\u52A0\u8F7D\u4EFB\u4F55\u6587\u4EF6\u5185\u5BB9\uFF0C\u5927\u6587\u4EF6\u4E5F\u4E0D\u4F1A\u5361\u9875\u9762\u3002",
  "pane.stop": "\u505C\u6B62",
  "pane.share": "\u751F\u6210\u5206\u4EAB\u94FE\u63A5",
  "pane.sharing": "\u751F\u6210\u4E2D\u2026",
  "pane.binary": "\u8FD9\u4E2A\u683C\u5F0F\u4E0D\u652F\u6301\u5728\u7EBF\u9884\u89C8\uFF0C\u70B9\u4E0A\u65B9\u300C\u65B0\u7A97\u53E3\u6253\u5F00\u300D\u4E0B\u8F7D\u540E\u67E5\u770B\u3002",
  "pane.live": "\u6BCF 5 \u79D2\u81EA\u52A8\u68C0\u67E5\u6587\u4EF6\u53D8\u5316\uFF0C\u66F4\u65B0\u6216\u91CD\u65B0\u4E0A\u4F20\u540E\u65E0\u9700\u5237\u65B0\u9875\u9762\u3002",
  "pane.truncated": "\u6587\u4EF6\u8F83\u5927\uFF0C\u5DF2\u622A\u65AD\uFF1A\u4EC5\u663E\u793A\u524D {size} / \u524D {lines} \u884C\u3002",
  "preview.browse": "\u6D4F\u89C8\u6587\u4EF6\u5939",
  "preview.refresh": "\u5237\u65B0\u5217\u8868",
  "preview.loading": "\u8BFB\u53D6\u4E2D\u2026",
  "preview.empty": "\u5141\u8BB8\u7684\u6587\u4EF6\u5939\u91CC\u8FD8\u6CA1\u6709\u627E\u5230\u89C6\u9891\u3001\u97F3\u9891\u6216\u56FE\u7247\u3002",
  "preview.emptyFolder": "\u8FD9\u4E2A\u6587\u4EF6\u5939\u91CC\u6CA1\u6709\u53EF\u9884\u89C8\u7684\u6587\u4EF6\u3002",
  "preview.up": "\u4E0A\u4E00\u7EA7",
  "preview.closeFolder": "\u6536\u8D77",
  "preview.shareFolder": "\u6253\u5305\u5206\u4EAB\u6B64\u6587\u4EF6\u5939",
  "preview.kind.video": "\u89C6\u9891",
  "preview.kind.audio": "\u97F3\u9891",
  "preview.kind.image": "\u56FE\u7247",
  "preview.kind.text": "\u6587\u672C",
  "preview.kind.dir": "\u6587\u4EF6\u5939",
  "player.open": "\u65B0\u7A97\u53E3\u6253\u5F00",
  "player.close": "\u5173\u95ED",
  "player.failed": "\u65E0\u6CD5\u64AD\u653E\uFF1A\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u8FD9\u4E2A\u683C\u5F0F\uFF0C\u6216\u6587\u4EF6\u5DF2\u88AB\u79FB\u8D70\u3002",
  "player.failedStatus": "\u65E0\u6CD5\u64AD\u653E\uFF1A\u670D\u52A1\u5668\u8FD4\u56DE {status}\u3002",
  "created.autoCopied": "\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF0C\u76F4\u63A5\u7C98\u8D34\u5C31\u884C\u3002",
  "created.copyFailed": "\u6D4F\u89C8\u5668\u6CA1\u5141\u8BB8\u81EA\u52A8\u590D\u5236\uFF0C\u70B9\u300C\u590D\u5236\u300D\u3002",
  "drop.title": "\u76F4\u63A5\u4F20\u5230\u670D\u52A1\u5668",
  "drop.hint": "\u62D6\u6587\u4EF6\u5230\u8FD9\u91CC\uFF0C\u6216\u70B9\u4E00\u4E0B\u9009\u6587\u4EF6\u3002\u4F20\u5B8C\u4F1A\u81EA\u52A8\u5173\u6389\u8FD9\u6B21\u7528\u7684\u4E34\u65F6\u94FE\u63A5\u3002",
  "drop.active": "\u677E\u624B\u5F00\u59CB\u4E0A\u4F20",
  "drop.uploading": "\u6B63\u5728\u4E0A\u4F20 {done}/{total}",
  "drop.done": "{count} \u4E2A\u6587\u4EF6\u5DF2\u5B58\u5230 {dir}",
  "drop.failed": "{name} \u6CA1\u4F20\u4E0A\uFF1A{message}",
  "drop.again": "\u518D\u4F20\u4E00\u6279",
  "row.share": "\u5206\u4EAB",
  "row.sharing": "\u751F\u6210\u4E2D\u2026",
  "row.shared": "\u94FE\u63A5\u5DF2\u590D\u5236",
  "row.shareFailed": "\u6CA1\u5206\u4EAB\u6210\uFF1A{message}",
  "head.active": "{count} \u4E2A\u94FE\u63A5\u6709\u6548",
  "head.next": "\u6700\u65E9\u7684{left}",
  "head.none": "\u73B0\u5728\u6CA1\u6709\u6709\u6548\u94FE\u63A5",
  "left.now": "\u9A6C\u4E0A\u5931\u6548",
  "left.min": "{n} \u5206\u949F\u540E\u5931\u6548",
  "left.hour": "{n} \u5C0F\u65F6\u540E\u5931\u6548",
  "left.day": "{n} \u5929\u540E\u5931\u6548",
  "list.reshare": "\u91CD\u65B0\u5206\u4EAB",
  "list.noUrl": "agent \u751F\u6210\u7684\u94FE\u63A5\u5B8C\u6574\u5730\u5740\u53EA\u5728 agent \u90A3\u91CC\uFF0C\u8981\u590D\u5236\u5C31\u70B9\u300C\u91CD\u65B0\u5206\u4EAB\u300D\u751F\u6210\u4E00\u4E2A\u65B0\u7684\u3002",
  "list.emptyHint": "\u5728\u4E0A\u9762\u586B\u8DEF\u5F84\u5206\u4EAB\uFF0C\u6216\u5728\u6587\u4EF6\u5217\u8868\u91CC\u70B9\u300C\u5206\u4EAB\u300D\u3002",
  "list.revoked": "\u5DF2\u64A4\u9500 {name}",
  "err.outside": "\u8FD9\u4E2A\u8DEF\u5F84\u4E0D\u5728\u5141\u8BB8\u7684\u6587\u4EF6\u5939\u91CC\u3002\u5141\u8BB8\u7684\u6709\uFF1A{roots}",
  "err.notFound": "\u627E\u4E0D\u5230\u8FD9\u4E2A\u6587\u4EF6\u6216\u6587\u4EF6\u5939\uFF0C\u68C0\u67E5\u4E00\u4E0B\u8DEF\u5F84\u3002",
  "err.deny": "\u8FD9\u4E2A\u6587\u4EF6\u5728\u7981\u6B62\u5206\u4EAB\u7684\u540D\u5355\u91CC\uFF08\u6BD4\u5982 .env\u3001\u5BC6\u94A5\u6587\u4EF6\uFF09\u3002",
  "err.tooMany": "\u6709\u6548\u94FE\u63A5\u592A\u591A\u4E86\uFF0C\u5148\u5728\u4E0B\u65B9\u64A4\u9500\u51E0\u4E2A\u4E0D\u7528\u7684\u3002",
  "err.tooBig": "\u6587\u4EF6\u5939\u592A\u5927\u6216\u6587\u4EF6\u592A\u591A\uFF0C\u5148\u6253\u5305\u518D\u5206\u4EAB\u3002",
  "err.empty": "\u5148\u586B\u4E00\u4E2A\u8DEF\u5F84\u3002",
  "err.relative": "\u8981\u586B\u7EDD\u5BF9\u8DEF\u5F84\uFF0C\u4EE5 / \u5F00\u5934\u3002",
  "err.network": "\u8FDE\u4E0D\u4E0A DSH\uFF0C\u68C0\u67E5\u7F51\u7EDC\u540E\u5237\u65B0\u9875\u9762\u3002",
  "err.login": "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u5237\u65B0\u9875\u9762\u91CD\u65B0\u767B\u5F55\u3002",
  "err.capacity": "\u8D85\u51FA\u5BB9\u91CF\uFF1A{message}",
  "error.load": "\u8BFB\u53D6\u5931\u8D25\uFF1A{message}",
  "error.action": "\u64CD\u4F5C\u5931\u8D25\uFF1A{message}"
};
var en = {
  "page.nav": "File drop",
  "page.title": "File drop",
  "page.subtitle": "Temporary download and upload links, instead of scp. The link is the credential; it stops working when it expires or is revoked.",
  "page.refresh": "Refresh",
  "base.label": "Link address",
  "base.config": "from config",
  "base.browser": "from the address you use for DSH",
  "base.none": "No public address yet, so links are paths only. Set publicBaseUrl in the dsh-fileshare config, or open DSH once through its public address.",
  "share.title": "Share a file",
  "share.sub": "A download link for a browser or curl. A folder downloads as a zip.",
  "share.path": "File or folder path",
  "share.path.hint": "Absolute path inside an allowed folder; a folder is zipped when downloaded (node_modules, .git, symlinks and secrets left out)",
  "share.ttl": "Lifetime",
  "share.limit": "Downloads",
  "share.limit.none": "Unlimited",
  "share.limit.one": "Once",
  "share.limit.five": "5 times",
  "share.submit": "Create download link",
  "receive.title": "Receive files",
  "receive.sub": "An upload link: drop files on the page, or curl -T.",
  "receive.dir": "Into",
  "receive.dir.hint": "Empty: the inbox {inbox}",
  "receive.size": "Capacity",
  "receive.submit": "Create upload link",
  "ttl.15": "15 min",
  "ttl.30": "30 min",
  "ttl.60": "1 hour",
  "ttl.120": "2 hours",
  "ttl.1440": "1 day",
  "ttl.10080": "7 days",
  "created.title": "Link created",
  "created.once": "The full link is shown only now; the list will not show it again.",
  "created.copy": "Copy",
  "created.copied": "Copied",
  "created.open": "Open",
  "created.pathOnly": "No public address yet, so only the path:",
  "created.folder": "The folder is zipped when downloaded: {count} files.",
  "roots.title": "Allowed folders",
  "roots.none": "No allowed folders yet. Add roots in the config, or let an agent share once from its working directory.",
  "list.title": "Links",
  "list.active": "Active",
  "list.all": "All",
  "list.empty": "No links yet.",
  "list.revoke": "Revoke",
  "list.copy": "Copy link",
  "list.kind.download": "Download",
  "list.kind.upload": "Upload",
  "list.state.active": "Active",
  "list.state.expired": "Expired",
  "list.state.revoked": "Revoked",
  "list.state.used-up": "Used up",
  "list.expires": "expires {time}",
  "list.ended": "ended {time}",
  "list.downloads": "{count} downloads",
  "list.downloadsOf": "{count}/{max} downloads",
  "list.received": "{count}/{max} files \xB7 {size}",
  "list.by.agent": "by an agent",
  "list.by.page": "from this page",
  "list.folder": "folder \xB7 {count} files",
  "preview.title": "Pick a file",
  "preview.sub": 'Choose on the left, press "Show" to load the preview pane on demand: video, audio, pictures and text, kept live.',
  "preview.placeholder": "Or paste a path, e.g. /opt/dsh-warroom/.dsh-artifacts/xxx/motion/v3-motion-01-editorial-hook.mp4",
  "preview.hint": "Only files inside allowed folders; seeking works (Range requests).",
  "preview.play": "Play",
  "preview.show": "Show",
  "pane.title": "Preview",
  "pane.empty": 'Pick a file, then press "Show"',
  "pane.emptyHint": 'Nothing loads until you press "Show"; big files will not stall the page.',
  "pane.stop": "Stop",
  "pane.share": "Create share link",
  "pane.sharing": "Creating\u2026",
  "pane.binary": 'This format cannot be previewed online. Use "Open in a new tab" above to download it.',
  "pane.live": "Checked every 5 seconds; changes and re-updates appear without refreshing.",
  "pane.truncated": "Large file, truncated: only the first {size} / first {lines} lines are shown.",
  "preview.browse": "Browse folders",
  "preview.refresh": "Refresh list",
  "preview.loading": "Loading\u2026",
  "preview.empty": "No video, audio or picture found in the allowed folders yet.",
  "preview.emptyFolder": "Nothing previewable in this folder.",
  "preview.up": "Up",
  "preview.closeFolder": "Close",
  "preview.shareFolder": "Share this folder as a zip",
  "preview.kind.video": "Video",
  "preview.kind.audio": "Audio",
  "preview.kind.image": "Image",
  "preview.kind.text": "Text",
  "preview.kind.dir": "Folder",
  "player.open": "Open in a new tab",
  "player.close": "Close",
  "player.failed": "Cannot play: the browser does not support this format, or the file moved.",
  "player.failedStatus": "Cannot play: the server answered {status}.",
  "created.autoCopied": "Copied to the clipboard; just paste it.",
  "created.copyFailed": 'The browser blocked auto copy; press "Copy".',
  "drop.title": "Upload to the server",
  "drop.hint": "Drop files here, or click to pick. The temporary link used for this is closed afterwards.",
  "drop.active": "Release to upload",
  "drop.uploading": "Uploading {done}/{total}",
  "drop.done": "{count} file(s) saved to {dir}",
  "drop.failed": "{name} failed: {message}",
  "drop.again": "Upload more",
  "row.share": "Share",
  "row.sharing": "Creating\u2026",
  "row.shared": "Link copied",
  "row.shareFailed": "Could not share: {message}",
  "head.active": "{count} active link(s)",
  "head.next": "the first one {left}",
  "head.none": "No active links",
  "left.now": "expires now",
  "left.min": "expires in {n} min",
  "left.hour": "expires in {n} h",
  "left.day": "expires in {n} d",
  "list.reshare": "Share again",
  "list.noUrl": 'Only the agent has the full address of links it made; use "Share again" for a new one you can copy.',
  "list.emptyHint": 'Share a path above, or press "Share" on a file below.',
  "list.revoked": "Revoked {name}",
  "err.outside": "That path is outside the allowed folders: {roots}",
  "err.notFound": "No such file or folder; check the path.",
  "err.deny": "That file is on the never-share list (like .env or keys).",
  "err.tooMany": "Too many active links; revoke some below first.",
  "err.tooBig": "The folder is too big or has too many files; pack it first.",
  "err.empty": "Enter a path first.",
  "err.relative": "Use an absolute path starting with /.",
  "err.network": "Cannot reach DSH; check the network and refresh.",
  "err.login": "Your login expired; refresh the page to sign in again.",
  "err.capacity": "Over capacity: {message}",
  "error.load": "Could not load: {message}",
  "error.action": "Failed: {message}"
};
var DICTIONARIES = { zh: { ...zh }, en: { ...en } };

// src/client/styles.ts
var STYLE_KEY = "dsh-client-ui-fileshare/page.css";
var FILESHARE_CSS = `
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
`;
function installStyles() {
  if (typeof document === "undefined") return;
  const selector = `style[data-plugin-css=${JSON.stringify(STYLE_KEY)}]`;
  if (document.querySelector(selector) !== null) return;
  const tag = document.createElement("style");
  tag.dataset["plugin"] = "dsh-client-ui-fileshare";
  tag.dataset["pluginCss"] = STYLE_KEY;
  tag.textContent = FILESHARE_CSS;
  document.head.appendChild(tag);
}

// src/client/index.ts
var PANEL_ID = "fileshare/page";
var inject = ["slots", "locale"];
function apply(ctx) {
  installStyles();
  ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), "client-ui-fileshare: dictionaries");
  const t = ctx.locale.bind(NS);
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID,
    locale: NS,
    inject: () => ({ t })
  }, FilesharePage));
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: -24,
    locale: NS,
    label: () => t("page.nav")
  }, FileshareIcon));
  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      hello().catch(() => void 0);
    }, 1500);
  }
}

return module.exports}});
