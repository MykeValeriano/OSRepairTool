# RescueDrive Studio — System Architecture

## 1. Architectural Overview

RescueDrive Studio follows a **two-stage offline-first architecture**:

1. **Stage 1 — Build-Time Configurator (Web SPA)**: A client-side React/Vite/TypeScript application that lets an engineer plan Ventoy/exFAT partitioning, choose boot ISOs and local `.gguf` models, edit Markdown repair playbooks, preview the offline browser GUI, and generate a deterministic `.zip` rescue kit via `jszip`.
2. **Stage 2 — Run-Time Offline Rescue Kit (Dual-Boot USB)**: A self-contained set of scripts, playbooks, a Python diagnostic agent (`agent/agent.py`), and a zero-dependency browser UI (`agent/gui.html`) that boot completely offline inside either **SystemRescue 13.04 (Linux)** or **Hiren's BootCD PE x64 v2.0.3 (Windows 11 PE)** using `llamafile` for CPU-based LLM inference.

There is **no cloud backend** and **no external API dependency** in either stage.

---

## 2. Stage 1 — Studio Web Application Layers

| Layer | Files | Responsibility |
| --- | --- | --- |
| **App Shell & State** | `src/App.tsx`, `src/types.ts` | Manages navigation (`ActiveSection`), light/dark theme, component toggles, checklist state, `ScriptConfig`, and Knowledge Base edits persisted in `localStorage` (`rescuedrive_studio_v1`). Automatically appends newly introduced built-in KB playbooks without overwriting user edits. |
| **Domain Catalog** | `src/data/kitData.ts` | Single source of truth for boot ISOs, runtimes, 10 `Q4_K_M` GGUF models (with `recommendedFor` task tags and RAM thresholds), 5-phase build checklist, 9 default Markdown playbooks (`01..09`), vendor BIOS/UEFI boot keys, and Linux vs. WinPE capability matrix. |
| **Code & Kit Generators** | `src/utils/scriptGenerators.ts`, `src/utils/agentGuiTemplate.ts` | Pure template generators producing `agent/agent.py`, `agent/gui.html`, `launch.sh`, `launch.bat`, `verify_usb.sh`, `verify_usb.ps1`, `START_HERE.txt`, and the final `.zip` archive with OS-correct line endings (LF vs. CRLF). |
| **Feature Views** | `src/components/*.tsx` | `DrivePlannerView`, `ChecklistView`, `KnowledgeBaseView`, `ScriptsExportView` (includes sandboxed `<iframe srcDoc>` preview of `agent/gui.html`), `FieldGuideView`, and `CopyButton`. |

---

## 3. Stage 2 — Exported Offline Rescue Runtime

### 3.1 Dual-Partition USB Layout
- **Ventoy Partition (exFAT/NTFS)**: Holds bootable ISOs (`SystemRescue`, `Hiren's BootCD PE`, optional `Windows 10/11`, `MemTest86+`).
- **`AI_DATA` Partition (exFAT, configurable label)**: Shared read/write workspace visible to both Linux and Windows PE, containing:
  - `bin/` — `llamafile`, `llamafile.exe`, and `win_python/` (Windows embeddable Python 3.13)
  - `models/` — `.gguf` quantized LLM weights
  - `agent/` — `agent.py`, `gui.html`, `active_case.json`, and `kb/*.md`
  - `isos/`, `db/clamav/`, `drivers/`, and `backups/`

### 3.2 Process Topology on Target PC
When the technician launches `launch.sh` (SystemRescue) or `launch.bat` (Hiren's PE):
1. Launcher detects total host RAM, selects the best available `.gguf` model matching RAM tiers (`ramTierLargeMB`, `ramTierMediumMB`, or fallback Tier 1), and computes CPU thread count.
2. Launcher starts **`llamafile`** bound locally on `127.0.0.1:<serverPort>` exposing an OpenAI-compatible `/v1/chat/completions` and `/health` API.
3. Launcher invokes **`agent/agent.py`** with `--model` and `--threads`, choosing **`--gui`** automatically when a desktop display exists (`DISPLAY`/`WAYLAND_DISPLAY` on Linux, or default in WinPE) with `--cli` fallback.
4. In `--gui` mode, `agent.py` starts a Python stdlib `ThreadingHTTPServer` bound strictly to **`127.0.0.1:8787`** (with automatic port fallback if busy), generates a random per-session `X-Rescue-Token`, serves `agent/gui.html`, and opens the local browser.

### 3.3 Agent Control Loop & Concurrency Model
- **HTTP Request Thread(s)**: Serve `GET /`, `GET /api/state`, and non-blocking `POST` triggers under `GUI_LOCK`.
- **Background Worker Thread**: Runs the multi-step LLM tool-calling loop (`while steps < 10`), calling `call_llm()` and dispatching OS-specific read-only or approval-gated tools.
- **Approval Synchronization (`threading.Event`)**: When the model calls `submit_diagnosis_plan` (or `propose_repair`), the worker populates `GUI_STATE["active_plan"]` and waits on `GUI_WAIT_EVENT`. The browser renders interactive **Run Step / Skip / Abort Plan** cards and sends decisions to `POST /api/plan/action`, which wakes the worker after validating any required high-risk `CONFIRM` string.
- **Input-Focus Preservation**: The browser polls `GET /api/state` every ~700 ms and compares a lightweight state hash; draft text inside `CONFIRM` inputs (`confirmDrafts`) is intentionally excluded from the render hash so polling never steals focus while typing.

### 3.4 Cross-OS State Persistence (`active_case.json`)
Because some repairs are best performed in Linux (SMART, `ddrescue`, `inspect_linux`, `backup_linux_home`) and others require WinPE (`bcdboot`, offline `DISM`/`SFC`, `wevtutil`, `drvload` RAID drivers), `agent.py` stores:
- Verified diagnostic findings (`findings[]`)
- Completed repair commands with timestamps and OS mode (`repairs[]`)
- Deferred actions tagged with `target_os` (`"linux"`, `"winpe"`, or `"any"`) in `pending_actions[]`

On reboot into the companion OS, the agent automatically reads `active_case.json` and resumes pending steps belonging to the current environment.

### 3.5 Offline Knowledge Base Retrieval (BM25)
Instead of loading all playbooks into a small local context window, `search_kb` splits `agent/kb/*.md` into Markdown sections and ranks relevant sections using a lightweight pure-Python **BM25** scorer, keeping prompts concise for CPU-bound 4B–35B models.

---

## 4. Security & Safety Architecture

| Control | Implementation |
| --- | --- |
| **Read-Only First** | All initial inspections mount target volumes read-only (`mount -o ro`, `dislocker` loop `ro`, `cryptsetup open --readonly`). |
| **Human-in-the-Loop Gate** | No state-changing shell command executes without explicit per-step approval (`yes` / `skip` / `abort` in CLI, or action cards in GUI). |
| **High-Risk Pattern Scanner** | `detect_danger()` checks commands against destructive regexes (`diskpart clean`, `format X:`, `rm -rf`, `mkfs`, `dd ... of=/dev/`, `bcdedit /delete`, `remove-partition`/`clear-disk`, `cipher /w`) and requires exact uppercase **`CONFIRM`**. |
| **Local-Only Binding & CSRF Defense** | Local GUI server binds strictly to `127.0.0.1` and enforces a random `secrets.token_urlsafe(24)` token in `X-Rescue-Token`. |
| **Path Traversal Protection** | `backup_linux_home` enforces `relative_to()` checks inside `/mnt/linux_ro/home/<user>`; model switching validates `target.parent.resolve() == MODELS_DIR.resolve()` and `.gguf` suffix. |
| **Domain-Specific Guardrails** | System prompt and playbooks prohibit `fsck` on mounted partitions, `bootrec /fixmbr` on GPT/UEFI dual-boot systems, `chkdsk /f` on ReFS/Cluster volumes, Windows 10/11 ISOs against Windows Server DISM, and SAM resets on Active Directory Domain Controllers. |
| **Full Audit Log** | Every prompt, tool event, backup, model switch, approval, decline, and command output is appended to `session.log` and exportable to Markdown via `export_case_report()`. |

---

## 5. Containerized Studio Deployment

RescueDrive Studio (Stage 1) can be self-hosted locally or on an internal team server using the included Docker setup (`Dockerfile`, `nginx.conf`, `docker-compose.yml`, `.dockerignore`):

1. **Builder Stage (`node:22-alpine`)**: Installs dependencies via `npm install --no-audit --no-fund` (repository tracks `bun.lock`, not `package-lock.json`) and compiles the static SPA into `/app/dist`.
2. **Runner Stage (`nginxinc/nginx-unprivileged:1.27-alpine`)**: Runs as a non-root user serving `/usr/share/nginx/html` on port **`8080`** (mapped to host **`3000`** in `docker-compose.yml`).
3. **Hardening & Operations**:
   - Exposes `GET /healthz` returning `200 ok` for Docker health checks.
   - Enables gzip compression and 1-year immutable caching for fingerprinted `/assets/*` files.
   - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` (preserving the sandboxed `srcDoc` preview iframe for `agent/gui.html`), and `Referrer-Policy`.
   - All user configurations and KB edits still remain client-side in browser `localStorage`; the container holds no persistent database or secrets.

