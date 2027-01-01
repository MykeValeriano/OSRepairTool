# RescueDrive — System Architecture

RescueDrive is an **offline AI-powered OS rescue tool** built to boot from a USB drive and safely diagnose, extract data from, and repair **Client Windows**, **Windows Server**, **Linux**, and **dual-boot** computers without internet access.

An optional companion web app (**RescueDrive Studio**) generates and customizes the `.zip` kit that gets copied onto the USB drive; at repair time, only the offline USB runtime is used.

---

## 1. Runtime Architecture (AI Rescue Tool)

### 1.1 Dual-Environment Boot Model
The tool runs on a **256 GB+ dual-partition USB drive**:
- **Ventoy Partition**: Boots either **SystemRescue 13.04 (Linux)** for raw block/hardware/Linux/LUKS access or **Hiren's BootCD PE x64 v2.0.3 (Windows 11 PE)** for native Windows servicing (`bcdboot`, `DISM`, `SFC`, `wevtutil`, `drvload`, `manage-bde`).
- **`AI_DATA` Partition (exFAT)**: Shared read/write workspace holding `llamafile` binaries, `.gguf` models, `agent/agent.py`, `agent/gui.html`, `agent/kb/*.md`, optional drivers/ISOs/ClamAV DBs, runtime case state (`active_case.json`), and backups.

### 1.2 Launch Sequence on Target Machine
When the technician runs `launch.sh` (Linux) or `launch.bat` (WinPE):
1. Detects total host RAM and selects the highest-tier installed `.gguf` model matching `ramTierLargeMB`, `ramTierMediumMB`, or fallback Tier 1.
2. Computes optimal CPU thread count and starts **`llamafile`** bound locally on `127.0.0.1:<serverPort>` (exposing `/v1/chat/completions` and `/health`).
3. Starts **`agent/agent.py`** with `--model` and `--threads`, choosing **`--gui`** automatically when a desktop display exists (`DISPLAY`/`WAYLAND_DISPLAY` on Linux, or default in WinPE) with `--cli` fallback.
4. In `--gui` mode, `agent.py` starts a Python stdlib `ThreadingHTTPServer` on **`127.0.0.1:8787`** (incrementing port if busy), creates a fresh random `X-Rescue-Token`, serves `agent/gui.html`, and opens the local browser.

### 1.3 Agent Control Loop & Concurrency Model
- **HTTP Request Threads**: Serve `GET /`, `GET /api/state`, and non-blocking `POST` routes synchronized via `GUI_LOCK`.
- **Background Worker Thread**: Drives the tool-calling loop (`while steps < 10`), calling the local `llamafile` endpoint and dispatching OS-specific read-only or approval-gated tools.
- **Human-Approval Barrier (`threading.Event`)**: Whenever the LLM calls `submit_diagnosis_plan` or `propose_repair`, the worker writes the current step to `GUI_STATE["active_plan"]` and blocks on `GUI_WAIT_EVENT`. The browser renders an interactive **Run Step / Skip / Abort Plan** card and posts the technician's decision to `POST /api/plan/action`, validating uppercase `CONFIRM` before unblocking execution.
- **Focus-Safe Polling**: The GUI polls `GET /api/state` every ~700 ms using a state hash. Draft `CONFIRM` input text (`confirmDrafts`) is excluded from the hash so typing never loses focus.

### 1.4 Runtime Local LLM Hot-Swapping
`POST /api/model/switch` lets the technician swap `.gguf` models directly from the GUI without restarting the session:
1. Validates the requested file exists, ends in `.gguf`, and resolves strictly inside `AI_DATA/models/`.
2. Cleanly terminates the previously managed `llamafile` process.
3. Restarts `llamafile` with the new `--model` and preserved `--threads` setting.
4. Polls `GET /health` until ready, updates `active_model`, preserves chat history and `active_case.json` findings, and stamps every subsequent assistant reply with the active model filename.

### 1.5 Offline Knowledge Base Retrieval (BM25)
To keep prompts fast and compact on CPU-bound 4B–35B models, `search_kb` splits `agent/kb/*.md` into Markdown sections and ranks matches locally with a pure-Python **BM25** scorer—no external embeddings or vector DB required.

### 1.6 Cross-OS Case Handoff (`active_case.json`)
Repairs that span both environments (e.g., SMART health + `/home` backup in Linux followed by `bcdboot`/`DISM` in WinPE) persist state in `active_case.json`:
- `findings[]` — Verified diagnostic facts tagged by OS and category
- `repairs[]` — Completed repair commands with timestamps
- `pending_actions[]` — Deferred steps tagged with `target_os` (`"linux"`, `"winpe"`, or `"any"`)

When the technician reboots into the companion OS and relaunches, the agent automatically detects and offers to resume matching pending steps.

### 1.7 Multi-OS Diagnostic Subsystems
- **Windows & Windows Server Edition/Role Classifier**: Reads offline `SOFTWARE` registry hive (`hivexget` in Linux when installed; `reg load`/`query`/`unload` + `DISM /Get-CurrentEdition` fallback in WinPE), scans `servicing/Packages`, checks shell mode (`explorer.exe`), notes Windows 11 builds (`Build >= 22000`), and flags server roles (`NTDS/ntds.dit` & `SYSVOL`, Hyper-V, IIS, Failover Cluster, DNS, DHCP).
- **Linux Offline Inspector**: Mounts target root read-only at `/mnt/linux_ro` (with optional `cryptsetup open --readonly` LUKS unlock) to read `/etc/os-release`, `df -h`, `/etc/fstab` vs. `blkid`, `journalctl -D`/classic logs, `apt`/`pacman`/`dnf` logs, `/boot` kernels/initramfs, and `/home` users.
- **Minidump Parser**: Parses up to the 5 latest Windows `.dmp` files for BugCheck codes and referenced `.sys` drivers (enriching with `cdb.exe` if present in WinPE).
- **Safe Extraction & Backups**: Copies Windows registry hives, Windows user profile folders, and Linux `/home/<user>` data (`rsync -a --ignore-errors`) into `AI_DATA/backups/`.

---

## 2. Security & Safety Architecture

| Control | Implementation |
| --- | --- |
| **Read-Only First** | Initial OS inspections mount partitions read-only (`mount -o ro`, `dislocker` loop `ro`, `cryptsetup open --readonly`). |
| **Human-in-the-Loop Gate** | Every state-changing repair command pauses for explicit per-step approval (`Run Step` / `Skip` / `Abort`). |
| **High-Risk Pattern Scanner** | `detect_danger()` matches destructive regex patterns (`diskpart clean`, `format X:`, `rm -rf`, `mkfs`, `dd of=/dev/`, `bcdedit /delete`, `remove-partition`/`clear-disk`, `cipher /w`) and enforces exact uppercase **`CONFIRM`**. |
| **Localhost Binding & Token Auth** | `ThreadingHTTPServer` binds strictly to `127.0.0.1` and enforces a random `secrets.token_urlsafe(24)` token in `X-Rescue-Token`. |
| **Path Traversal Protection** | `backup_linux_home` checks `relative_to()` inside `/mnt/linux_ro/home/<user>`; model switching validates `target.parent.resolve() == MODELS_DIR.resolve()` and `.gguf` suffix. |
| **Domain Guardrails** | System prompt and playbooks prohibit `fsck` on mounted partitions, `bootrec /fixmbr` on GPT/UEFI dual-boot machines, `chkdsk /f` on ReFS/Cluster volumes, Windows 10/11 ISOs against Windows Server DISM, and SAM resets on Active Directory Domain Controllers. |
| **Full Audit Log** | Logs prompts, tool calls, backups, model switches, approvals, declines, and outputs to `session.log` and exports Markdown reports (`rescue_report_*.md`). |

---

## 3. Companion Kit Builder (Optional Web SPA & Docker)

The AI rescue kit is generated by a lightweight client-side React/Vite/TypeScript app (**RescueDrive Studio**). It is only needed when creating or customizing a USB drive:

- **`src/data/kitData.ts`** — Catalog of 10 `Q4_K_M` models, ISOs, runtimes, 9 default Markdown playbooks (`01..09`), 5-phase checklist, BIOS keys, and capability matrix.
- **`src/utils/scriptGenerators.ts` & `src/utils/agentGuiTemplate.ts`** — Emit `agent/agent.py`, `agent/gui.html`, launchers, verification scripts, and the final `.zip` archive with OS-correct line endings (LF for Linux, CRLF for Windows).
- **`src/App.tsx` & `src/components/*`** — Interactive configurator, playbook editor, sandboxed `agent/gui.html` preview iframe, and `localStorage` persistence (`rescuedrive_studio_v1`).
- **Docker Packaging (`Dockerfile`, `nginx.conf`, `docker-compose.yml`)** — Multi-stage build (`node:22-alpine` → `nginxinc/nginx-unprivileged:1.27-alpine`) serving the static builder on container port `8080` (mapped to `localhost:3000`) with `/healthz`, gzip, immutable `/assets/` caching, and zero secrets or backend database.
