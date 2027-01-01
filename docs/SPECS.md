# RescueDrive — Technical Specifications

Specifications for the **offline AI-powered rescue agent** (`agent/agent.py` + `agent/gui.html`), its tool contracts, local HTTP API, safety guardrails, Windows Server detection rules, and USB kit manifest. Specifications for the optional companion kit builder appear at the end.

---

## 1. Local Agent HTTP API (`agent/agent.py --gui`)

- **Bind Address**: `127.0.0.1:8787` (increments port if occupied).
- **Authentication**: All `/api/*` endpoints require header `X-Rescue-Token: <GUI_TOKEN>` where `GUI_TOKEN = secrets.token_urlsafe(24)` is generated per session.
- **Content-Type**: `application/json`.

| Method | Endpoint | Request Body | Behavior |
| --- | --- | --- | --- |
| `GET` | `/` | — | Serves `agent/gui.html` with injected session token. |
| `GET` | `/api/state` | — | Returns `GUI_STATE`: `os_name`, `os_key`, `ai_dir`, `session_log`, `active_model`, `available_models[]`, `model_switching`, `busy`, `status_text`, `messages[]`, `active_plan`, `case_data`, `pending_here`. |
| `POST` | `/api/chat` | `{ "message": string }` | Starts a background worker calling `run_agent_turn()`. Auto-runs a read-only diagnostic sweep on the first turn or empty message. |
| `POST` | `/api/plan/action` | `{ "action": "run" \| "skip" \| "abort", "confirm_text"?: string }` | Signals `GUI_WAIT_EVENT` for the displayed step. Rejects high-risk execution unless `confirm_text === "CONFIRM"`. |
| `POST` | `/api/plan/resume` | — | Loads pending actions in `active_case.json` matching `CURRENT_OS_KEY` and launches approval cards. |
| `POST` | `/api/model/switch` | `{ "filename": string }` | Validates `.gguf` inside `AI_DATA/models/`, restarts managed `llamafile` with preserved `--threads`, polls `/health`, and updates `active_model`. |
| `POST` | `/api/export` | — | Exports `rescue_report_<YYYYMMDD_HHMMSS>.md` into `backups/`. |
| `POST` | `/api/reset` | — | Clears in-memory chat history while preserving `active_case.json` and `session.log`. |

---

## 2. Agent Tool Specification

### 2.1 Common Tools (`COMMON_TOOLS` — Linux & WinPE)
| Tool | Parameters | Side Effects | Description |
| --- | --- | :---: | --- |
| `search_kb` | `query` | Read-only | BM25 section-level search over `agent/kb/*.md`. |
| `save_finding` | `category`, `summary` | Writes `active_case.json` | Persists verified findings across reboots. |
| `propose_repair` | `reason`, `command` | Approval-gated | Danger-scans and requests human approval for a single command. |
| `submit_diagnosis_plan` | `root_cause`, `confidence`, `evidence`, `dual_boot_notes?`, `actions[]` | Approval-gated / defers cross-OS | Presents root cause + ordered steps tagged `linux`, `winpe`, or `any`. |

### 2.2 SystemRescue Linux Tools (`LINUX_TOOLS`)
| Tool | Parameters | Mode | Description |
| --- | --- | --- | --- |
| `scan_system` | — | Read-only | Disks, partitions, UEFI boot entries, kernel disk/HW errors, thermal sensors. |
| `smart_health` | `device` | Read-only | `smartctl -H -A` and `nvme smart-log` for NVMe drives. |
| `inspect_windows` | `partition`, `bitlocker_key?` | Read-only mount | Mounts NTFS (or `dislocker` loop `ro`), runs `detect_windows_edition`, reads `SrtTrail.txt`, Minidumps, `CBS.log`, `DISM.log`, and `SAM` users. |
| `detect_windows_edition` | — | Read-only | Identifies Client Windows vs. Windows Server and server roles on `/mnt/win_ro`. |
| `analyze_minidumps` | — | Read-only | Parses up to 5 latest `.dmp` files for BugCheck codes and referenced `.sys` drivers. |
| `backup_hives` | `partition` | Copy to USB | Copies `SAM`, `SYSTEM`, `SOFTWARE`, `SECURITY`, `DEFAULT` to `backups/hives_<stamp>/`. |
| `backup_user_data` | `username` | Copy to USB | Copies `Desktop`, `Documents`, `Pictures`, `Downloads` to `backups/`. |
| `inspect_linux` | `partition`, `luks_passphrase?` | Read-only mount | Optional `cryptsetup open --readonly`, mounts `/mnt/linux_ro`, inspects `os-release`, `df -h`, `/etc/fstab` vs `blkid`, `journalctl -D`/syslog, `apt`/`pacman`/`dnf` logs, `/boot`, and `/home` users. |
| `backup_linux_home` | `username`, `subpath?` | Copy to USB | `rsync -a --ignore-errors` (or `copytree`) from `/mnt/linux_ro/home/<user>` with `relative_to()` traversal protection. |
| `scan_malware` | `subpath?` | Read-only | Runs offline `clamscan` if `.cvd` DB exists in `db/clamav/`. |

### 2.3 Windows PE Tools (`WINPE_TOOLS`)
| Tool | Parameters | Mode | Description |
| --- | --- | --- | --- |
| `scan_system` | — | Read-only | `Get-Volume`, `Get-PhysicalDisk`, and `manage-bde -status`. |
| `inspect_windows` | `drive_letter` | Read-only* | Runs `detect_windows_edition`, reads `SrtTrail.txt`, `System.evtx` Critical/Errors via `wevtutil`, Minidumps, `DISM /Get-Packages`, and `bcdedit`. |
| `detect_windows_edition` | `drive_letter` | Read-only* | Queries offline `SOFTWARE` hive (`reg load`/`query`/`unload`), falls back to `DISM /Get-CurrentEdition`, and checks server role markers. |
| `analyze_minidumps` | `drive_letter` | Read-only | Parses up to 5 latest `.dmp` files (enriches via `cdb.exe` if present). |
| `find_dism_sources` | — | Read-only | Scans `C:`–`Z:` for `sources\install.wim` or `install.esd` and runs `dism /Get-WimInfo`. |
| `backup_hives` | `drive_letter` | Copy to USB | Copies registry hives to `backups/hives_<stamp>/`. |
| `backup_user_data` | `drive_letter`, `username` | Copy to USB | Copies profile folders to `backups/`. |
| `disable_driver` | `drive_letter`, `driver_name` | Approval-gated | Auto-backs up hives first, prompts confirmation, sets `Start=4` in offline `SYSTEM\ControlSet001\Services\<driver>`. |

*\*`reg load` + `reg unload` temporarily attaches the offline `SOFTWARE` hive to read `CurrentVersion` values without modifying them.*

---

## 3. Cross-OS State Schema (`active_case.json`)

```json
{
  "findings": [
    { "time": "YYYY-MM-DD HH:MM:SS", "os": "SystemRescue Linux", "category": "boot", "summary": "..." }
  ],
  "repairs": [
    { "time": "YYYY-MM-DD HH:MM:SS", "os": "Windows PE (Hiren's BootCD PE)", "command": "...", "reason": "..." }
  ],
  "pending_actions": [
    {
      "title": "Repair Windows EFI boot files",
      "target_os": "winpe",
      "risk": "medium",
      "reason": "...",
      "command": "bcdboot C:\\Windows /s S: /f UEFI"
    }
  ]
}
```

---

## 4. Windows Edition & Server Role Detection Rules

| Signal Source | Client Windows | Windows Server |
| --- | --- | --- |
| Registry `InstallationType` | `Client` | `Server` |
| Registry `ProductName` | `Windows 10/11 Home/Pro/...` *(Build ≥ 22000 indicates Win11 even when `ProductName` reads `Windows 10`)* | `Windows Server 2016/2019/2022/2025 ...` |
| Registry `EditionID` / `DISM /Get-CurrentEdition` | `Core`, `Professional`, `Enterprise`, `Education` | `ServerStandard`, `ServerDatacenter`, `ServerEssentials`, etc. |
| `servicing/Packages` Markers | `ProfessionalEdition`, `CoreEdition`, `EnterpriseEdition`, `EducationEdition`, `Client-Desktop-Required` | `ServerStandard`, `ServerDatacenter`, `ServerEssentials`, `ServerCore`, `HyperVServer`, `Server-Features`, `ServerManager` |
| Shell Mode | Desktop (`explorer.exe`) | Desktop Experience vs. Server Core (no `explorer.exe`) |
| Role Markers | — | `NTDS/ntds.dit` or `SYSVOL` (**AD DS / DC**), `System32/vmms.exe` (**Hyper-V**), `System32/inetsrv/w3wp.exe` (**IIS**), `Cluster/` (**Failover Cluster**), `System32/dns.exe` (**DNS**), `System32/dhcpssvc.dll` (**DHCP**) |

---

## 5. Destructive Command Guardrails (`DANGER_PATTERNS`)

Any command matching a pattern below triggers a **high-risk red confirmation card** requiring exact uppercase **`CONFIRM`**:

| Regex Pattern | Risk Explanation |
| --- | --- |
| `\bdiskpart\b.*\bclean\b` | Wipes partition table on a disk |
| `\bformat\s+[a-zA-Z]:` | Formats a volume (destroys all data) |
| `\brm\s+-rf\b` | Recursive forced deletion |
| `\bmkfs\b` | Creates a new filesystem (overwrites existing data) |
| `\bdd\b.*\bof=/dev/` | Raw block write to physical device |
| `\bbcdedit\b.*\b/delete\b` | Deletes a Windows boot entry |
| `\bremove-partition\b\|\bclear-disk\b` | Removes or wipes a disk partition |
| `\bcipher\s+/w` | Wipes free disk space |

---

## 6. Exported USB Kit Manifest & Line-Ending Contract

| Path on `AI_DATA` | Runtime OS | Line Endings | Description |
| --- | --- | :---: | --- |
| `START_HERE.txt` | Both | CRLF (`\r\n`) | Quick-start field instructions. |
| `launch.sh` | SystemRescue Linux | LF (`\n`) | Detects RAM/threads, launches `llamafile`, starts `agent.py --gui` (or `--cli`). |
| `launch.bat` | Hiren's WinPE | CRLF (`\r\n`) | Detects RAM/threads, launches `llamafile.exe`, starts `win_python/python.exe agent/agent.py --gui` (or `--cli`). |
| `verify_usb.sh` | Linux / macOS | LF (`\n`) | Pre-flight checker verifying required files, `agent/gui.html`, and minimum sizes. |
| `verify_usb.ps1` | Windows | CRLF (`\r\n`) | Pre-flight checker verifying required files, `agent/gui.html`, and minimum sizes. |
| `agent/agent.py` | Both | LF (`\n`) | Stdlib-only AI agent, tool dispatcher, BM25 KB search, cross-OS state manager, and local GUI HTTP server. |
| `agent/gui.html` | Browser (offline) | LF (`\n`) | Self-contained HTML/CSS/JS GUI with zero external assets or CDN links. |
| `agent/kb/01..09_*.md` | Both | LF (`\n`) | Bundled Markdown troubleshooting playbooks (+ any custom playbooks). |

---

## 7. Non-Functional Requirements

- **Zero External Runtime Dependencies**: `agent/agent.py` uses Python 3 stdlib only (optional `rich` enhancement in SystemRescue); `agent/gui.html` has zero CDN, font, or JS library dependencies.
- **Offline Portability**: Runs air-gapped on laptops, desktops, dual-boot PCs, and servers (with optional vendor RAID drivers in `drivers/`).
- **Tiered Performance**: Auto-selects `Q4_K_M` models by host RAM (`8 GB` → 4B/Nemotron-4B, `16 GB` → 9B/gpt-oss-20b, `32 GB+` → 35B MoE/30B MoE).
- **Data Privacy**: All diagnostics, logs, backups, and LLM inference stay strictly on the target machine and USB drive.

---

## 8. Companion Kit Builder Spec (Optional Studio SPA)

### 8.1 `ScriptConfig` (`src/types.ts`, stored in `localStorage["rescuedrive_studio_v1"]`)
| Field | Type | Purpose |
| --- | --- | --- |
| `volumeLabel` | `string` | Shared exFAT partition label (default `AI_DATA`). |
| `serverPort` | `number` | Local `llamafile` port (`127.0.0.1:<serverPort>`). |
| `contextSize` | `8192 \| 16384 \| 32768` | `llamafile` context window (`trim_context()` caps messages at ~`2.2 × contextSize` chars). |
| `gpuMode` | `'disable' \| 'auto'` | Disables GPU offload for live-OS stability or enables auto detection. |
| `temperature` / `topP` / `repeatPenalty` | `number` | Sampling parameters passed to `/v1/chat/completions`. |
| `flashAttn` | `boolean` | Toggles Flash Attention flag in launchers. |
| `kvCacheQuant` | `'f16' \| 'q8_0' \| 'q4_0'` | KV-cache quantization setting. |
| `threads` | `'auto' \| number` | CPU thread count preserved across runtime model switches. |
| `reasoningMode` | `'concise' \| 'structured'` | Switches rule 9 between concise answers and Evidence / Hypothesis / Risk / Rollback structure. |
| `autoContextTrim` | `boolean` | Compresses older bulky tool outputs (>500 chars), preserving system prompt + last 6 messages. |
| `ramTierLargeMB` / `ramTierMediumMB` | `number` | RAM thresholds for automatic Tier 3 / Tier 2 model selection. |
| `maxToolOutputChars` | `number` | Truncation ceiling for triage/diagnostic sweep outputs. |
| `partitionStyle` | `'GPT' \| 'MBR'` | Target Ventoy partition style guidance. |

### 8.2 Builder Container Spec
| Setting | Value |
| --- | --- |
| `Dockerfile` | Multi-stage: `node:22-alpine` (`npm install` + `npm run build`) → `nginxinc/nginx-unprivileged:1.27-alpine` |
| Ports | Container `8080` (non-root) mapped to host `3000` in `docker-compose.yml` |
| Healthcheck | `GET /healthz` → `200 ok\n` (every `30s`, timeout `3s`, retries `3`) |
| Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` |
| Env Vars | None required |
