# RescueDrive Studio — Mermaid Diagrams

All diagrams below render natively on GitHub and any Mermaid-compatible Markdown viewer.

---

## 1. End-to-End System Architecture

```mermaid
flowchart TB
  subgraph Studio["Stage 1: RescueDrive Studio (Browser SPA)"]
    UI["React + Vite + Tailwind v4 UI"]
    LS[("localStorage\nrescuedrive_studio_v1")]
    KD["kitData.ts\n10 Models · 9 KB Playbooks · Checklist"]
    GEN["scriptGenerators.ts\n+ agentGuiTemplate.ts"]
    ZIP["JSZip Export\n(.zip Rescue Kit)"]

    UI <--> LS
    KD --> UI
    UI --> GEN
    GEN --> ZIP
  end

  subgraph USB["Stage 2: Bootable Dual-Partition USB"]
    VENTOY["Ventoy Partition\nSystemRescue · Hiren's PE · ISOs"]
    AIDATA["AI_DATA Partition (exFAT)\nbin/ · models/ · agent/ · kb/ · backups/"]
  end

  subgraph Target["Target Damaged Machine (Offline)"]
    LAUNCH["launch.sh / launch.bat\n(RAM & CPU Thread Detection)"]
    LLM["llamafile / llamafile.exe\n127.0.0.1:<serverPort>"]
    AGENT["agent/agent.py\nStdlib HTTP + Tool Dispatcher + BM25"]
    GUI["agent/gui.html\n127.0.0.1:8787 (X-Rescue-Token)"]
    CASE[("active_case.json\n+ session.log")]

    LAUNCH --> LLM
    LAUNCH --> AGENT
    AGENT <--> LLM
    AGENT <--> GUI
    AGENT <--> CASE
  end

  ZIP -->|"Extract to USB"| AIDATA
  VENTOY -->|"Boot Live OS"| LAUNCH
  AIDATA --> LAUNCH
```

---

## 2. USB Dual-Partition & Runtime Layout

```mermaid
flowchart LR
  USB["256 GB+ USB Drive"] --> P1["Partition 1: Ventoy\n(Bootable ISOs)"]
  USB --> P2["Partition 2: AI_DATA\n(exFAT Shared Workspace)"]

  P1 --> I1["SystemRescue 13.04 ISO"]
  P1 --> I2["Hiren's BootCD PE x64 ISO"]
  P1 --> I3["Windows 10/11 & MemTest86+ ISOs"]

  P2 --> B["bin/\nllamafile, llamafile.exe, win_python/"]
  P2 --> M["models/\n*.gguf (Q4_K_M)"]
  P2 --> A["agent/\nagent.py, gui.html, active_case.json"]
  P2 --> KB["agent/kb/\n01..09_*.md"]
  P2 --> X["isos/ · db/clamav/ · drivers/ · backups/"]
```

---

## 3. Offline Diagnostic & Approval-Gated Repair Sequence

```mermaid
sequenceDiagram
  actor Tech as Technician
  participant GUI as agent/gui.html
  participant API as agent.py (127.0.0.1:8787)
  participant LLM as llamafile (local GGUF)
  participant OS as Target Disks (RO → Approved RW)

  Tech->>GUI: Click "Start Automatic Check" or type symptom
  GUI->>API: POST /api/chat (X-Rescue-Token)
  API-->>GUI: 200 OK (worker started)
  API->>OS: Read-only triage sweep (SMART, volumes, EFI, partitions)
  OS-->>API: Diagnostic report
  API->>LLM: Messages + tool schemas
  LLM-->>API: Tool calls (inspect_windows / inspect_linux / search_kb)
  API->>OS: Mount RO & gather logs / minidumps / edition markers
  OS-->>API: Evidence + saved findings
  API->>LLM: Evidence
  LLM-->>API: submit_diagnosis_plan(root_cause, actions[])

  loop For each action targeting current OS
    API-->>GUI: active_plan step + risk level + danger flags
    alt High-risk command matched
      Tech->>GUI: Type uppercase CONFIRM + Click Run Step
    else Normal step
      Tech->>GUI: Click Run Step / Skip / Abort Plan
    end
    GUI->>API: POST /api/plan/action
    API->>OS: Execute approved command (logged to session.log)
    OS-->>API: Command output
  end

  API-->>GUI: Final summary + deferred cross-OS steps saved
```

---

## 4. Cross-OS Handoff Lifecycle (SystemRescue ↔ WinPE)

```mermaid
stateDiagram-v2
  [*] --> SystemRescue: Boot Linux Live ISO
  SystemRescue --> LinuxTriage: scan_system, smart_health, inspect_windows / inspect_linux
  LinuxTriage --> LinuxActions: Execute approved Linux steps\n(backups, fsck, GRUB, chntpw)
  LinuxActions --> DeferredCheck: Check pending_actions[]

  DeferredCheck --> ActiveCaseSaved: Steps tagged target_os="winpe" remain
  ActiveCaseSaved --> RebootToWinPE: Save findings & repairs to active_case.json
  RebootToWinPE --> WinPE: Boot Hiren's BootCD PE

  WinPE --> ResumePlan: Auto-load active_case.json
  ResumePlan --> WinPEActions: Execute approved WinPE steps\n(drvload RAID, bcdboot, DISM/SFC, disable_driver)
  WinPEActions --> DeferredToLinux: Any steps tagged target_os="linux"?

  DeferredToLinux --> SystemRescue: Yes — save & reboot to Linux
  DeferredToLinux --> ReportExport: No — export rescue_report.md
  DeferredCheck --> ReportExport: No deferred steps
  ReportExport --> [*]
```

---

## 5. Runtime Local LLM Model Switch Flow

```mermaid
sequenceDiagram
  actor Tech as Technician
  participant GUI as agent/gui.html (Modal)
  participant API as agent.py (/api/model/switch)
  participant FS as AI_DATA/models/
  participant LLM as Managed llamafile Process

  Tech->>GUI: Click "Switch" in top bar
  GUI-->>Tech: Show cards (filename, size, Best for:, description)
  Tech->>GUI: Select new .gguf model
  GUI->>API: POST /api/model/switch { filename }
  API->>FS: Validate target exists, parent == MODELS_DIR, suffix == .gguf
  alt Invalid path or missing file
    API-->>GUI: Report error, keep current model active
  else Valid .gguf model
    API->>LLM: Terminate previous llamafile process
    API->>LLM: Start llamafile --model <target> --threads <saved>
    loop Poll /health until ready
      API->>LLM: GET /health
      LLM-->>API: 200 OK
    end
    API-->>GUI: Update active_model; stamp future replies with new model
    Note over GUI,API: Chat history & active_case.json findings preserved
  end
```

---

## 6. Windows Client vs. Windows Server Detection Flow

```mermaid
flowchart TD
  Start["detect_windows_edition"] --> Env{"Current OS?"}
  Env -->|"SystemRescue Linux"| RO["Read /mnt/win_ro/Windows\n(hivexget if available)"]
  Env -->|"WinPE"| REG["reg load/query/unload\nSOFTWARE\\...\\CurrentVersion"]
  REG --> Fallback{"EditionID found?"}
  Fallback -->|"No"| DISM["dism /Image:X:\\ /Get-CurrentEdition"]
  Fallback -->|"Yes"| Markers
  DISM --> Markers
  RO --> Markers["Scan servicing/Packages\n+ Role & Shell Markers"]

  Markers --> Check{"InstallationType=Server\nOR ProductName contains Server\nOR EditionID starts with Server\nOR ServerManager.exe / Server pkgs\nOR AD DS / Cluster markers?"}
  Check -->|"Yes"| SRV["WINDOWS SERVER"]
  Check -->|"No"| HasMeta{"Any Client or Server\nmetadata found?"}
  HasMeta -->|"Yes"| CLI["CLIENT WINDOWS\n(Note Win11 if Build >= 22000)"]
  HasMeta -->|"No"| UNK["UNKNOWN\n(insufficient offline metadata)"]

  SRV --> Roles{"AD DS (NTDS/SYSVOL) found?"}
  Roles -->|"Yes"| DCWarn["CRITICAL: Domain Controller\nNo SAM reset · No stale snapshot\nUse DSRM & NTDS/SYSVOL backup"]
  Roles -->|"No"| SrvWarn["SAFETY: Match Windows Server ISO\nNo chkdsk /f on ReFS/Cluster\nCheck RAID drivers (drvload)"]
```

---

## 7. High-Risk Command Guardrail Gate

```mermaid
flowchart TD
  Cmd["Proposed Repair Command"] --> Scan["detect_danger(command)\nCheck 8 DANGER_PATTERNS"]
  Scan --> Hit{"Matched destructive\npattern?"}
  Hit -->|"No"| Normal["Standard Approval Card\n[Run Step] / [Skip] / [Abort]"]
  Normal --> NChoice{"User choice?"}
  NChoice -->|"Run / yes"| Exec["Execute & Audit Log"]
  NChoice -->|"Skip"| Skip["Log SKIPPED & Continue"]
  NChoice -->|"Abort"| Abort["Log ABORTED & Stop Plan"]

  Hit -->|"Yes"| High["High-Risk Red Card\nDisplay matched warnings"]
  High --> Draft["Require exact uppercase\nCONFIRM input"]
  Draft --> Valid{"confirm_text == 'CONFIRM'?"}
  Valid -->|"No"| Decline["Block execution & Log DECLINED"]
  Valid -->|"Yes"| Exec
```

---

## 8. Studio Container Build & Serving Flow

```mermaid
flowchart LR
  SRC["Cloned Repository\n(package.json, src/, vite.config.ts)"] --> BUILD["Stage 1: node:22-alpine\nnpm install && npm run build"]
  BUILD --> DIST["/app/dist\n(Static HTML/JS/CSS)"]
  DIST --> NGINX["Stage 2: nginx-unprivileged:1.27-alpine\nNon-root user · Port 8080"]
  NGINX --> HEALTH["GET /healthz → 200 ok"]
  NGINX --> BROWSER["User Browser\nhttp://localhost:3000\n(localStorage state + ZIP export)"]
```

