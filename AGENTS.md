# AGENTS.md · dsh-warroom 代码规范与仓库约定

本文件面向所有在本仓库工作的 AI Agent 与开发者，规定**目录边界、测试位置、编码规范、构建测试流程、纯代码上传红线与仓库体积红线**。所有改动必须严格遵守，防止产生多余目录、非代码垃圾文件或破坏既有结构。

---

## 1. 仓库定位与目录结构约束（严禁随意新建文件夹）

`dsh-warroom` 是 **纯代码仓库**，只承载 DeepSeek Harness（DSH）的 7 个插件源码与必要配置：
`dsh-router-b`、`dsh-token-stats`、`dsh-egress`、`dsh-vpn`、`dsh-secrets`、`dsh-agent-hub`、`dsh-fileshare`。

### 1.1 顶层目录边界
- 仓库根目录只跟踪：`plugins/`、`AGENTS.md`、`README.md`、`.gitignore`。
- **严禁在仓库根目录新建任何新文件夹**（如 `tests/`、`test/`、`src/`、`utils/`、`common/`、`shared/`、`scripts/`、`docs/`、`tmp/`、`demo/`、`examples/`、`scratch/` 等）。所有代码必须落入 `plugins/<插件名>/` 下对应的既有位置。

### 1.2 单个插件的标准目录结构
每个插件遵循统一的三段式结构（bundle + host + client-ui），**不要随意发明新目录**（如 `helpers/`、`misc/`、`__tests__/`、`spec/`、`old/`、`bak/`、`drafts/`）：

```text
plugins/dsh-<name>/
├── package.json                # bundle 元数据（"type": "module"）
├── index.js                    # bundle 入口
├── cordis.patch.yml            # Cordis 配置补丁
├── icon.svg                    # 插件图标（仓库内唯一允许提交的 .svg）
├── README.md                   # 插件文档
├── locale/                     # 国际化文案：en.json / zh.json
├── scripts/                    # 构建、安装及配套脚本（build.mjs / install.mjs / *.py）
│   └── tests/                  # Python 脚本测试（仅 scripts/ 含 Python 代码时放此目录）
├── docs/                       # 已有插件设计文档（只放纯文本 .md，禁止新增截图）
└── packages/
    ├── host-<name>/            # 后端 / Host 插件逻辑
    │   ├── src/                # TS 源码（仅 TS host 包：host-router / host-egress / host-vpn）
    │   ├── lib/                # 编译输出 .js（仅 TS host 包，严禁手改或提交 *.map）
    │   ├── index.js & *.js     # 纯 ESM 源码（host-agent-hub / host-fileshare / host-secrets / host-token-stats）
    │   └── tests/              # Host 单元测试（*.test.mjs + helpers.mjs）
    └── client-ui-<name>/       # 前端 React + TypeScript UI
        ├── src/client/         # 前端组件与状态逻辑（*.tsx / *.ts）
        ├── src/shims/          # 类型声明垫片（*.d.ts）
        ├── lib/                # 构建产物（client.js / index.js，profile 直接加载）
        ├── scripts/            # 前端构建脚本（build-client.mjs 等）
        └── tests/              # 前端纯逻辑单测（*.test.mjs）
```

### 1.3 防止文件蔓延的硬规则
- **先找既有位置，再决定是否新增文件**：优先在已有模块中扩展；确需新增文件时，必须放进上表对应目录。
- **禁止随手创建文档/备忘文件**：未经用户明确要求，不要新建 `NOTES.md`、`SUMMARY.md`、`PLAN.md`、`REPORT.md` 等说明文档；需要补充说明时直接更新对应插件的 `README.md` 或已有 `docs/*.md`。
- **禁止遗留临时调试文件**：临时验证脚本、复现脚本、抓取数据、日志跑完立刻删除，绝不留在仓库内，更不许提交。
- **禁止保留备份副本**：修改文件靠 Git 追踪，禁止在目录内留 `*.bak`、`*.bak-*`、`*.old`、`*.orig` 或 `.ui-backup/`。

---

## 2. 测试放置与编写规范

### 2.1 测试必须放在哪里（严格对齐既有目录）
| 代码类型 | 测试放置路径 | 文件命名 | 运行命令 |
|---|---|---|---|
| **Host 后端（JS / TS）** | `plugins/<插件>/packages/host-<name>/tests/`<br>（特例：`host-token-stats` 沿用既有 `test/`，**禁止在同一包内同时建 `test/` 和 `tests/`**） | `<模块名>.test.mjs` | `node --test tests/*.test.mjs` |
| **Client UI 纯逻辑** | `plugins/<插件>/packages/client-ui-<name>/tests/` | `<模块名>.test.mjs` | `node --test tests/*.test.mjs` |
| **Python 脚本（worker 等）** | `plugins/dsh-agent-hub/scripts/tests/` | `test_<模块名>.py` | `pytest plugins/dsh-agent-hub/scripts/tests` |
| **测试夹具 / 辅助函数** | 同级 `tests/helpers.mjs` 或 `tests/fixtures/` | `helpers.mjs` / `fake-*.mjs` | — |

### 2.2 测试纪律
- **禁止**在 `src/` 下散落 `*.test.ts` / `*.spec.ts`，**禁止**新建 `__tests__/` 或根目录 `tests/`。
- **测试框架锁定**：Node 侧统一使用内置 **`node:test` + `node:assert/strict`**（`node --test`），**禁止**引入 Jest、Vitest、Mocha 等第三方测试框架；Python 侧使用 `pytest` / 标准库 `unittest`。
- **测试自包含**：测试必须使用临时目录（`os.tmpdir()` / `tmp_path`）与内存/本地 mock，不得依赖真实 `~/.dsh` 运行态、外网或真实密钥，结束后清理临时文件。
- **必跑回归**：修改逻辑或修复 Bug 后，必须在对应包的 `tests/` 中补充/更新测试，并运行该包全部测试确认通过。

---

## 3. 编码与构建规范

### 3.1 语言与模块风格
- **ESM 优先**：所有插件与子包均为 `"type": "module"`（Node >= 22，DSH 运行基线 Node >= 24.9），统一使用 `import`/`export` 与 `node:` 内置模块前缀（如 `node:fs`、`node:path`、`node:test`）。
- **遵循各包既有实现方式**：
  - 纯 JS 的 host 包（`host-agent-hub`、`host-fileshare`、`host-secrets`、`host-token-stats`）：继续直接写简洁的 ESM `.js`，不要私自改成 TypeScript 或新增构建层。
  - TypeScript 的 host 包（`host-router`、`host-egress`、`host-vpn`）：只修改 `src/*.ts`，改完通过包内构建脚本输出 `lib/`，**禁止直接手改 `lib/*.js`**。
  - Client UI 包（`client-ui-*`）：源码写在 `src/client/`（React + TS），改完必须运行构建脚本更新 `lib/client.js`；有 `typecheck` 脚本的包必须通过 `tsc --noEmit`。
- **最小依赖原则**：尽量使用 Node / Python 标准库，不要随意新增第三方 npm / pip 依赖。

### 3.2 命名、编码与改动粒度
- **文件命名**：
  - JS / TS / MJS 模块：`kebab-case`（如 `compact-state.ts`、`env-file.js`）
  - React 组件：`PascalCase`（如 `AgentHubPage.tsx`、`CompactBoard.tsx`）
  - Python 模块与测试：`snake_case`（如 `agent_client.py`、`test_agent_client.py`）
- **文件编码**：所有代码、JSON、配置文件一律使用 **UTF-8 无 BOM**（Windows PowerShell 写文件禁止使用带 BOM 的 `Set-Content -Encoding UTF8`）。
- **最小必要改动**：只修改与当前任务直接相关的模块，不顺手大改无关文件格式或重构无关代码；不要留大片注释掉的废弃代码。

### 3.3 插件构建与运行约定
- **禁止**在仓库根目录或 DSH profile 目录执行 `pnpm install`（会破坏依赖树）；构建 client 使用 `.deps/`（设置 `DSH_CLIENT_MODULES`）和各插件自带的 `scripts/build.mjs` 或 `packages/client-ui-*/scripts/build-client.mjs`。
- 修改 `dsh-router-b` 的 host 代码时，先通过 `plugins/dsh-router-b/scripts/safe-build-host.sh` 产出 `lib.next/` 并验证，再切换，**不要直接覆写运行中的 `lib/`**。
- 任何 `DSH_*` 环境变量都**不能**写入 `<DSH home>/.env`；各插件独立配置文件路径见 [README.md](README.md)。

---

## 4. 纯代码上传红线与仓库体积约束（最高优先级）

**以后本仓库只上传纯代码文件，其他任何非代码文件一个都不要上传。**

### 允许提交
- **源代码与脚本**：`.ts`、`.tsx`、`.d.ts`、`.js`、`.mjs`、`.cjs`、`.py`、`.sh`、`.ps1`、`.css`、`.html`、`.conf`
- **必要配置与纯文本说明**：`package.json`、`tsconfig.json`、`cordis.patch.yml`、`locale/*.json`、`*.example`（仅占位值）、`.gitignore`、`AGENTS.md`、`README.md` 及纯文本 `.md` 文档
- **插件运行必需产物**：各插件 `lib/` 下的运行时 `.js` 文件（profile 直接加载，不要忽略或误删），以及 `plugins/*/icon.svg`

### 严禁提交（一个都不要上传）
- **媒体与设计文件**：截图、图片（`.png`/`.jpg`/`.webp`/`.gif`/`.ico` 等）、非插件图标的 `.svg`、音视频、字体、设计稿（`.psd`/`.fig`/`.sketch`）
- **文档附件与导出数据**：`.pdf`/`.docx`/`.xlsx`/`.pptx`/`.csv`/`.jsonl`/`.sqlite`/`.db`/`.parquet`、数据集与模型权重
- **二进制、压缩包与归档**：`.zip`/`.tar`/`.gz`/`.7z`/`.bundle`/`.pack`/`.exe`/`.dll`/`.so`/`.bin`/`.wasm`/`.node`
- **构建缓存与调试映射**：`node_modules/`、`.deps/`、`__pycache__/`、`*.pyc`、`.pytest_cache/`、`*.tsbuildinfo`、`*.map`、`dist/`、`lib.prev/`、`lib.next/`、`lib.failed/`
- **运行态、任务产物与临时文件**：`.dsh-artifacts/`、`.dsh-executor/`、`out/`、`tmp-profile/`、`plugins/**/.ui-backup/`、`*.bak*`、`*.tmp`、`*.log`、`dsh-warroom-code/`、`vendor/`、`资源仓库/`、`products/`
- **密钥与凭据（零容忍）**：任何证书/私钥（`.pem`/`.key`/`.p12` 等）、真实 `.env`、`*.token`、`agent.token`、`*.vault`、`*passphrase*`、`*.enroll.json`

### 仓库体积红线（≤ 100 MB）
- 整个仓库（含 `.git` 历史对象与已跟踪文件）必须严格控制在 **100 MB 以内**；日常健康基线控制在 **20 MB 以内**。
- **单文件不得超过 1 MB**（确有必要先向用户确认）。
- 禁止“先提交大文件再删除”——大文件会永久滞留在 `.git` 历史中。若 `.git` 异常膨胀，先用 `git count-objects -vH` 排查，再执行 `git reflog expire --expire=now --all` 与 `git gc --prune=now` 清理不可达对象。

---

## 5. Git 提交前强制自检

1. **禁止无脑执行 `git add .` 或 `git add -A`**，必须按路径显式 `git add <file>`。
2. 提交前必须检查：
   - `git status --short`（确认没有新增多余文件夹、临时脚本、嵌套仓库或非代码文件）
   - `git diff --cached --stat`（确认变更全部为纯代码/必要配置，且无异常大文件）
3. 未经用户明确要求，不要自动 `git push`，更不要 `--force` 改写远端历史。
