import { ChecklistItem, KbDocument, KitComponent, ScriptConfig } from '../types';

export const DEFAULT_SCRIPT_CONFIG: ScriptConfig = {
  volumeLabel: 'AI_DATA',
  serverPort: 8080,
  contextSize: 16384,
  gpuMode: 'disable',
  temperature: 0.2,
  topP: 0.9,
  repeatPenalty: 1.05,
  flashAttn: true,
  kvCacheQuant: 'q8_0',
  threads: 'auto',
  reasoningMode: 'structured',
  autoContextTrim: true,
  ramTierLargeMB: 28000,
  ramTierMediumMB: 13000,
  maxToolOutputChars: 7000,
  partitionStyle: 'GPT',
};

export const DRIVE_PRESETS_GB = [32, 64, 128, 256, 512, 1024] as const;

export const KIT_COMPONENTS: KitComponent[] = [
  {
    id: 'sysrescue',
    name: 'SystemRescue 13.04 (x86_64)',
    shortLabel: 'systemrescue-13.04-amd64.iso',
    category: 'iso',
    target: 'ventoy',
    destPath: 'Ventoy/systemrescue-13.04-amd64.iso',
    sizeGB: 1.38,
    required: true,
    defaultEnabled: true,
    description: 'Live Linux rescue environment with copytoram support, Python 3.14, rich, smartmontools, nvme-cli, chntpw, dislocker, ddrescue, and efibootmgr.',
    sourceLabel: 'system-rescue.org',
    sourceUrl: 'https://www.system-rescue.org/Download/',
  },
  {
    id: 'hbcd',
    name: "Hiren's BootCD PE x64 v2.0.3",
    shortLabel: 'HBCD_PE_x64_v2.0.3.iso',
    category: 'iso',
    target: 'ventoy',
    destPath: 'Ventoy/HBCD_PE_x64_v2.0.3.iso',
    sizeGB: 4.4,
    defaultEnabled: true,
    description: 'Windows 11 PE environment with Intel VMD, NVMe, and Wi-Fi drivers, DiskGenius, BOOTICE, CrystalDiskInfo, and native DISM/SFC/bcdboot.',
    sourceLabel: 'hirensbootcd.org',
    sourceUrl: 'https://www.hirensbootcd.org/download/',
  },
  {
    id: 'win11_iso',
    name: 'Windows 11 x64 Official ISO',
    shortLabel: 'Win11_x64.iso',
    category: 'iso',
    target: 'ventoy',
    destPath: 'Ventoy/Win11_x64.iso',
    sizeGB: 6.0,
    defaultEnabled: true,
    description: 'Bootable Windows 11 installer and clean recovery environment.',
    sourceLabel: 'microsoft.com',
    sourceUrl: 'https://www.microsoft.com/software-download/windows11',
  },
  {
    id: 'win10_iso',
    name: 'Windows 10 x64 Official ISO',
    shortLabel: 'Win10_x64.iso',
    category: 'iso',
    target: 'ventoy',
    destPath: 'Ventoy/Win10_x64.iso',
    sizeGB: 5.7,
    defaultEnabled: true,
    description: 'Bootable Windows 10 installer for legacy systems and offline repairs.',
    sourceLabel: 'microsoft.com',
    sourceUrl: 'https://www.microsoft.com/software-download/windows10',
  },
  {
    id: 'win11_dism_copy',
    name: 'Windows 11 ISO (AI_DATA DISM Copy)',
    shortLabel: 'isos/Win11_x64.iso',
    category: 'iso',
    target: 'ai_data',
    destPath: 'AI_DATA/isos/Win11_x64.iso',
    sizeGB: 6.0,
    defaultEnabled: true,
    minDriveGB: 128,
    description: "Accessible directly inside Hiren's PE even if Ventoy locks or hides its ISO partition. Double-click to mount for offline DISM /RestoreHealth.",
    sourceLabel: 'Local copy of Win11 ISO',
    sourceUrl: 'https://www.microsoft.com/software-download/windows11',
  },
  {
    id: 'memtest86plus',
    name: 'MemTest86+ v7.x (x86_64 ISO)',
    shortLabel: 'memtest86plus.iso',
    category: 'iso',
    target: 'ventoy',
    destPath: 'Ventoy/memtest86plus.iso',
    sizeGB: 0.02,
    defaultEnabled: true,
    description: 'Open-source bootable RAM tester to rule out faulty memory sticks before repairing PAGE_FAULT BSODs or filesystem corruption. On memtest.org, download the Linux ISO (64-bit) — not the Windows USB Installer — and extract the .iso if zipped.',
    sourceLabel: 'memtest.org',
    sourceUrl: 'https://www.memtest.org/',
  },
  {
    id: 'clamav_db',
    name: 'ClamAV Offline Signature Database',
    shortLabel: 'db/clamav/ (main/daily/bytecode.cvd)',
    category: 'runtime',
    target: 'ai_data',
    destPath: 'AI_DATA/db/clamav/',
    sizeGB: 0.35,
    defaultEnabled: false,
    description: 'Optional offline virus definitions so agent.py can run clamscan inside SystemRescue without an internet connection.',
    sourceLabel: 'clamav.net',
    sourceUrl: 'https://www.clamav.net/downloads',
  },
  {
    id: 'llamafile_thin',
    name: 'llamafile v0.10.6 (Thin CPU Build)',
    shortLabel: 'bin/llamafile (+ .exe copy)',
    category: 'runtime',
    target: 'ai_data',
    destPath: 'AI_DATA/bin/llamafile',
    sizeGB: 0.09,
    required: true,
    defaultEnabled: true,
    description: 'Portable Cosmopolitan single-binary LLM server copied into RAM at launch. Includes a renamed llamafile.exe copy for WinPE (~44 MB each).',
    sourceLabel: 'mozilla-ai/llamafile',
    sourceUrl: 'https://github.com/mozilla-ai/llamafile/releases',
  },
  {
    id: 'llamafile_full',
    name: 'llamafile Full (Vulkan/CUDA Libraries)',
    shortLabel: 'bin/llamafile (full)',
    category: 'runtime',
    target: 'ai_data',
    destPath: 'AI_DATA/bin/llamafile',
    sizeGB: 0.74,
    defaultEnabled: false,
    description: 'Optional larger binary replacing thin build if you plan to toggle GPU mode to auto on supported rescue machines (~370 MB each).',
    sourceLabel: 'mozilla-ai/llamafile',
    sourceUrl: 'https://github.com/mozilla-ai/llamafile/releases',
  },
  {
    id: 'win_python',
    name: 'Python 3.13.12 Embeddable (Windows x64)',
    shortLabel: 'bin/win_python/',
    category: 'runtime',
    target: 'ai_data',
    destPath: 'AI_DATA/bin/win_python/',
    sizeGB: 0.03,
    defaultEnabled: true,
    description: "Zero-install Python runtime for running the exact same agent.py inside Hiren's BootCD PE without modifying the ISO.",
    sourceLabel: 'python-3.13.12-embed-amd64.zip',
    sourceUrl: 'https://www.python.org/ftp/python/3.13.12/python-3.13.12-embed-amd64.zip',
  },
  {
    id: 'model_4b',
    name: 'Qwen3.5-4B (Q4_K_M)',
    shortLabel: 'Qwen3.5-4B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Qwen3.5-4B-Q4_K_M.gguf',
    sizeGB: 2.7,
    required: true,
    defaultEnabled: true,
    minRamMB: 0,
    recommendedFor: 'Fast 8 GB Triage',
    description: 'Tier 1 baseline model for 8 GB RAM host PCs. Fast CPU inference and compact footprint alongside SystemRescue copytoram.',
    sourceLabel: 'unsloth/Qwen3.5-4B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/tree/main',
  },
  {
    id: 'model_9b',
    name: 'Qwen3.5-9B (Q4_K_M)',
    shortLabel: 'Qwen3.5-9B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Qwen3.5-9B-Q4_K_M.gguf',
    sizeGB: 5.7,
    defaultEnabled: true,
    minRamMB: 13000,
    recommendedFor: 'All-Rounder (16 GB)',
    description: 'Tier 2 balanced model for 16 GB RAM host PCs. Strong tool-calling reliability and deeper log interpretation.',
    sourceLabel: 'unsloth/Qwen3.5-9B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/tree/main',
  },
  {
    id: 'model_35b_moe',
    name: 'Qwen3.5-35B-A3B MoE (Q4_K_M)',
    shortLabel: 'Qwen3.5-35B-A3B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Qwen3.5-35B-A3B-Q4_K_M.gguf',
    sizeGB: 20.0,
    defaultEnabled: true,
    minRamMB: 28000,
    recommendedFor: 'Deep Diagnostics (32 GB+)',
    description: 'Tier 3 Mixture-of-Experts model for 32 GB+ RAM PCs. Only ~3B active parameters per token, delivering high reasoning quality at fast CPU speeds.',
    sourceLabel: 'unsloth/Qwen3.5-35B-A3B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3.5-35B-A3B-GGUF/tree/main',
  },
  {
    id: 'model_gptoss_20b',
    name: 'gpt-oss-20b MoE (Q4_K_M)',
    shortLabel: 'gpt-oss-20b-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/gpt-oss-20b-Q4_K_M.gguf',
    sizeGB: 12.1,
    defaultEnabled: false,
    minRamMB: 16000,
    recommendedFor: 'Multi-Step Reasoning (16–24 GB)',
    description: 'Optional high-reasoning MoE model (~3.6B active parameters per token) for 16–24 GB PCs. Runs near 4B CPU speed with sharper multi-step diagnostics.',
    sourceLabel: 'unsloth/gpt-oss-20b-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/gpt-oss-20b-GGUF/tree/main',
  },
  {
    id: 'model_qwen3_coder_30b',
    name: 'Qwen3-Coder-30B-A3B MoE (Q4_K_M)',
    shortLabel: 'Qwen3-Coder-30B-A3B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Qwen3-Coder-30B-A3B-Q4_K_M.gguf',
    sizeGB: 18.6,
    defaultEnabled: false,
    minRamMB: 28000,
    recommendedFor: 'Scripts, Registry & Tool Calls',
    description: 'Optional specialist MoE model (~3.3B active parameters) tuned for reliable JSON tool calling, PowerShell, batch scripts, and registry analysis.',
    sourceLabel: 'unsloth/Qwen3-Coder-30B-A3B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3-Coder-30B-A3B-GGUF/tree/main',
  },
  {
    id: 'model_nemotron_4b',
    name: 'Nemotron-3-Nano-4B (Q4_K_M)',
    shortLabel: 'NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf',
    sizeGB: 2.9,
    defaultEnabled: false,
    minRamMB: 0,
    recommendedFor: 'Low-RAM Reasoning (8 GB)',
    description: 'Optional compact NVIDIA hybrid Mamba-2/Attention model for 8 GB RAM laptops. Unified reasoning mode for fast edge triage.',
    sourceLabel: 'unsloth/NVIDIA-Nemotron-3-Nano-4B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/NVIDIA-Nemotron-3-Nano-4B-GGUF/tree/main',
  },
  {
    id: 'model_devstral_24b',
    name: 'Devstral-Small-2-24B-Instruct (Q4_K_M)',
    shortLabel: 'Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf',
    sizeGB: 14.3,
    defaultEnabled: false,
    minRamMB: 20000,
    recommendedFor: 'Agentic Shell & Debugging',
    description: "Optional Mistral agentic engineering model built for multi-step tool loops, scripts, and terminal debugging (dense 24B, slower on CPU than MoE).",
    sourceLabel: 'unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF/tree/main',
  },
  {
    id: 'model_qwen35_27b',
    name: 'Qwen3.5-27B (Q4_K_M)',
    shortLabel: 'Qwen3.5-27B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Qwen3.5-27B-Q4_K_M.gguf',
    sizeGB: 16.7,
    defaultEnabled: false,
    minRamMB: 24000,
    recommendedFor: 'Heavy Root-Cause Analysis',
    description: 'Optional dense mid-size upgrade over Qwen3.5-9B with stronger diagnostic reasoning on 24–32 GB RAM machines.',
    sourceLabel: 'unsloth/Qwen3.5-27B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3.5-27B-GGUF/tree/main',
  },
  {
    id: 'model_glm47_flash',
    name: 'GLM-4.7-Flash MoE (Q4_K_M)',
    shortLabel: 'GLM-4.7-Flash-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/GLM-4.7-Flash-Q4_K_M.gguf',
    sizeGB: 18.3,
    defaultEnabled: false,
    minRamMB: 24000,
    recommendedFor: 'Fast Terminal Repair',
    description: 'Optional fast MoE reasoning model (~3B active parameters) optimized for terminal troubleshooting and multi-step agent recovery.',
    sourceLabel: 'unsloth/GLM-4.7-Flash-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/GLM-4.7-Flash-GGUF/tree/main',
  },
  {
    id: 'model_nemotron_30b',
    name: 'Nemotron-3-Nano-30B-A3B MoE (Q4_K_M)',
    shortLabel: 'Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf',
    category: 'model',
    target: 'ai_data',
    destPath: 'AI_DATA/models/Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf',
    sizeGB: 22.9,
    defaultEnabled: false,
    minRamMB: 28000,
    recommendedFor: 'Long Crash & Event Logs',
    description: 'Optional NVIDIA hybrid MoE (~3B active parameters) built for deep reasoning and very long system logs at fast CPU speed on 32 GB+ RAM.',
    sourceLabel: 'unsloth/Nemotron-3-Nano-30B-A3B-GGUF (Files)',
    sourceUrl: 'https://huggingface.co/unsloth/Nemotron-3-Nano-30B-A3B-GGUF/tree/main',
  },
];

export const PHASE_LABELS: Record<1 | 2 | 3 | 4 | 5, { title: string; subtitle: string }> = {
  1: { title: 'Phase 1: Downloads & Assets', subtitle: 'Automated (or auto-guided) by RescueDrive_Setup — manual reference links below.' },
  2: { title: 'Phase 2: Ventoy Partitioning', subtitle: 'Automated by RescueDrive_Setup — manual instructions below if partitioning yourself.' },
  3: { title: 'Phase 3: Populate Drive & Kit', subtitle: 'Automated by RescueDrive_Setup (kit is embedded inside the installer) — manual fallback below.' },
  4: { title: 'Phase 4: First-Boot Verification', subtitle: 'Physical step: test both Linux and WinPE boot modes on a VM or spare laptop.' },
  5: { title: 'Phase 5: Field Safety Checks', subtitle: 'Confirm encryption, firmware, and backup readiness before live rescues.' },
};

export const INITIAL_CHECKLIST: ChecklistItem[] = [
  {
    id: 'dl_ventoy',
    phase: 1,
    title: 'Download Ventoy 1.1.19+',
    detail: 'Under Assets, grab ventoy-x.x.xx-windows.zip (or linux.tar.gz) to create the multiboot drive.',
    url: 'https://github.com/ventoy/Ventoy/releases',
    urlLabel: 'Ventoy Releases',
    sizeLabel: '~20 MB',
  },
  {
    id: 'dl_sysrescue',
    phase: 1,
    title: 'Download SystemRescue 13.04 ISO',
    detail: 'Pick the 64-bit (amd64) ISO. Includes Python 3.14, rich, smartmontools, nvme-cli, chntpw, dislocker, and ddrescue.',
    url: 'https://www.system-rescue.org/Download/',
    urlLabel: 'SystemRescue Downloads',
    sizeLabel: '1.38 GB',
    requiresComponentId: 'sysrescue',
  },
  {
    id: 'dl_hbcd',
    phase: 1,
    title: "Download Hiren's BootCD PE x64 v2.0.3",
    detail: 'Scroll to the Filename link (HBCD_PE_x64.iso). Windows 11 PE rescue environment with Intel VMD, NVMe, and Wi-Fi drivers built in.',
    url: 'https://www.hirensbootcd.org/download/',
    urlLabel: "Hiren's PE Download",
    sizeLabel: '4.40 GB',
    requiresComponentId: 'hbcd',
  },
  {
    id: 'dl_win11',
    phase: 1,
    title: 'Download Official Windows 11 x64 ISO',
    detail: 'Choose "Download Windows 11 Disk Image (ISO) for x64 devices". Used for clean reinstalls and offline DISM /RestoreHealth.',
    url: 'https://www.microsoft.com/software-download/windows11',
    urlLabel: 'Microsoft Win11 ISO',
    sizeLabel: '6.0 GB',
    requiresComponentId: 'win11_iso',
  },
  {
    id: 'dl_win10',
    phase: 1,
    title: 'Download Official Windows 10 x64 ISO',
    detail: 'Used for Windows 10 systems requiring offline DISM servicing or recovery. Tip: on Windows browsers, use Media Creation Tool to save an ISO.',
    url: 'https://www.microsoft.com/software-download/windows10',
    urlLabel: 'Microsoft Win10 ISO',
    sizeLabel: '5.7 GB',
    requiresComponentId: 'win10_iso',
  },
  {
    id: 'dl_llamafile',
    phase: 1,
    title: 'Download llamafile v0.10.6+ binary',
    detail: 'Expand Assets and download llamafile-thin (CPU-only, fast RAM copy) or the full Vulkan/CUDA binary — no model weights needed inside.',
    url: 'https://github.com/mozilla-ai/llamafile/releases',
    urlLabel: 'llamafile Releases',
    sizeLabel: '44–370 MB',
  },
  {
    id: 'dl_winpy',
    phase: 1,
    title: 'Download Python 3.13.12 Embeddable (64-bit)',
    detail: "Direct official ZIP (python-3.13.12-embed-amd64.zip). Unzip into AI_DATA/bin/win_python/ to run agent.py inside Hiren's BootCD PE.",
    url: 'https://www.python.org/ftp/python/3.13.12/python-3.13.12-embed-amd64.zip',
    urlLabel: 'Python 3.13.12 Embeddable ZIP',
    sizeLabel: '~10.4 MB',
    requiresComponentId: 'win_python',
  },
  {
    id: 'dl_memtest',
    phase: 1,
    title: 'Download MemTest86+ Linux ISO (64-bit)',
    detail: 'Choose the Linux ISO (64-bit) — NOT the Windows USB Installer. Unzip if it ends in .iso.zip and copy the .iso onto Ventoy as memtest86plus.iso. It tests RAM before any OS boots, so it works on Windows, Windows Server, and Linux.',
    url: 'https://www.memtest.org/',
    urlLabel: 'MemTest86+ Downloads',
    sizeLabel: '~20 MB',
    requiresComponentId: 'memtest86plus',
  },
  {
    id: 'dl_clamav',
    phase: 1,
    title: 'Download ClamAV offline signature files',
    detail: 'Save main.cvd, daily.cvd, and bytecode.cvd into AI_DATA/db/clamav/ for offline Linux malware scans (use freshclam or ClamAV database mirrors).',
    url: 'https://www.clamav.net/downloads',
    urlLabel: 'ClamAV Downloads',
    sizeLabel: '~350 MB',
    requiresComponentId: 'clamav_db',
  },
  {
    id: 'dl_model_4b',
    phase: 1,
    title: 'Download Qwen3.5-4B-Q4_K_M.gguf',
    detail: 'Baseline Tier 1 model for 8 GB RAM systems. Link opens Files directly — click the download icon next to Qwen3.5-4B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '2.7 GB',
    requiresComponentId: 'model_4b',
  },
  {
    id: 'dl_model_9b',
    phase: 1,
    title: 'Download Qwen3.5-9B-Q4_K_M.gguf',
    detail: 'Tier 2 all-rounder automatically chosen on 16 GB RAM PCs. Click the download icon next to Qwen3.5-9B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '5.7 GB',
    requiresComponentId: 'model_9b',
  },
  {
    id: 'dl_model_35b',
    phase: 1,
    title: 'Download Qwen3.5-35B-A3B-Q4_K_M.gguf',
    detail: 'Tier 3 MoE model automatically chosen on 32 GB+ RAM PCs. Click the download icon next to Qwen3.5-35B-A3B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Qwen3.5-35B-A3B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '20.0 GB',
    requiresComponentId: 'model_35b_moe',
  },
  {
    id: 'dl_model_gptoss_20b',
    phase: 1,
    title: 'Download gpt-oss-20b-Q4_K_M.gguf',
    detail: 'Optional high-reasoning MoE model for 16–24 GB RAM systems. Click the download icon next to gpt-oss-20b-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/gpt-oss-20b-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '12.1 GB',
    requiresComponentId: 'model_gptoss_20b',
  },
  {
    id: 'dl_model_coder_30b',
    phase: 1,
    title: 'Download Qwen3-Coder-30B-A3B-Q4_K_M.gguf',
    detail: 'Optional tool-calling and scripting specialist MoE model for 32 GB+ RAM. Click the download icon next to Qwen3-Coder-30B-A3B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Qwen3-Coder-30B-A3B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '18.6 GB',
    requiresComponentId: 'model_qwen3_coder_30b',
  },
  {
    id: 'dl_model_nemotron_4b',
    phase: 1,
    title: 'Download NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf',
    detail: 'Optional low-RAM reasoning model for 8 GB laptops. Click the download icon next to NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/NVIDIA-Nemotron-3-Nano-4B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '2.9 GB',
    requiresComponentId: 'model_nemotron_4b',
  },
  {
    id: 'dl_model_devstral_24b',
    phase: 1,
    title: 'Download Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf',
    detail: 'Optional agentic shell and debugging model for 20 GB+ RAM. Click the download icon next to Devstral-Small-2-24B-Instruct-2512-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '14.3 GB',
    requiresComponentId: 'model_devstral_24b',
  },
  {
    id: 'dl_model_qwen35_27b',
    phase: 1,
    title: 'Download Qwen3.5-27B-Q4_K_M.gguf',
    detail: 'Optional dense heavy root-cause model for 24–32 GB RAM. Click the download icon next to Qwen3.5-27B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Qwen3.5-27B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '16.7 GB',
    requiresComponentId: 'model_qwen35_27b',
  },
  {
    id: 'dl_model_glm47_flash',
    phase: 1,
    title: 'Download GLM-4.7-Flash-Q4_K_M.gguf',
    detail: 'Optional fast MoE terminal repair model for 24 GB+ RAM. Click the download icon next to GLM-4.7-Flash-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/GLM-4.7-Flash-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '18.3 GB',
    requiresComponentId: 'model_glm47_flash',
  },
  {
    id: 'dl_model_nemotron_30b',
    phase: 1,
    title: 'Download Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf',
    detail: 'Optional long-context crash/event log MoE model for 32 GB+ RAM. Click the download icon next to Nemotron-3-Nano-30B-A3B-Q4_K_M.gguf.',
    url: 'https://huggingface.co/unsloth/Nemotron-3-Nano-30B-A3B-GGUF/tree/main',
    urlLabel: 'GGUF Files (Hugging Face)',
    sizeLabel: '22.9 GB',
    requiresComponentId: 'model_nemotron_30b',
  },
  {
    id: 'part_backup',
    phase: 2,
    title: 'Back up existing data on the USB drive',
    detail: 'Installing Ventoy erases the entire target USB flash drive.',
  },
  {
    id: 'part_ventoy_opts',
    phase: 2,
    title: 'Reserve space for Partition 2 (AI_DATA) in Ventoy2Disk',
    detail: 'Open Option → Partition Configuration, enable "Preserve some space at the bottom of the disk", and paste the exact MB figure from Drive Planner. After installing, this block will appear as unallocated/free space — that is expected and becomes ALL of your AI_DATA partition.',
  },
  {
    id: 'part_style',
    phase: 2,
    title: 'Select partition style and install Ventoy',
    detail: 'Choose Option → Partition Style → GPT (recommended for modern UEFI PCs; Legacy BIOS remains supported), then click Install. Ventoy creates Partition 1 (Ventoy) plus a tiny hidden ~32 MB VTOYEFI partition — leave both untouched.',
  },
  {
    id: 'part_format_exfat',
    phase: 2,
    title: 'Format 100% of the reserved unallocated space as exFAT',
    detail: 'Use the ENTIRE unallocated block for ONE partition labeled exactly to match your Drive Planner volume label (default: AI_DATA) — leave 0 GB unallocated and do NOT create a 3rd partition for backups. Windows: Win+X → Disk Management → right-click Unallocated → New Simple Volume → exFAT. Ubuntu/Linux: run "sudo apt install -y exfatprogs", reopen Disks → click Free Space → "+" → full size → Type: Other → exFAT.',
  },
  {
    id: 'stage_isos',
    phase: 3,
    title: 'Copy bootable ISOs onto the Ventoy partition',
    detail: 'Drop SystemRescue, Hiren’s PE, and Windows ISOs into the root of the Ventoy partition.',
    destination: 'Ventoy/',
  },
  {
    id: 'stage_zip',
    phase: 3,
    title: 'Extract exported RescueDrive kit ZIP onto AI_DATA',
    detail: 'Skipped automatically if you ran RescueDrive_Setup (the kit is embedded inside it). Otherwise click Download Kit (.zip) in the top bar and extract it to the root of AI_DATA.',
    destination: 'AI_DATA/',
  },
  {
    id: 'stage_llamafile',
    phase: 3,
    title: 'Stage llamafile and llamafile.exe copy',
    detail: 'Place llamafile in bin/llamafile and duplicate it as bin/llamafile.exe so both Linux and WinPE can launch it.',
    destination: 'AI_DATA/bin/',
  },
  {
    id: 'stage_winpy',
    phase: 3,
    title: 'Unzip Python Embeddable into bin/win_python/',
    detail: 'Ensure python.exe sits directly inside bin/win_python/python.exe.',
    destination: 'AI_DATA/bin/win_python/',
    requiresComponentId: 'win_python',
  },
  {
    id: 'stage_models',
    phase: 3,
    title: 'Copy GGUF model files into models/',
    detail: 'Keep the exact Qwen3.5 filenames containing 4B, 9B, or 35B so RAM auto-selection picks the optimal tier.',
    destination: 'AI_DATA/models/',
  },
  {
    id: 'stage_dism_copy',
    phase: 3,
    title: 'Copy Win11 ISO into AI_DATA/isos/ for WinPE mounting',
    detail: "Ensures you can double-click and mount install.wim/install.esd directly inside Hiren's PE.",
    destination: 'AI_DATA/isos/',
    requiresComponentId: 'win11_dism_copy',
  },
  {
    id: 'stage_clamav',
    phase: 3,
    title: 'Copy ClamAV .cvd files into AI_DATA/db/clamav/',
    detail: 'Enables offline clamscan runs from agent.py inside SystemRescue.',
    destination: 'AI_DATA/db/clamav/',
    requiresComponentId: 'clamav_db',
  },
  {
    id: 'stage_verify_usb',
    phase: 3,
    title: 'Run verify_usb.ps1 or verify_usb.sh pre-flight check',
    detail: 'Runs automatically at the end of RescueDrive_Setup. Re-run manually anytime to confirm every binary, model, and playbook is intact with SHA256 hashes.',
    destination: 'AI_DATA/',
  },
  {
    id: 'verify_linux',
    phase: 4,
    title: 'Boot SystemRescue with copytoram and run launch.sh',
    detail: 'Mount /dev/disk/by-label/AI_DATA, run bash /mnt/ai/launch.sh, and test scan_system + search_kb.',
  },
  {
    id: 'verify_winpe',
    phase: 4,
    title: "Boot Hiren's PE and run launch.bat",
    detail: 'Confirm PowerShell RAM detection works, llamafile.exe starts cleanly, and Python lists WinPE tools.',
    requiresComponentId: 'hbcd',
  },
  {
    id: 'verify_zip_cleanup',
    phase: 4,
    title: 'Verify exFAT label matches launch scripts',
    detail: 'Confirm the Linux mount command uses the exact same label formatted in Phase 2.',
  },
  {
    id: 'safe_secureboot',
    phase: 5,
    title: 'Confirm Secure Boot MOK enrollment workflow',
    detail: "Ventoy can enroll its MOK key on first UEFI boot, and Hiren's PE v2.0.3 supports Secure Boot out of the box.",
  },
  {
    id: 'safe_bitlocker',
    phase: 5,
    title: 'Prepare BitLocker 48-digit recovery procedure',
    detail: 'Always check lsblk or manage-bde first and obtain the owner’s 48-digit key before attempting mounts or repairs.',
  },
  {
    id: 'safe_backups',
    phase: 5,
    title: 'Keep AI_DATA/backups/ clean between repair jobs',
    detail: 'Archive or wipe client registry hives and crash dumps after each completed rescue.',
  },
];

export const DEFAULT_KB_DOCUMENTS: KbDocument[] = [
  {
    id: 'kb_boot_bcd',
    filename: '01_boot_and_bcd.md',
    title: 'Boot & BCD Repair Playbook',
    summary: 'SrtTrail.txt decoding, UEFI/GPT bcdboot rebuild, and Legacy MBR bootrec commands.',
    content: `# Windows Boot & BCD Repair Playbook

## 1. SrtTrail.txt Analysis
Check \`Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt\`.
- "Boot critical file X is corrupt" -> Boot WinPE, run \`sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows\` or replace the specific \`.sys\` file, or uninstall recent update via DISM.
- "A recent driver installation or upgrade may be preventing the system from starting" -> Disable the named driver in offline Registry \`SYSTEM\\CurrentControlSet\\Services\\<DriverName>\` by setting \`Start = 4\`.
- "Registry is corrupt" -> Check \`Windows\\System32\\config\\RegBack\` or restore from \`AI_DATA\\backups\`.

## 2. UEFI / GPT Bootloader Repair (Run in WinPE)
1. Identify the Windows drive (e.g. \`C:\`) and the FAT32 EFI System Partition (100-500 MB) using \`diskpart\` -> \`list vol\`.
2. Assign letter \`S:\` to the EFI partition if it has none:
   \`select vol <N>\` -> \`assign letter=S\` -> \`exit\`
3. Back up old BCD if present:
   \`copy S:\\EFI\\Microsoft\\Boot\\BCD S:\\EFI\\Microsoft\\Boot\\BCD.bak\`
4. Rebuild UEFI boot files:
   \`bcdboot C:\\Windows /s S: /f UEFI\`
5. Ensure UEFI NVRAM entry exists (Linux \`efibootmgr -v\` or WinPE \`bcdedit /enum firmware\`).

## 3. Legacy BIOS / MBR Boot Repair (Run in WinPE)
\`bootrec /fixmbr\`
\`bootrec /fixboot\`
\`bootrec /scanos\`
\`bootrec /rebuildbcd\`
If \`/fixboot\` returns "Access is denied", run \`bootsect /nt60 SYS /mbr\` or re-format the System Reserved partition if needed.`,
  },
  {
    id: 'kb_dism_sfc',
    filename: '02_dism_sfc_updates.md',
    title: 'Offline DISM, SFC & Update Rollback',
    summary: 'Offline SFC, WIM/ESD DISM /RestoreHealth without internet, and removing bad KB packages.',
    content: `# Offline DISM, SFC & Bad Update Rollback (WinPE)

## 1. Offline SFC (System File Checker)
Run from WinPE after confirming Windows drive letter (e.g. \`C:\`):
\`sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows\`

## 2. Offline DISM RestoreHealth (No Internet Required)
First mount the matching Windows ISO (Win10 or Win11) in Hiren's PE (right-click ISO -> Mount, or Explorer double-click). Suppose it mounts as \`E:\`.
1. Check whether \`E:\\sources\\install.wim\` or \`E:\\sources\\install.esd\` exists, and list indexes:
   \`dism /Get-WimInfo /WimFile:E:\\sources\\install.wim\`
   (Match the index to the installed Windows edition: Home=1, Pro=6, etc.)
2. Run offline repair with a scratch directory on a writable drive (e.g. \`X:\\scratch\` or \`AI_DATA\\backups\\scratch\`):
   - For WIM: \`DISM /Image:C:\\ /Cleanup-Image /RestoreHealth /Source:wim:E:\\sources\\install.wim:1 /LimitAccess /ScratchDir:C:\\Windows\\Temp\`
   - For ESD: \`DISM /Image:C:\\ /Cleanup-Image /RestoreHealth /Source:esd:E:\\sources\\install.esd:1 /LimitAccess /ScratchDir:C:\\Windows\\Temp\`
3. Re-run \`sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows\` afterward.

## 3. Roll Back a Boot-Looping Windows Update
1. List installed packages by date:
   \`dism /Image:C:\\ /Get-Packages /Format:Table\`
2. Revert pending actions first if stuck configuring updates:
   \`dism /Image:C:\\ /Cleanup-Image /RevertPendingActions\`
3. Remove a specific broken KB package:
   \`dism /Image:C:\\ /Remove-Package /PackageName:<Exact_Package_Identity>\``,
  },
  {
    id: 'kb_bsod_drivers',
    filename: '03_bsod_and_drivers.md',
    title: 'BSOD Codes & Driver Disabling',
    summary: 'Stop code triage (0xED, 0x7B, 0xEF, 0x74, 0x50, 0x116) and offline registry hive edits.',
    content: `# BSOD Bugcheck Codes & Driver Troubleshooting

- **0x000000ED UNMOUNTABLE_BOOT_VOLUME**: Usually NTFS filesystem corruption or failing SSD. Check SMART first! If SMART is healthy, run \`chkdsk C: /f\` in WinPE (or \`ntfsfix -d\` on Linux only as last resort; WinPE \`chkdsk\` is much safer).
- **0x0000007B INACCESSIBLE_BOOT_DEVICE**: Storage controller mismatch (AHCI vs RAID/Intel VMD in BIOS), corrupted \`storahci.sys\`/\`iaStorVD.sys\`, or broken BCD. Check BIOS SATA mode and \`SrtTrail.txt\`.
- **0x000000EF CRITICAL_PROCESS_DIED** / **0x00000074 BAD_SYSTEM_CONFIG_INFO**: Corrupt registry hive (\`SYSTEM\`/\`SOFTWARE\`) or missing core system binary (\`csrss.exe\`, \`wininit.exe\`). Run offline DISM + SFC, and check BCD \`osdevice\`/\`device\` paths.
- **0x00000050 PAGE_FAULT_IN_NONPAGED_AREA** / **0x00000116 VIDEO_TDR_FAILURE**: Faulty RAM (run MemTest86), failing GPU driver (\`nvlddmkm.sys\`, \`amdkmdag.sys\`), or bad antivirus filter driver.

## Disabling a Faulting Driver Offline (WinPE)
1. \`reg load HKLM\\OFFLINE_SYS C:\\Windows\\System32\\config\\SYSTEM\`
2. Inspect \`HKLM\\OFFLINE_SYS\\ControlSet001\\Services\\<DriverName>\`
3. Disable it (\`4\` = Disabled):
   \`reg add "HKLM\\OFFLINE_SYS\\ControlSet001\\Services\\<DriverName>" /v Start /t REG_DWORD /d 4 /f\`
4. MUST unload hive when finished:
   \`reg unload HKLM\\OFFLINE_SYS\``,
  },
  {
    id: 'kb_bitlocker_hw',
    filename: '04_bitlocker_accounts_hardware.md',
    title: 'BitLocker, Passwords & Hardware Triage',
    summary: 'Dislocker/manage-bde unlocking, chntpw local password clears, and SMART stop rules.',
    content: `# BitLocker, Local Passwords & Hardware Triage

## 1. BitLocker Encrypted Drives
- Linux \`lsblk -f\` shows \`BitLocker\`. You CANNOT read or repair without the 48-digit Recovery Key.
- Linux unlock: \`mkdir -p /mnt/dislocker /mnt/win_ro && dislocker -V /dev/nvme0n1p3 -p<48-DIGIT-KEY> -- /mnt/dislocker && mount -o loop,ro /mnt/dislocker/dislocker-file /mnt/win_ro\`
- WinPE unlock: \`manage-bde -unlock C: -RecoveryPassword <48-DIGIT-KEY>\`

## 2. Local Windows Password Reset / Account Unlock (Linux)
- Backup \`Windows/System32/config/SAM\` to \`AI_DATA/backups/\` FIRST.
- Inspect accounts: \`chntpw -l /mnt/win_rw/Windows/System32/config/SAM\`
- Clear password / unlock / promote to Admin: \`chntpw -u <Username> /mnt/win_rw/Windows/System32/config/SAM\` (interactive)
- Note: Does not work for Microsoft Online Accounts; only local accounts (you can enable/unlock the built-in \`Administrator\` account to regain local access).

## 3. Hardware Failure Signs (STOP OS REPAIRS)
- \`smartctl\` shows \`Media and Data Integrity Errors > 0\`, \`Reallocated_Sector_Ct > 0\`, \`Critical Warning != 0x00\`, or drive drops offline (\`dmesg\` I/O errors).
- Immediately switch to data recovery: \`ddrescue -f -n /dev/nvme0n1 /mnt/ai/backups/disk.img /mnt/ai/backups/disk.log\``,
  },
  {
    id: 'kb_malware_recovery',
    filename: '05_malware_and_recovery.md',
    title: 'Malware, RAM & User Data Safety',
    summary: 'User profile backup rules, offline ClamAV scanning, MemTest86+ triggers, and Safe Mode boot.',
    content: `# Malware, RAM Diagnostics & User Data Safety

## 1. User Data First (Before Risky Repairs)
Always back up irreplaceable user folders (\`Desktop\`, \`Documents\`, \`Pictures\`, \`Downloads\`) using the \`backup_user_data\` tool to \`AI_DATA/backups/\` before running \`chkdsk /f\`, registry edits, or Windows reset/reinstall.

## 2. Offline Malware Scanning
- **Linux (SystemRescue):** If offline signatures exist in \`AI_DATA/db/clamav/\`, run:
  \`clamscan --database=<AI_DATA>/db/clamav -r -i /mnt/win_ro/Windows/System32 /mnt/win_ro/Users\`
- **WinPE (Hiren's PE):** Use portable scanners on the desktop or boot into Windows normally and run **Microsoft Defender Offline** (\`Start-MpWDOScan\` in admin PowerShell).
- Check suspicious persistence entries in \`HKLM\\OFFLINE_SW\\Microsoft\\Windows\\CurrentVersion\\Run\` and \`RunOnce\` after backing up the \`SOFTWARE\` hive.

## 3. When to Run MemTest86+
Boot \`memtest86plus.iso\` from Ventoy whenever you see:
- \`0x00000050 PAGE_FAULT_IN_NONPAGED_AREA\` or \`0x0000001A MEMORY_MANAGEMENT\`
- Random app crashes, corrupt downloads, or recurring SFC corruption right after a fresh DISM repair.
Let it complete at least 1–2 full passes with **0 errors**.

## 4. Force Windows Safe Mode (WinPE)
If Windows keeps crashing on a third-party driver or malware shell:
\`bcdedit /set {default} safeboot minimal\` (or \`network\`)
Undo afterward from Windows or WinPE:
\`bcdedit /deletevalue {default} safeboot\``,
  },
  {
    id: 'kb_network_restore',
    filename: '06_network_and_updates.md',
    title: 'Drivers, Network & System Restore',
    summary: 'Offline driver injection with pnputil, EFI NVRAM rebuild, pending update cleanup, and System Restore.',
    content: `# Drivers, Network & System Restore (WinPE)

## 1. Inject Missing Storage or Network Drivers Offline
If Windows fails to see an NVMe SSD (e.g. Intel VMD) or Wi-Fi adapter after a reinstall or driver update:
1. Inspect existing third-party drivers in the offline image:
   \`DISM /Image:C:\\ /Get-Drivers /Format:Table\`
2. Add a clean extracted driver folder (\`.inf\`):
   \`DISM /Image:C:\\ /Add-Driver /Driver:D:\\drivers\\ /Recurse\`
3. Remove a broken unsigned or crashing third-party OEM driver (\`oemXX.inf\`):
   \`DISM /Image:C:\\ /Remove-Driver /Driver:oemXX.inf\`

## 2. Clear Stuck Windows Update Pending Queue
When Windows loops on "Undoing changes made to your computer" or "Working on updates":
1. Revert pending actions:
   \`DISM /Image:C:\\ /Cleanup-Image /RevertPendingActions\`
2. If \`C:\\Windows\\WinSxS\\pending.xml\` is corrupt, back it up and rename it:
   \`ren C:\\Windows\\WinSxS\\pending.xml pending.xml.bak\`
3. Run offline SFC after reverting:
   \`sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows\`

## 3. Reset Network Stack Offline (After Booting to Windows)
If DNS/Winsock/IP breaks after malware removal or VPN uninstall, queue or run in admin CMD:
\`netsh winsock reset\`
\`netsh int ip reset\`
\`ipconfig /flushdns\`

## 4. Launch Windows System Restore from WinPE
If restore points exist on \`C:\`, launch the GUI directly from Command Prompt:
\`rstrui.exe /OFFLINE:C:\\Windows\``,
  },
  {
    id: 'kb_dual_boot_linux',
    filename: '07_dual_boot_windows_linux.md',
    title: 'Dual-Boot Windows + Linux Safety',
    summary: 'Protect GRUB/systemd-boot, back up the EFI partition, fix broken WinRE, and handle Fast Startup NTFS locks.',
    content: `# Dual-Boot Windows + Linux Safe Repair Playbook

## 1. Detect Dual-Boot Before Touching Bootloaders
Check UEFI entries (\`efibootmgr -v\` in Linux, \`bcdedit /enum firmware\` in WinPE) and inspect the EFI System Partition (\`EFI/\` subfolders such as \`ubuntu\`, \`fedora\`, \`arch\`, \`debian\`, \`opensuse\`, \`systemd\`, \`refind\`, \`BOOT\`, \`Microsoft\`).
- **Rule:** ALWAYS back up the entire \`EFI/\` directory to \`AI_DATA/backups/efi_backup/\` before running \`bcdboot\` or modifying UEFI boot entries.
- **Rule:** NEVER run \`bootrec /fixmbr\` on a GPT/UEFI dual-boot laptop.

## 2. Windows Fast Startup / Hibernation Dirty NTFS
If Linux works fine and Windows fails to mount or reports "dirty NTFS" / "metadata kept in Windows cache":
- Do NOT blindly force-write from Linux (\`ntfsfix -d\` can lose unsaved hibernation state).
- Inspect read-only first. After booting Windows again, disable Fast Startup (\`powercfg /h off\` in admin CMD).

## 3. Broken Windows Recovery Environment (WinRE)
When Windows boots into "Your PC needs to be repaired" or "Automatic Repair couldn't repair your PC":
1. Check if \`C:\\Windows\\System32\\Recovery\\Winre.wim\` or the Recovery partition image is missing/corrupt.
2. First repair core Windows files via offline DISM (\`install.wim\` / \`install.esd\`) and offline SFC in WinPE.
3. Once Windows boots (or inside WinPE), inspect/re-enable WinRE:
   \`reagentc /info\`
   \`reagentc /enable\`

## 4. Restoring Linux Boot Order After bcdboot
Running \`bcdboot C:\\Windows /s S: /f UEFI\` keeps Linux EFI files intact on the same ESP, but typically sets **Windows Boot Manager** as Boot Order #1.
To restore Linux as default from your working Linux install:
1. List entries and note the 4-digit BootXXXX ID for Linux (e.g. \`0001\`) and Windows (\`0000\`):
   \`efibootmgr -v\`
2. Put Linux first while keeping Windows listed:
   \`sudo efibootmgr -o 0001,0000\`
3. Refresh GRUB so Windows appears cleanly in the boot menu (Ubuntu/Debian/Mint):
   \`sudo update-grub\``,
  },
  {
    id: 'kb_linux_repair',
    filename: '08_linux_repair.md',
    title: 'Linux Boot, Filesystem & Package Repair',
    summary: 'Safe read-only triage, fstab/UUID mismatch fixes, chroot GRUB/initramfs rebuilds, LUKS/LVM, broken updates, and /home backups.',
    content: `# Linux Boot, Filesystem & Package Repair

## 1. Safety Rules First
- Always inspect hardware (\`smartctl -H\`) and mount damaged Linux partitions **read-only** first.
- **NEVER run \`fsck\` on a mounted partition.** Unmount first (\`umount /mnt/linux_ro\`), then run \`e2fsck -f -y /dev/sdXn\` (ext4) or \`xfs_repair\` (XFS) only with user approval.
- For **Btrfs**, run \`btrfs check --readonly /dev/sdXn\` first; never use \`--repair\` unless you already backed up \`/home\`.

## 2. Emergency Mode & \`/etc/fstab\` UUID Mismatches
When Linux drops into \`emergency mode\` or hangs at \`A start job is running for dev-disk-by\\x2duuid-...\`:
1. Compare \`/etc/fstab\` UUIDs against live \`blkid\` output.
2. Back up \`/etc/fstab\` before commenting out or updating a missing swap/data partition UUID.

## 3. Reading Offline Logs & Full Disk Checks
- Persistent systemd journal: \`journalctl -D /mnt/linux_ro/var/log/journal -p err -n 40 --no-pager\`
- Classic logs: \`/var/log/syslog\`, \`/var/log/messages\`, \`/var/log/boot.log\`
- Full root or \`/boot\` partition (\`df -h\`) breaks logins, updates, and \`initramfs\` generation—clean old kernels or caches safely after checking.

## 4. Broken Package Updates (Interrupted Upgrade)
After mounting root, \`/boot\`, \`/dev\`, \`/proc\`, \`/sys\`, and \`/run\` inside a chroot:
- **Debian / Ubuntu / Mint:** \`dpkg --configure -a && apt-get install -f\`
- **Arch / Manjaro:** remove stale \`/var/lib/pacman/db.lck\` only if no process runs, then \`pacman -Syu\`
- **Fedora / RHEL:** \`dnf check\` and \`dnf distro-sync\`

## 5. Rebuilding GRUB, Initramfs & EFI Entries
After entering chroot on the target Linux root (with EFI mounted at \`/boot/efi\`):
- **Ubuntu / Debian:** \`grub-install /dev/nvme0n1 && update-grub && update-initramfs -u -k all\`
- **Arch:** \`grub-install --target=x86_64-efi --efi-directory=/boot/efi --bootloader-id=GRUB && grub-mkconfig -o /boot/grub/grub.cfg && mkinitcpio -P\`
- **Fedora:** \`dracut --regenerate-all --force && grub2-mkconfig -o /boot/grub2/grub.cfg\`
- Always check \`efibootmgr -v\` after repairing on a dual-boot system so Windows stays listed.

## 6. LUKS Encryption & LVM
- Activate LVM volumes if root is hidden: \`vgchange -ay\`
- Unlock LUKS read-only for safe inspection and \`/home\` backups:
  \`cryptsetup open --readonly /dev/nvme0n1p3 crypt_ro\`

## 7. Backing Up \`/home/<user>\`
Use the agent's \`backup_linux_home\` tool (uses \`rsync -a --ignore-errors\`) to copy \`/mnt/linux_ro/home/<user>\` to your USB's \`backups/\` folder before destructive repairs.`,
  },
  {
    id: 'kb_windows_server',
    filename: '09_windows_server_repair.md',
    title: 'Windows Server Identification & Recovery',
    summary: 'Distinguish Windows Server from client Windows, load RAID/PERC drivers, handle Domain Controllers (DSRM/NTDS), ReFS/Clusters, and Server ISO servicing.',
    content: `# Windows Server Identification & Safe Recovery Playbook

## 1. Confirm Client vs. Windows Server First
Always run \`detect_windows_edition\` (automatically included inside \`inspect_windows\`) before proposing repairs:
- **Client Windows** (\`InstallationType = Client\`): Home, Pro, Enterprise, Education (Windows 10/11).
- **Windows Server** (\`InstallationType = Server\`): Standard, Datacenter, Essentials, Server Core, or Hyper-V Server (2016/2019/2022/2025).
- Check detected server roles: **Active Directory DC** (\`NTDS\\ntds.dit\`), **Hyper-V** (\`vmms.exe\`), **IIS** (\`inetsrv\\w3wp.exe\`), **Failover Cluster** (\`Windows\\Cluster\`), **DNS**, or **DHCP**.

## 2. If Disks Are Missing: Load Hardware RAID Drivers (WinPE)
Servers often use Dell PERC, HPE Smart Array, Broadcom MegaRAID, or Intel VMD controllers that stock WinPE cannot see.
1. Place the vendor's extracted x64 \`.inf/.sys/.cat\` driver folder on your USB under \`drivers/\`.
2. In WinPE, load the controller driver into memory before scanning:
   \`drvload X:\\drivers\\controller.inf\`
3. Re-run \`scan_system\` to confirm the RAID array / virtual disk appears.

## 3. Active Directory Domain Controller (DC) Safety Rules
If \`Windows\\NTDS\\ntds.dit\` or \`Windows\\SYSVOL\` is present, **STOP and treat this machine as a Domain Controller**:
- **Never reset local SAM expecting domain login recovery.** DCs have no normal local user database.
- **Never restore an old VM snapshot or disk image** blindly on a live multi-DC domain (risk of USN rollback / AD corruption).
- Boot **Directory Services Restore Mode (DSRM)** when AD database repair is needed:
  \`bcdedit /set safeboot dsrepair\` (undo later with \`bcdedit /deletevalue safeboot\`).
- Check database integrity **read-only first** before attempting repair:
  \`esentutl /g C:\\Windows\\NTDS\\ntds.dit\`
- Back up \`C:\\Windows\\NTDS\\\` and \`C:\\Windows\\SYSVOL\\\` to the USB's \`backups/\` folder before any database change.

## 4. Offline DISM / SFC on Windows Server
- Always mount a **matching Windows Server ISO** (Standard vs. Datacenter, same build/major year — e.g., Server 2022 cannot be serviced from a Windows 11 ISO!).
- Run \`find_dism_sources\` to confirm the exact \`Index\` matching \`EditionID\` (e.g., \`ServerStandard\` or \`ServerDatacenter\`).
- Example:
  \`DISM /Image:C:\\ /Cleanup-Image /RestoreHealth /Source:WIM:D:\\sources\\install.wim:2 /LimitAccess\`
  \`sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows\`

## 5. ReFS, Storage Spaces & Failover Clusters
- **Do NOT run \`chkdsk /f\` on ReFS volumes**—ReFS is self-healing and \`chkdsk\` only applies to NTFS.
- **Do NOT modify Cluster Shared Volumes (CSV)** or Storage Spaces disks offline while another cluster node might own the disk.
- Check \`Event Viewer\` (\`System.evtx\`, \`Directory Service.evtx\`, \`DNS Server.evtx\`) for role-specific crashes.

## 6. Server Core vs. Desktop Experience
- On **Server Core** (no \`explorer.exe\` / \`ServerManager.exe\`), use PowerShell/CMD tools (\`sconfig\`, \`DISM\`, \`wevtutil\`, \`bcdedit\`) rather than GUI recovery tools.`,
  },
];

export interface BiosKeyRow {
  vendor: string;
  bootMenu: string;
  biosSetup: string;
  note: string;
}

export const BIOS_BOOT_KEYS: BiosKeyRow[] = [
  { vendor: 'Dell / Alienware', bootMenu: 'F12', biosSetup: 'F2', note: 'One-time UEFI boot menu; check SATA/NVMe mode if drive is hidden.' },
  { vendor: 'HP (Consumer & Pro)', bootMenu: 'Esc → F9', biosSetup: 'Esc → F10', note: 'Tap Esc rapidly on power-on to open the Startup Menu.' },
  { vendor: 'Lenovo ThinkPad / IdeaPad', bootMenu: 'F12 (or Novo)', biosSetup: 'F1 / F2', note: 'Some IdeaPads use the pinhole Novo button when powered off.' },
  { vendor: 'ASUS', bootMenu: 'F8 / Esc', biosSetup: 'F2 / Del', note: 'Disable Fast Boot if USB is skipped on cold boot.' },
  { vendor: 'Acer', bootMenu: 'F12', biosSetup: 'F2', note: 'Enable "F12 Boot Menu" in BIOS Main tab if disabled.' },
  { vendor: 'MSI', bootMenu: 'F11', biosSetup: 'Del', note: 'Select the UEFI entry matching your USB flash drive.' },
  { vendor: 'Gigabyte / ASRock', bootMenu: 'F12 / F11', biosSetup: 'Del / F2', note: 'Gigabyte uses F12; ASRock uses F11.' },
  { vendor: 'Microsoft Surface', bootMenu: 'Vol Down + Power', biosSetup: 'Vol Up + Power', note: 'Hold Volume Up while pressing Power to toggle Boot Order/Secure Boot.' },
];

export interface CapabilityRow {
  capability: string;
  linux: string;
  winpe: string;
  recommended: 'Linux' | 'WinPE' | 'Both';
}

export const CAPABILITY_MATRIX: CapabilityRow[] = [
  { capability: 'SMART & NVMe Hardware Health', linux: 'smartctl -H -A + nvme smart-log', winpe: 'Get-PhysicalDisk / CrystalDiskInfo', recommended: 'Linux' },
  { capability: 'Failing Disk Cloning / Recovery', linux: 'ddrescue + testdisk (raw block access)', winpe: 'Limited without 3rd-party GUI', recommended: 'Linux' },
  { capability: 'Linux Root Logs, fstab & /home Backup', linux: 'inspect_linux (journalctl/fstab/LUKS) + backup_linux_home', winpe: 'No native ext4/btrfs/LUKS support', recommended: 'Linux' },
  { capability: 'Offline GRUB / Initramfs / fsck Repair', linux: 'chroot, grub-install, update-initramfs, e2fsck', winpe: 'Not supported natively', recommended: 'Linux' },
  { capability: 'Offline Local Password Reset', linux: 'chntpw on SAM hive', winpe: 'NT Password Edit (GUI)', recommended: 'Linux' },
  { capability: 'Windows Edition & Server Role Detection', linux: 'hivexget / servicing packages + role markers (RO)', winpe: 'Offline SOFTWARE hive + DISM edition + role markers', recommended: 'Both' },
  { capability: 'Windows Server (AD DS / RAID / DSRM)', linux: 'Read-only NTDS/SYSVOL inspection & backup', winpe: 'drvload RAID, DSRM bcdedit, esentutl, Server ISO DISM', recommended: 'WinPE' },
  { capability: 'UEFI Bootloader / BCD Rebuild', linux: 'efibootmgr NVRAM inspection', winpe: 'bcdboot / bcdedit / bootrec', recommended: 'WinPE' },
  { capability: 'Offline DISM / SFC System Repair', linux: 'Not supported natively', winpe: 'DISM /RestoreHealth + sfc /offwindir', recommended: 'WinPE' },
  { capability: 'Bad Windows Update Rollback', linux: 'Cannot service CBS packages', winpe: 'DISM /Get-Packages + /Remove-Package', recommended: 'WinPE' },
  { capability: 'Event Viewer (.evtx) Queries', linux: 'Log text tails (CBS/DISM/SrtTrail)', winpe: 'wevtutil native XML/text queries', recommended: 'WinPE' },
  { capability: 'BitLocker Volume Unlock', linux: 'dislocker (read-only FUSE loop)', winpe: 'manage-bde -unlock (native R/W)', recommended: 'WinPE' },
];
