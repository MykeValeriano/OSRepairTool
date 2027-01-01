# RescueDrive — Offline AI-Powered OS Rescue Tool

**RescueDrive** is a 100% offline, human-approved **AI diagnostic and repair agent** that runs directly from a bootable dual-environment USB drive—no internet connection, no cloud APIs, and no manual troubleshooting commands required.

Powered by **`llamafile`** and quantized open-source **`.gguf` models** running on the target PC's CPU, the agent boots into both **SystemRescue 13.04 (Linux)** and **Hiren's BootCD PE x64 v2.0.3 (Windows 11 PE)** to inspect damaged machines, pinpoint root causes, back up user files, and propose step-by-step repairs where you approve, skip, or abort every single command.

*(This repository also includes **RescueDrive Studio**, the optional browser-based kit builder that lets you configure storage budgets, customize repair playbooks, and export the `.zip` bundle you copy onto the USB.)*

## Documentation

- **[Architecture](docs/ARCHITECTURE.md)** — AI agent runtime topology, tool-calling control loop, BM25 playbook retrieval, cross-OS handoff, model hot-swapping, and safety controls.
- **[Technical Specifications](docs/SPECS.md)** — Local HTTP API, full Linux/WinPE tool contracts, `active_case.json` schema, Windows Server detection rules, `DANGER_PATTERNS` guardrails, and kit builder config.
- **[Architecture & Flow Diagrams (SVG)](docs/DIAGRAMS.md)** — Vector diagrams covering the AI agent runtime, diagnostic/approval sequence, cross-OS lifecycle, model switching, Windows Server detection, guardrails, USB layout, and optional builder container.

---

## What the AI Rescue Tool Can Do

### Supported Operating Systems
- **Client Windows (Windows 10 / 11)**: Boot/BCD rebuilds, offline `DISM`/`SFC`, bad update rollback, BSOD minidump parsing, Event Viewer (`.evtx`) analysis, faulting `.sys` driver disabling (`Start=4`), BitLocker unlock, offline SAM inspection, registry hive backups, and personal file extraction.
- **Windows Server (2016 / 2019 / 2022 / 2025)**: Automatic **Client vs. Server** identification (`detect_windows_edition`) plus role detection for **Active Directory Domain Controllers (`NTDS\ntds.dit` / `SYSVOL`)**, **Hyper-V**, **IIS**, **Failover Clustering**, **DNS**, and **DHCP**. Enforces Server-safe rules (matching Windows Server ISOs for DISM, DSRM warnings, no `chkdsk /f` on ReFS/Cluster volumes, and `drvload` RAID driver guidance).
- **Linux (x86_64 `ext4` / `Btrfs` / `XFS`, LVM & LUKS)**: Read-only root mounting (with optional LUKS unlock), `/etc/os-release`, disk space, `/etc/fstab` vs. `blkid` UUID mismatch checks, `journalctl` / `syslog` / `messages` / `boot.log` analysis, interrupted package upgrade logs (`apt`/`pacman`/`dnf`), `/boot` kernel checks, and safe `/home` extraction via `rsync`. Step-by-step repair playbooks cover **Debian/Ubuntu/Mint**, **Arch/Manjaro**, and **Fedora/RHEL**.
- **Dual-Boot Windows + Linux**: Detects Linux EFI boot entries (`ubuntu`, `fedora`, `arch`, `debian`, `grub`, `systemd`, `opensuse`, `manjaro`, `refind`), warns to back up `EFI/` before bootloader edits, and prevents destructive `bootrec /fixmbr` runs on GPT/UEFI disks.

### Core AI Agent Capabilities
- **Zero-Command Natural-Language Workflow**: Start an automatic read-only hardware and OS check with one click (or describe symptoms in plain English). Slash commands exist only as optional shortcuts.
- **Offline Browser GUI (`agent/gui.html`) + CLI Fallback**: Pure HTML/CSS/JS served locally on `127.0.0.1:8787` with light/dark mode, collapsible tool traces, safe Markdown rendering, welcome starter cards, live saved-findings sidebar, and interactive **Run Step / Skip / Abort Plan** cards. Automatically uses `--gui` when a display is present and falls back to `--cli`.
- **In-GUI Model Switcher**: Top bar displays the active `.gguf` model filename and a **Switch** button opening a model picker with file size, **Best for:** task recommendations, and descriptions. Every assistant reply is stamped with the model that produced it, and switching cleanly restarts `llamafile` while preserving chat history and saved findings.
- **Cross-OS Case Persistence (`active_case.json`)**: When a repair spans both Linux and WinPE (e.g., SMART check + `/home` backup in Linux followed by `bcdboot`/`DISM` in WinPE), the agent tags steps by `target_os`, saves deferred steps to the USB, and resumes automatically after reboot.
- **Offline Knowledge Base Retrieval (BM25)**: Searches sectioned Markdown playbooks in `agent/kb/` locally to ground answers in verified procedures without blowing up small CPU context windows.
- **Full Data Extraction & Backups**: Backs up Windows registry hives (`SAM`, `SYSTEM`, `SOFTWARE`, `SECURITY`, `DEFAULT`), Windows profile folders (`Desktop`, `Documents`, `Pictures`, `Downloads`), and Linux `/home/<user>` directories (with path-traversal protection) directly to `AI_DATA/backups/`.

---

## Safety Model

Every design choice prioritizes protecting customer data and preventing unapproved disk changes:

1. **Read-Only First**: Partitions are mounted read-only during triage (`mount -o ro`, `dislocker` read-only loop, `cryptsetup open --readonly`).
2. **Human-in-the-Loop Approval**: No state-changing command executes without explicit per-step approval (**Run Step / Skip / Abort Plan**).
3. **High-Risk Guardrail (`CONFIRM`)**: Destructive command patterns (`diskpart clean`, `format X:`, `rm -rf`, `mkfs`, `dd of=/dev/`, `bcdedit /delete`, `remove-partition`/`clear-disk`, `cipher /w`) require typing exact uppercase **`CONFIRM`**.
4. **Local-Only Token Auth**: The GUI HTTP server binds strictly to `127.0.0.1` and requires a fresh per-session random `X-Rescue-Token` header on all `/api/*` routes.
5. **Path Validation**: Model switching validates `.gguf` files strictly inside `AI_DATA/models/`; Linux backups enforce `relative_to()` inside `/mnt/linux_ro/home/<user>`.
6. **Audit Trail**: Every prompt, tool event, backup, model switch, approval, decline, and command output is written to `session.log` and exportable to `backups/rescue_report_*.md`.

---

## Local LLM Model Catalog (`Q4_K_M` GGUF)

The agent automatically picks the best installed model for the target PC's RAM at launch, and you can hot-swap models anytime inside the GUI.

| Model File | Size | Default | Best For | Target RAM |
| --- | ---: | :---: | --- | --- |
| `Qwen3.5-4B-Q4_K_M.gguf` | 2.7 GB | Tier 1 | Fast 8 GB Triage | 8 GB |
| `Qwen3.5-9B-Q4_K_M.gguf` | 5.7 GB | Tier 2 | All-Rounder (16 GB) | 16 GB |
| `Qwen3.5-35B-A3B-Q4_K_M.gguf` | 20.0 GB | Tier 3 | Deep Diagnostics (32 GB+) | 32 GB+ |
| `NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf` | 2.9 GB | Optional | Low-RAM Reasoning (8 GB) | 8 GB |
| `gpt-oss-20b-Q4_K_M.gguf` | 12.1 GB | Optional | Multi-Step Reasoning (16–24 GB) | 16–24 GB |
| `Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf` | 14.3 GB | Optional | Agentic Shell & Debugging | 20 GB+ |
| `Qwen3.5-27B-Q4_K_M.gguf` | 16.7 GB | Optional | Heavy Root-Cause Analysis | 24–32 GB |
| `GLM-4.7-Flash-Q4_K_M.gguf` | 18.3 GB | Optional | Fast Terminal Repair | 24 GB+ |
| `Qwen3-Coder-30B-A3B-Q4_K_M.gguf` | 18.6 GB | Optional | Scripts, Registry & Tool Calls | 32 GB+ |
| `Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf` | 22.9 GB | Optional | Long Crash & Event Logs | 32 GB+ |

---

## Bundled Repair Playbooks (`agent/kb/`)

| File | Playbook | Coverage |
| --- | --- | --- |
| `01_boot_and_bcd.md` | Boot & BCD Repair | UEFI/GPT `bcdboot`, Legacy MBR, `SrtTrail.txt` |
| `02_dism_sfc_updates.md` | Offline DISM, SFC & Update Rollback | `install.wim`/`esd` servicing, CBS package removal |
| `03_bsod_and_drivers.md` | BSOD Codes & Driver Disabling | Stop codes (`0xED`, `0x7B`, etc.) & offline `Start=4` |
| `04_bitlocker_accounts_hardware.md` | BitLocker, Passwords & Hardware Triage | `dislocker`, `manage-bde`, `chntpw`, SMART |
| `05_malware_and_recovery.md` | Malware, RAM & User Data Safety | Offline ClamAV, Safe Mode, backups |
| `06_network_and_updates.md` | Drivers, Network & System Restore | Offline drivers and Windows System Restore |
| `07_dual_boot_windows_linux.md` | Dual-Boot Windows + Linux Safety | ESP backup, Fast Startup NTFS, WinRE, `efibootmgr` |
| `08_linux_repair.md` | Linux Boot, Filesystem & Package Repair | Safe `fsck`/`btrfs`, `fstab`/UUID, `apt`/`pacman`/`dnf`, GRUB/initramfs, LUKS/LVM, `/home` backup |
| `09_windows_server_repair.md` | Windows Server Identification & Recovery | Client vs. Server, RAID `drvload`, AD DS / DSRM / `NTDS`, Server ISO DISM, ReFS / Clusters |

---

## USB Drive Layout (256 GB+ Recommended)

1. **Ventoy Partition** — Bootable ISOs: `SystemRescue 13.04`, `Hiren's BootCD PE x64 v2.0.3`, optional `Windows 10/11`, `Windows Server`, and `MemTest86+`.
2. **`AI_DATA` Partition (exFAT)** — Shared read/write workspace used by both Linux and WinPE:

```text
AI_DATA/
├── START_HERE.txt
├── launch.sh                 # SystemRescue launcher (LF, auto --gui or --cli)
├── launch.bat                # Hiren's WinPE launcher (CRLF, auto --gui or --cli)
├── verify_usb.sh             # Pre-flight check for Linux (LF)
├── verify_usb.ps1            # Pre-flight check for Windows (CRLF)
├── agent/
│   ├── agent.py              # Offline AI agent, tool dispatcher & local GUI server
│   ├── gui.html              # Zero-dependency browser interface
│   ├── active_case.json      # Runtime cross-OS findings & pending steps
│   └── kb/01..09_*.md        # Bundled Markdown playbooks (BM25 search)
├── bin/                      # llamafile, llamafile.exe, win_python/
├── models/                   # Quantized .gguf models
├── isos/                     # Optional Windows / Server ISOs for WinPE DISM
├── db/clamav/                # Optional offline ClamAV .cvd signatures
├── drivers/                  # Optional RAID/PERC/Smart Array drivers (drvload)
└── backups/                  # Hives, user files, session.log & Markdown reports
```

---

## How to Use the AI Tool in the Field

1. Boot the target machine from the USB drive (Ventoy menu).
2. Choose **SystemRescue 13.04** (for hardware/SMART checks, failing disks, Linux repair, LUKS, or safe read-only extraction) or **Hiren's BootCD PE** (for Windows/Server boot repair, `DISM`/`SFC`, Event Viewer, BitLocker R/W, or RAID drivers).
3. Run **`launch.sh`** (Linux) or **`launch.bat`** (WinPE). The launcher picks the best `.gguf` model for the PC's RAM, starts `llamafile`, and opens the offline browser GUI automatically.
4. Click **Start Automatic Check** (or describe the problem in plain English), review the diagnosis, and approve, skip, or abort each step.
5. If steps require the companion OS, reboot into the other environment and relaunch—the agent automatically resumes from `active_case.json`.

---

## Companion Kit Builder (Optional Web Tool)

Once your USB is built, you **do not** need this web app to repair PCs. Use the included **RescueDrive Studio** SPA only when you want to calculate USB partition sizes, pick models, edit Markdown playbooks, preview `agent/gui.html`, or download a fresh customized `.zip` kit.

### Run Locally (Node.js 20+)
```bash
npm install
npm run dev       # http://localhost:3000
npm run lint      # Type-check (tsc --noEmit)
npm run build     # Production build into dist/
```

### Run with Docker
```bash
docker compose up --build -d   # http://localhost:3000 (container port 8080, /healthz)
```

---

## Current Limitations

- **Hardware RAID / Storage Controllers**: Servers using Dell PERC, HPE Smart Array, Broadcom MegaRAID, or Intel VMD may require staging vendor x64 drivers in `AI_DATA/drivers/` and loading them via `drvload` in WinPE before disks appear.
- **Windows Server Deep Recovery**: Automated AD forest recovery, Failover Cluster eviction, and ReFS repair are intentionally excluded for safety.
- **Specialized Linux Distros**: `openSUSE`, `NixOS`, `Gentoo`, `ZFS`, and `systemd-boot` / `rEFInd` setups can be inspected and backed up read-only; step-by-step repair playbooks currently focus on Debian/Ubuntu/Mint, Arch/Manjaro, and Fedora/RHEL.
- **Large Third-Party Assets Not Bundled**: Boot ISOs, `llamafile`, embeddable Python, ClamAV databases, and `.gguf` models are downloaded separately from their official sources.
