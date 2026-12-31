# RescueDrive Studio

**RescueDrive Studio** is a client-side planner, configurator, Knowledge Base editor, and bundle generator for building a **256 GB+ dual-boot Ventoy USB rescue drive** powered by an **offline local LLM** (`llamafile` + GGUF models).

It runs entirely in the browser with local persistence (`localStorage` key `rescuedrive_studio_v1`) and exports a ready-to-copy `.zip` kit containing launchers, verification scripts, an offline Python diagnostic agent, a zero-dependency local browser GUI, and curated Markdown troubleshooting playbooks for both:

- **SystemRescue 13.04 (Linux)**
- **Hiren's BootCD PE x64 v2.0.3 (Windows 11 PE)**

## Documentation

- **[Architecture](docs/ARCHITECTURE.md)** — Two-stage system design, dual-partition runtime topology, concurrency model, cross-OS handoff, and security controls.
- **[Technical Specifications](docs/SPECS.md)** — `ScriptConfig` schema, exported ZIP manifest, local HTTP API spec, tool contracts, `active_case.json` schema, Windows Server detection rules, and danger guardrails.
- **[Architecture & Flow Diagrams (SVG)](docs/DIAGRAMS.md)** — Vector diagrams for architecture, USB layout, repair sequence, cross-OS lifecycle, model switching, Windows Server detection, high-risk gating, and Docker deployment.

---

## Key Features

### Studio Web App
- **Drive Planner (`DrivePlannerView`)**: Pick USB capacity, partition sizes, volume label, boot ISOs, optional binaries, and local LLM models with automatic storage budgeting and predicted RAM-tier model selection.
- **5-Phase Checklist (`ChecklistView`)**: Step-by-step guide covering downloads, Ventoy partitioning, populating the drive, first-boot verification, and field safety checks.
- **Offline Knowledge Base Editor (`KnowledgeBaseView`)**: View, edit, add, or reset Markdown troubleshooting playbooks bundled into `agent/kb/`.
- **Scripts & Export (`ScriptsExportView`)**: Inspect generated scripts, **interactively preview `agent/gui.html`** in a sandboxed iframe, and export the complete USB kit as a `.zip` (with proper LF line endings for Linux scripts and CRLF for Windows scripts).
- **Field Guide (`FieldGuideView`)**: Vendor BIOS/UEFI boot keys, Linux vs. WinPE capability matrix, and safety procedures.

### Exported Offline Rescue Agent (`agent/agent.py` + `agent/gui.html`)
- **Zero-Command Natural-Language Flow**: Automatically runs read-only triage on first message or pressing Enter, resumes pending cross-OS actions from `active_case.json` after rebooting between Linux and WinPE, and accepts natural `yes` / `skip` / `abort` responses (slash commands remain available as optional shortcuts).
- **Self-Contained Offline Browser GUI (`--gui`)**: Pure HTML/CSS/JS with zero external dependencies, light/dark theme toggle, collapsible tool traces, safe Markdown rendering, welcome starter cards, live saved-findings sidebar, and interactive **Run Step / Skip / Abort Plan** approval cards.
  - Auto-launches in GUI mode via `launch.sh` (when `DISPLAY`/`WAYLAND_DISPLAY` is set) and `launch.bat`, with `--cli` fallback.
  - Served by a stdlib `ThreadingHTTPServer` bound strictly to `127.0.0.1:8787` (with port fallback) using a random per-session `X-Rescue-Token` header.
- **Active Model Display & In-GUI Switcher**: Top bar shows the active `.gguf` model filename and a **Switch** button opening a model-picker modal displaying filename, size, **Best for:** task label, and description. Every assistant message stamps the model that generated it. Switching cleanly validates `.gguf` paths inside `AI_DATA/models/`, restarts `llamafile`, and waits for `/health`.
- **Client Windows vs. Windows Server Detection (`detect_windows_edition`)**: Runs offline in **both** SystemRescue (read-only via `hivexget` when installed, servicing package metadata, and role markers) and WinPE (offline `SOFTWARE` hive query + `DISM /Get-CurrentEdition` fallback + role markers).
  - Detects **Client Windows** (Home/Pro/Enterprise/Education, noting the Windows 11 `Build >= 22000` `ProductName` quirk) vs. **Windows Server** (Standard/Datacenter/Essentials/Server Core/Hyper-V Server).
  - Identifies roles: **Active Directory Domain Controller (`NTDS\ntds.dit` / `SYSVOL`)**, **Hyper-V**, **IIS**, **Failover Clustering**, **DNS**, and **DHCP**.
  - Enforces warnings for mismatched ISOs, ReFS/Cluster volumes, and Domain Controllers.
- **Linux OS Diagnosis, Extraction & Repair (`inspect_linux`, `backup_linux_home`)**:
  - Mounts Linux root partitions read-only at `/mnt/linux_ro` with optional `cryptsetup open --readonly` LUKS unlock.
  - Inspects `/etc/os-release`, `df -h`, `/etc/fstab` vs. `blkid` UUIDs, `journalctl -D` / `syslog` / `messages` / `boot.log`, `apt`/`pacman`/`dnf` log tails, `/boot` kernels & initramfs, and `/home` users.
  - Backs up `/home/<username>` (or a safe subpath with traversal protection) via `rsync -a --ignore-errors`.
  - Covers step-by-step repair playbooks for **Debian / Ubuntu / Linux Mint**, **Arch / Manjaro**, and **Fedora / RHEL** (other `ext4`/`Btrfs`/`XFS` distros can still be inspected and backed up read-only).
- **Windows Data Extraction & Repair**:
  - Read-only `SrtTrail.txt`, `CBS.log`, `DISM.log`, `System.evtx` (WinPE), `SAM` user listing, and BSOD `.dmp` minidump parsing.
  - `backup_hives` (SAM/SYSTEM/SOFTWARE/SECURITY/DEFAULT), `backup_user_data` (Desktop/Documents/Pictures/Downloads), `disable_driver` (offline `Start=4` with automatic hive backup), and optional offline ClamAV scan (`scan_malware`).
- **Dual-Boot Safety**: Detects Linux EFI boot entries (`ubuntu`, `fedora`, `arch`, `debian`, `grub`, `systemd`, `opensuse`, `manjaro`, `refind`), warns to back up `EFI/` before bootloader edits, and blocks careless `bootrec /fixmbr` on GPT/UEFI systems.
- **Cross-OS Case Persistence**: `active_case.json` stores verified findings, executed repairs, and deferred `pending_actions` tagged with `target_os` (`linux`, `winpe`, or `any`).

---

## Local LLM Model Catalog (`Q4_K_M` GGUF)

The USB kit uses `llamafile` to run local `.gguf` models on CPU with no internet connection. Three tiered `Qwen3.5` models are enabled by default; seven additional models are optional.

| Filename | Size | Default | Best For | Target RAM |
| --- | ---: | :---: | --- | --- |
| `Qwen3.5-4B-Q4_K_M.gguf` | 2.7 GB | Yes (Tier 1) | Fast 8 GB Triage | 8 GB |
| `Qwen3.5-9B-Q4_K_M.gguf` | 5.7 GB | Yes (Tier 2) | All-Rounder (16 GB) | 16 GB |
| `Qwen3.5-35B-A3B-Q4_K_M.gguf` | 20.0 GB | Yes (Tier 3) | Deep Diagnostics (32 GB+) | 32 GB+ |
| `NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf` | 2.9 GB | Optional | Low-RAM Reasoning (8 GB) | 8 GB |
| `gpt-oss-20b-Q4_K_M.gguf` | 12.1 GB | Optional | Multi-Step Reasoning (16–24 GB) | 16–24 GB |
| `Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf` | 14.3 GB | Optional | Agentic Shell & Debugging | 20 GB+ |
| `Qwen3.5-27B-Q4_K_M.gguf` | 16.7 GB | Optional | Heavy Root-Cause Analysis | 24–32 GB |
| `GLM-4.7-Flash-Q4_K_M.gguf` | 18.3 GB | Optional | Fast Terminal Repair | 24 GB+ |
| `Qwen3-Coder-30B-A3B-Q4_K_M.gguf` | 18.6 GB | Optional | Scripts, Registry & Tool Calls | 32 GB+ |
| `Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf` | 22.9 GB | Optional | Long Crash & Event Logs | 32 GB+ |

---

## Offline Knowledge Base Playbooks (`agent/kb/`)

| File | Title | Scope |
| --- | --- | --- |
| `01_boot_and_bcd.md` | Boot & BCD Repair Playbook | UEFI/GPT `bcdboot`, Legacy MBR, `SrtTrail.txt` |
| `02_dism_sfc_updates.md` | Offline DISM, SFC & Update Rollback | `install.wim`/`esd` servicing, CBS package removal |
| `03_bsod_and_drivers.md` | BSOD Codes & Driver Disabling | Stop codes (`0xED`, `0x7B`, etc.) & offline `Start=4` |
| `04_bitlocker_accounts_hardware.md` | BitLocker, Passwords & Hardware Triage | `dislocker`, `manage-bde`, `chntpw`, SMART |
| `05_malware_and_recovery.md` | Malware, RAM & User Data Safety | ClamAV offline, Safe Mode, backups |
| `06_network_and_updates.md` | Drivers, Network & System Restore | Offline drivers and Windows System Restore |
| `07_dual_boot_windows_linux.md` | Dual-Boot Windows + Linux Safety | ESP backup, Fast Startup NTFS, WinRE, `efibootmgr` |
| `08_linux_repair.md` | Linux Boot, Filesystem & Package Repair | Safe `fsck`/`btrfs`, `fstab`/UUID, `apt`/`pacman`/`dnf`, GRUB/initramfs, LUKS/LVM, `/home` backup |
| `09_windows_server_repair.md` | Windows Server Identification & Recovery | Client vs. Server, RAID `drvload`, AD DS / DSRM / `NTDS`, Server ISO DISM, ReFS / Clusters |

---

## Exported USB Kit Layout

```text
<AI_DATA>/
├── START_HERE.txt
├── launch.sh                 # SystemRescue launcher (LF, auto --gui or --cli)
├── launch.bat                # Hiren's WinPE launcher (CRLF, auto --gui or --cli)
├── verify_usb.sh             # Pre-flight verification for Linux (LF)
├── verify_usb.ps1            # Pre-flight verification for Windows (CRLF)
├── agent/
│   ├── agent.py              # Offline diagnostic agent & local GUI HTTP server
│   ├── gui.html              # Zero-dependency browser interface
│   ├── active_case.json      # Created at runtime for cross-OS handoff
│   └── kb/
│       └── 01..09_*.md       # Bundled Markdown playbooks (BM25 section search)
├── bin/                      # User-staged llamafile, llamafile.exe, win_python/
├── models/                   # User-staged .gguf models
├── isos/                     # Optional Windows/Server ISOs for WinPE DISM mounting
├── db/clamav/                # Optional offline ClamAV .cvd databases
├── drivers/                  # Optional RAID/PERC/Smart Array drivers for WinPE drvload
└── backups/                  # Runtime backups, audit logs, and exported reports
```

---

## Safety Model

- **Read-Only First**: Partitions are mounted read-only during triage (`mount -o ro`, `dislocker` read-only loop, `cryptsetup open --readonly`).
- **Human-in-the-Loop Execution**: Every state-changing repair step is presented individually for approval (**Run Step / Skip / Abort Plan**).
- **High-Risk Guardrail**: Commands matching destructive patterns require typing uppercase **`CONFIRM`** (typing `yes` or clicking without `CONFIRM` will not execute them).
- **Local-Only GUI Server**: `agent/agent.py --gui` binds strictly to `127.0.0.1`, authenticates requests with a per-session random `X-Rescue-Token`, and runs with zero external network dependencies.
- **Audit Trail**: Actions, model switches, backups, and user approvals are appended to `session.log` and exported cleanly to Markdown reports.

---

## Development

### Prerequisites
- Node.js 20+ (or Bun)

### Commands
```bash
npm install      # Install dependencies
npm run dev      # Start Vite dev server on http://localhost:3000
npm run lint     # Type-check with TypeScript (tsc --noEmit)
npm run build    # Build production bundle into dist/
npm run preview  # Preview the production build
```

### Run with Docker
```bash
# Using Docker Compose (recommended)
docker compose up --build -d
# Open http://localhost:3000

# Or with Docker directly
docker build -t rescuedrive-studio .
docker run --rm -p 3000:8080 rescuedrive-studio
```

The container builds the static Vite bundle with `node:22-alpine` and serves it as a non-root user with `nginxinc/nginx-unprivileged:1.27-alpine` (healthcheck at `/healthz`).

### Source Structure
```text
src/
├── App.tsx                       # App shell, navigation, localStorage state & KB merging
├── types.ts                      # Shared TypeScript interfaces
├── data/
│   └── kitData.ts                # Assets, 10 LLM models, checklist, 9 KB playbooks, BIOS keys & matrix
├── utils/
│   ├── scriptGenerators.ts       # Generates agent.py, launchers, verify scripts & kit ZIP (jszip)
│   └── agentGuiTemplate.ts       # Generates standalone offline agent/gui.html
└── components/
    ├── DrivePlannerView.tsx      # Storage budget, ISO/model selection & agent config
    ├── ChecklistView.tsx         # 5-phase interactive build checklist
    ├── KnowledgeBaseView.tsx     # Markdown playbook viewer & editor
    ├── ScriptsExportView.tsx     # Generated file viewer, GUI iframe preview & ZIP export
    ├── FieldGuideView.tsx        # Boot keys, capability matrix & field safety cards
    └── CopyButton.tsx            # Clipboard helper button
```

---

## Current Limitations

- **Hardware RAID / Storage Controllers**: Servers using Dell PERC, HPE Smart Array, Broadcom MegaRAID, or Intel VMD may require manually staging vendor x64 drivers in `drivers/` and running `drvload` in WinPE before disks appear.
- **Windows Server Deep Recovery**: Core OS repairs, edition/role detection, and safety guidance are built in, but automated AD forest recovery, Failover Cluster eviction, and ReFS repair are intentionally not automated.
- **Specialized Linux Distros**: `openSUSE`, `NixOS`, `Gentoo`, `ZFS`, and `systemd-boot` / `rEFInd` systems can be inspected and backed up read-only, while step-by-step repair instructions currently focus on Debian/Ubuntu/Mint, Arch/Manjaro, and Fedora/RHEL.
- **Large Assets Not Bundled**: Boot ISOs, `llamafile`, embeddable Python, ClamAV databases, and `.gguf` weights must be downloaded separately from their official sources linked inside the planner.
