# RescueDrive Studio — Technical Specifications

## 1. Studio Configuration Schema (`ScriptConfig`)

Defined in `src/types.ts` and persisted under `localStorage["rescuedrive_studio_v1"]`.

| Field | Type | Purpose |
| --- | --- | --- |
| `volumeLabel` | `string` | Shared exFAT partition label (default `AI_DATA`) used by launchers and scripts to locate the USB workspace. |
| `serverPort` | `number` | Local port for the `llamafile` HTTP server (`127.0.0.1:<serverPort>`). |
| `contextSize` | `8192 \| 16384 \| 32768` | `llamafile` context window; `trim_context()` caps total serialized messages at ~`2.2 × contextSize` chars. |
| `gpuMode` | `'disable' \| 'auto'` | Disables GPU offloading for maximum live-OS compatibility or allows auto detection. |
| `temperature` | `number` | Sampling temperature passed to `/v1/chat/completions`. |
| `topP` | `number` | Nucleus sampling parameter. |
| `repeatPenalty` | `number` | Repetition penalty for local model stability. |
| `flashAttn` | `boolean` | Toggles Flash Attention flag in launcher scripts. |
| `kvCacheQuant` | `'f16' \| 'q8_0' \| 'q4_0'` | KV-cache quantization to trade precision for lower RAM usage. |
| `threads` | `'auto' \| number` | CPU thread count passed to `llamafile` and retained across runtime model switches. |
| `reasoningMode` | `'concise' \| 'structured'` | Switches rule 9 of `build_system_prompt()` between direct answers and explicit Evidence / Hypothesis / Risk / Rollback blocks. |
| `autoContextTrim` | `boolean` | Compresses older bulky tool outputs (>500 chars) while preserving system prompt and last 6 messages. |
| `ramTierLargeMB` | `number` | RAM threshold for Tier 3 automatic model selection. |
| `ramTierMediumMB` | `number` | RAM threshold for Tier 2 automatic model selection. |
| `maxToolOutputChars` | `number` | Truncation ceiling for automatic triage/diagnostic sweep outputs. |
| `partitionStyle` | `'GPT' \| 'MBR'` | Target Ventoy partitioning recommendation in generated checklist and setup instructions. |

---

## 2. Exported USB Kit Manifest & Line-Ending Contract

Generated in-memory via `jszip` (`exportKitZip()` in `src/utils/scriptGenerators.ts`).

| Path inside ZIP | Runtime OS | Line Endings | Description |
| --- | --- | :---: | --- |
| `START_HERE.txt` | Both | CRLF (`\r\n`) | Quick-start field instructions. |
| `launch.sh` | SystemRescue Linux | LF (`\n`) | Detects RAM/threads, launches `llamafile`, starts `agent.py --gui` (if display available) or `--cli`. |
| `launch.bat` | Hiren's WinPE | CRLF (`\r\n`) | Detects RAM/threads, launches `llamafile.exe`, starts `win_python/python.exe agent/agent.py --gui` or `--cli`. |
| `verify_usb.sh` | Linux / macOS | LF (`\n`) | Pre-flight checker verifying required files, `agent/gui.html`, and minimum sizes. |
| `verify_usb.ps1` | Windows | CRLF (`\r\n`) | Pre-flight checker verifying required files, `agent/gui.html`, and minimum sizes. |
| `agent/agent.py` | Both | LF (`\n`) | Stdlib-only diagnostic agent, tool dispatcher, BM25 KB search, cross-OS state manager, and local GUI HTTP server. |
| `agent/gui.html` | Browser (offline) | LF (`\n`) | Self-contained HTML/CSS/JS GUI with zero external assets or CDN links. |
| `agent/kb/01..09_*.md` | Both | LF (`\n`) | Bundled Markdown troubleshooting playbooks (plus any user-added custom playbooks). |

---

## 3. Local Agent HTTP API (`agent/agent.py --gui`)

- **Bind Address**: `127.0.0.1:8787` (increments port if occupied).
- **Authentication**: All `/api/*` endpoints require header `X-Rescue-Token: <GUI_TOKEN>` where `GUI_TOKEN = secrets.token_urlsafe(24)` generated fresh per session.
- **Content-Type**: `application/json`.

| Method | Endpoint | Request Body | Response / Behavior |
| --- | --- | --- | --- |
| `GET` | `/` | — | Serves `agent/gui.html` with injected session token. |
| `GET` | `/api/state` | — | Returns `GUI_STATE` snapshot: `os_name`, `os_key`, `ai_dir`, `session_log`, `active_model`, `available_models[]`, `model_switching`, `busy`, `status_text`, `messages[]`, `active_plan`, `case_data`, `pending_here`. |
| `POST` | `/api/chat` | `{ "message": string }` | Starts a background worker turn calling `run_agent_turn()`. Triggers automatic full read-only sweep on first turn or empty message. |
| `POST` | `/api/plan/action` | `{ "action": "run" \| "skip" \| "abort", "confirm_text"?: string }` | Signals `GUI_WAIT_EVENT` for the currently displayed plan step. Rejects execution on high-risk commands unless `confirm_text === "CONFIRM"`. |
| `POST` | `/api/plan/resume` | — | Loads pending actions in `active_case.json` matching current `CURRENT_OS_KEY` and launches the interactive approval card flow. |
| `POST` | `/api/model/switch` | `{ "filename": string }` | Validates `.gguf` file strictly inside `AI_DIR/models/`, terminates managed `llamafile` process, restarts with new `--model` and saved `--threads`, polls `/health`, and updates `active_model`. |
| `POST` | `/api/export` | — | Writes `rescue_report_<YYYYMMDD_HHMMSS>.md` into `backups/` and returns report path. |
| `POST` | `/api/reset` | — | Clears in-memory chat session (`GUI_MESSAGES`, `GUI_STATE["messages"]`) while preserving `active_case.json` and `session.log`. |

---

## 4. Agent Tool Specification

### 4.1 Common Tools (Linux & WinPE)
| Tool | Parameters | Side Effects | Description |
| --- | --- | :---: | --- |
| `search_kb` | `query` | Read-only | BM25 section-level search over `agent/kb/*.md`. |
| `save_finding` | `category`, `summary` | Writes `active_case.json` | Persists verified findings across reboots. |
| `propose_repair` | `reason`, `command` | Approval-gated | Danger-scans and requests human approval for a single command. |
| `submit_diagnosis_plan` | `root_cause`, `confidence`, `evidence`, `dual_boot_notes?`, `actions[]` | Approval-gated / defers cross-OS | Presents root cause + ordered steps tagged `linux`, `winpe`, or `any`. |

### 4.2 SystemRescue Linux Tools (`LINUX_TOOLS`)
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
| `backup_linux_home` | `username`, `subpath?` | Copy to USB | `rsync -a --ignore-errors` (or `copytree`) from `/mnt/linux_ro/home/<user>` with `relative_to()` path-traversal protection. |
| `scan_malware` | `subpath?` | Read-only | Runs offline `clamscan` if `.cvd` DB exists in `db/clamav/`. |

### 4.3 Windows PE Tools (`WINPE_TOOLS`)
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

## 5. `active_case.json` Schema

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

## 6. Windows Edition & Role Detection Spec

| Signal Source | Client Windows | Windows Server |
| --- | --- | --- |
| Registry `InstallationType` | `Client` | `Server` |
| Registry `ProductName` | `Windows 10/11 Home/Pro/...` *(note: Build ≥ 22000 indicates Win11 even when `ProductName` reads `Windows 10`)* | `Windows Server 2016/2019/2022/2025 ...` |
| Registry `EditionID` / `DISM /Get-CurrentEdition` | `Core`, `Professional`, `Enterprise`, `Education` | `ServerStandard`, `ServerDatacenter`, `ServerEssentials`, etc. |
| `servicing/Packages` Markers | `ProfessionalEdition`, `CoreEdition`, `EnterpriseEdition`, `EducationEdition`, `Client-Desktop-Required` | `ServerStandard`, `ServerDatacenter`, `ServerEssentials`, `ServerCore`, `HyperVServer`, `Server-Features`, `ServerManager` |
| Shell Mode | Desktop (`explorer.exe`) | Desktop Experience vs. Server Core (no `explorer.exe`) |
| Role Markers | — | `NTDS/ntds.dit` or `SYSVOL` (**AD DS / DC**), `System32/vmms.exe` (**Hyper-V**), `System32/inetsrv/w3wp.exe` (**IIS**), `Cluster/` (**Failover Cluster**), `System32/dns.exe` (**DNS**), `System32/dhcpssvc.dll` (**DHCP**) |

---

## 7. Destructive Command Guardrails (`DANGER_PATTERNS`)

Any proposed command matching one or more patterns below forces **high-risk confirmation** (exact uppercase `CONFIRM`):

| Pattern | Risk Description |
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

## 8. Non-Functional Requirements

- **Zero External Runtime Dependencies**: `agent/agent.py` uses Python 3 stdlib only (with optional `rich` enhancement in SystemRescue); `agent/gui.html` has no CDN, font, or JS library dependencies.
- **Portability**: Works offline across air-gapped laptops, desktops, dual-boot machines, and servers (with optional vendor RAID drivers staged in `drivers/`).
- **Performance**: Tiered `Q4_K_M` models match host RAM (`8 GB` → 4B/Nemotron-4B, `16 GB` → 9B/gpt-oss-20b, `32 GB+` → 35B MoE/30B MoE).
- **Persistence**: Studio configuration stays in browser `localStorage`; target-PC case notes stay on the USB's `AI_DATA` partition.

---

## 9. Container Deployment Spec (Stage 1 Studio)

| File / Setting | Value |
| --- | --- |
| `Dockerfile` | Multi-stage build: `node:22-alpine` (`npm install` + `npm run build`) → `nginxinc/nginx-unprivileged:1.27-alpine` |
| Container Port | `8080` (non-root user) |
| Default Host Port | `3000` (`docker-compose.yml` maps `"3000:8080"`) |
| Health Endpoint | `GET /healthz` → `200 ok\n` (checked every `30s`, timeout `3s`, retries `3`) |
| Compression & Cache | Gzip enabled; `/assets/` served with `Cache-Control: public, immutable` (`1y`); SPA fallback to `/index.html` |
| Security Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` |
| Build Exclusions (`.dockerignore`) | `node_modules`, `dist`, `build`, `coverage`, `.git`, `.env*`, `*.log`, `docs`, `README.md`, Docker config files |
| Environment Variables | None required |

