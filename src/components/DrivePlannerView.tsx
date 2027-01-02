import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  Terminal,
} from 'lucide-react';
import { DRIVE_PRESETS_GB } from '../data/kitData';
import { KbDocument, KitComponent, PartitionMath, ScriptConfig } from '../types';
import {
  BROWSER_GATED_COMPONENT_IDS,
  generateAutoSetupPs1,
  generateAutoSetupSh,
  predictSelectedModel,
  triggerFileDownload,
} from '../utils/scriptGenerators';
import { CopyButton } from './CopyButton';

interface DrivePlannerViewProps {
  nominalGB: number;
  onChangeNominalGB: (gb: number) => void;
  components: KitComponent[];
  enabledIds: Record<string, boolean>;
  onToggleComponent: (id: string) => void;
  config: ScriptConfig;
  onUpdateConfig: (patch: Partial<ScriptConfig>) => void;
  math: PartitionMath;
  kbDocs: KbDocument[];
  onOpenScripts: () => void;
}

const HOST_RAM_SAMPLES = [
  { label: '8 GB PC', mb: 8000 },
  { label: '16 GB PC', mb: 16000 },
  { label: '32 GB PC', mb: 32000 },
  { label: '64 GB PC', mb: 64000 },
];

export function DrivePlannerView({
  nominalGB,
  onChangeNominalGB,
  components,
  enabledIds,
  onToggleComponent,
  config,
  onUpdateConfig,
  math,
  kbDocs,
  onOpenScripts,
}: DrivePlannerViewProps) {
  const [customGB, setCustomGB] = useState<string>(String(nominalGB));
  const [selectedRamMB, setSelectedRamMB] = useState<number>(16000);
  const [hostOs, setHostOs] = useState<'linux' | 'windows'>('linux');
  const [skipPartition, setSkipPartition] = useState<boolean>(false);
  const [showScriptSource, setShowScriptSource] = useState<boolean>(false);

  const ventoyItems = useMemo(() => components.filter((c) => c.target === 'ventoy'), [components]);
  const aiDataItems = useMemo(() => components.filter((c) => c.target === 'ai_data'), [components]);

  const enabledModels = useMemo(
    () => aiDataItems.filter((c) => c.category === 'model' && enabledIds[c.id]),
    [aiDataItems, enabledIds],
  );

  const browserGatedItems = useMemo(() => {
    return components.filter(
      (c) =>
        enabledIds[c.id] &&
        BROWSER_GATED_COMPONENT_IDS.has(c.id) &&
        c.id !== 'win11_dism_copy',
    );
  }, [components, enabledIds]);

  const totalModelGB = useMemo(
    () => enabledModels.reduce((sum, m) => sum + m.sizeGB, 0),
    [enabledModels],
  );

  const pipelineStages = useMemo(() => {
    const stages: Array<{ title: string; detail: string; mode: 'auto' | 'guided' }> = [
      {
        title: '1. Prep system tools',
        detail:
          hostOs === 'linux'
            ? 'Auto-installs exfatprogs, unzip, parted, curl & python3'
            : 'Uses built-in PowerShell, curl.exe & storage cmdlets',
        mode: 'auto',
      },
      {
        title: '2. Validate existing downloads',
        detail: skipPartition
          ? 'Checks Downloads & mounted USB to reuse complete files, flag partial/invalid files, and skip re-downloads'
          : 'Checks Downloads to reuse complete cached files, ignore partial/too-small files, and list what will download',
        mode: 'auto',
      },
    ];
    if (!skipPartition) {
      stages.push({
        title: `3. Ventoy + ${config.volumeLabel} partition`,
        detail: `Downloads, unzips & installs Ventoy (${config.partitionStyle}, ${math.aiDataPreserveMB.toLocaleString()} MB reserve) and formats 100% as exFAT`,
        mode: 'auto',
      });
    }
    stages.push({
      title: `${skipPartition ? '3' : '4'}. Install RescueDrive kit`,
      detail: `Unpacks embedded agent.py, gui.html, launchers & ${kbDocs.length} KB playbooks directly onto ${config.volumeLabel}`,
      mode: 'auto',
    });
    const coreAssets: string[] = [];
    if (enabledIds['sysrescue']) coreAssets.push('SystemRescue 13.04 (+ SHA-256)');
    if (enabledIds['memtest86plus']) coreAssets.push('MemTest86+ ISO');
    if (enabledIds['llamafile_thin'] || enabledIds['llamafile_full']) coreAssets.push('llamafile (+ .exe)');
    if (enabledIds['win_python']) coreAssets.push('Python 3.13.12 Embed');
    if (coreAssets.length > 0) {
      stages.push({
        title: `${stages.length + 1}. Download core ISOs & runtime`,
        detail: coreAssets.join(' · '),
        mode: 'auto',
      });
    }
    if (enabledModels.length > 0) {
      stages.push({
        title: `${stages.length + 1}. Download ${enabledModels.length} LLM model${enabledModels.length > 1 ? 's' : ''}`,
        detail: `Fetches ${totalModelGB.toFixed(1)} GB of Hugging Face GGUF weights with resume support`,
        mode: 'auto',
      });
    }
    if (browserGatedItems.length > 0) {
      stages.push({
        title: `${stages.length + 1}. Auto-guided vendor ISOs`,
        detail: `For ${browserGatedItems.map((i) => i.name.replace(/\s*\(.*?\)/g, '')).join(', ')}: tries direct/freshclam first, else opens your browser, watches Downloads & auto-copies straight to USB`,
        mode: 'guided',
      });
    }
    stages.push({
      title: `${stages.length + 1}. Verify & finalize USB`,
      detail: 'Flushes disk buffers, runs verify_usb integrity checks & cleanly unmounts',
      mode: 'auto',
    });
    return stages;
  }, [
    hostOs,
    skipPartition,
    config.partitionStyle,
    config.volumeLabel,
    math.aiDataPreserveMB,
    kbDocs.length,
    enabledIds,
    enabledModels.length,
    totalModelGB,
    browserGatedItems,
  ]);

  const predicted = useMemo(
    () => predictSelectedModel(selectedRamMB, components, enabledIds, config),
    [selectedRamMB, components, enabledIds, config],
  );

  const activeScriptFilename = hostOs === 'linux' ? 'RescueDrive_Setup.sh' : 'RescueDrive_Setup.ps1';
  const activeRunCommand =
    hostOs === 'linux'
      ? skipPartition
        ? 'sudo bash ~/Downloads/RescueDrive_Setup.sh --skip-partition'
        : 'sudo bash ~/Downloads/RescueDrive_Setup.sh'
      : skipPartition
        ? 'powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\RescueDrive_Setup.ps1" -SkipPartition'
        : 'powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\RescueDrive_Setup.ps1"';
  const activeCheckCommand =
    hostOs === 'linux'
      ? 'bash ~/Downloads/RescueDrive_Setup.sh --check-only'
      : 'powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\RescueDrive_Setup.ps1" -CheckOnly';

  const buildInstallerContent = () => {
    const raw =
      hostOs === 'linux'
        ? generateAutoSetupSh(config, math, components, enabledIds, kbDocs)
        : generateAutoSetupPs1(config, math, components, enabledIds, kbDocs);
    return hostOs === 'windows' ? raw.replace(/\r?\n/g, '\r\n') : raw.replace(/\r\n/g, '\n');
  };

  const previewSource = useMemo(() => {
    if (!showScriptSource) return '';
    return hostOs === 'linux'
      ? generateAutoSetupSh(config, math, components, enabledIds, kbDocs)
      : generateAutoSetupPs1(config, math, components, enabledIds, kbDocs);
  }, [showScriptSource, hostOs, config, math, components, enabledIds, kbDocs]);

  const handleDownloadInstaller = () => {
    triggerFileDownload(buildInstallerContent(), activeScriptFilename);
  };

  // Segment widths for the visual partition bar
  const safeUsable = Math.max(1, math.usableGB);
  const pctVentoyFiles = Math.min(100, (math.ventoyFilesGB / safeUsable) * 100);
  const pctVentoyHeadroom = Math.min(
    100 - pctVentoyFiles,
    ((math.ventoyPartitionGB - math.ventoyFilesGB) / safeUsable) * 100,
  );
  const pctAiFiles = Math.min(100 - pctVentoyFiles - pctVentoyHeadroom, (math.aiDataFilesGB / safeUsable) * 100);
  const pctFree = Math.max(0, 100 - pctVentoyFiles - pctVentoyHeadroom - pctAiFiles);

  const handlePresetClick = (gb: number) => {
    onChangeNominalGB(gb);
    setCustomGB(String(gb));
  };

  const handleCustomSubmit = (val: string) => {
    setCustomGB(val);
    const num = Number(val);
    if (Number.isFinite(num) && num >= 16 && num <= 4096) {
      onChangeNominalGB(Math.round(num));
    }
  };

  const treeLines = useMemo(() => {
    const enabledVentoy = ventoyItems.filter((c) => enabledIds[c.id]);
    const hasWinPy = Boolean(enabledIds['win_python']);
    const hasDismIso = Boolean(enabledIds['win11_dism_copy']);
    const hasClamav = Boolean(enabledIds['clamav_db']);

    const lines: Array<{ text: string; kind: 'root' | 'dir' | 'file' }> = [
      { text: `${nominalGB} GB USB Drive (${config.partitionStyle})`, kind: 'root' },
      { text: `├── Partition 1: Ventoy (~${math.ventoyPartitionGB} GB, exFAT)`, kind: 'dir' },
    ];
    enabledVentoy.forEach((item, idx) => {
      const branch = idx === enabledVentoy.length - 1 ? '└──' : '├──';
      lines.push({ text: `│   ${branch} ${item.shortLabel}  (${item.sizeGB} GB)`, kind: 'file' });
    });
    lines.push({ text: `└── Partition 2: ${config.volumeLabel} (~${math.aiDataPartitionGB} GB, exFAT)`, kind: 'dir' });
    lines.push({ text: '    ├── bin/', kind: 'dir' });
    lines.push({ text: '    │   ├── llamafile', kind: 'file' });
    lines.push({ text: '    │   ├── llamafile.exe', kind: 'file' });
    if (hasWinPy) lines.push({ text: '    │   └── win_python/python.exe', kind: 'file' });
    lines.push({ text: '    ├── models/', kind: 'dir' });
    enabledModels.forEach((m, idx) => {
      const branch = idx === enabledModels.length - 1 ? '└──' : '├──';
      lines.push({ text: `    │   ${branch} ${m.shortLabel}  (${m.sizeGB} GB)`, kind: 'file' });
    });
    if (enabledModels.length === 0) lines.push({ text: '    │   └── (no GGUF models selected)', kind: 'file' });
    if (hasDismIso) {
      lines.push({ text: '    ├── isos/', kind: 'dir' });
      lines.push({ text: '    │   └── Win11_x64.iso  (6.0 GB)', kind: 'file' });
    }
    if (hasClamav) {
      lines.push({ text: '    ├── db/clamav/', kind: 'dir' });
      lines.push({ text: '    │   └── main/daily/bytecode.cvd  (0.35 GB)', kind: 'file' });
    }
    lines.push({ text: '    ├── agent/', kind: 'dir' });
    lines.push({ text: '    │   ├── agent.py  (minidump + safety + backups)', kind: 'file' });
    lines.push({ text: '    │   └── kb/*.md  (offline playbooks)', kind: 'file' });
    lines.push({ text: '    ├── backups/  (audit logs, hives, user files, ddrescue)', kind: 'dir' });
    lines.push({ text: '    ├── verify_usb.ps1  (Windows pre-flight check)', kind: 'file' });
    lines.push({ text: '    ├── verify_usb.sh   (Linux/macOS pre-flight check)', kind: 'file' });
    lines.push({ text: '    ├── launch.sh', kind: 'file' });
    lines.push({ text: '    └── launch.bat', kind: 'file' });
    return lines;
  }, [
    ventoyItems,
    enabledModels,
    enabledIds,
    nominalGB,
    config.partitionStyle,
    config.volumeLabel,
    math.ventoyPartitionGB,
    math.aiDataPartitionGB,
  ]);

  const scrollToInstaller = () => {
    document.getElementById('planner-step-build')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* Intro Header (no premature download button — configure first, build last) */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-[65ch]">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Guided USB Builder · Configure → Review → Run One Installer
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
            Plan your RescueDrive
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Pick your drive and tools below, then download a single customized installer at Step 4 that downloads Ventoy, formats the USB, installs the AI agent and LLMs, and verifies everything automatically.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={scrollToInstaller}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Jump to Step 4: Build</span>
            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* STEP 1: Target Drive & Partition Blueprint */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Step 1 of 4
            </p>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
              Choose your USB drive &amp; computer
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenScripts}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Advanced launcher settings →
          </button>
        </div>

        {/* Compact Configuration Controls */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4 border-y border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">USB size:</span>
            {DRIVE_PRESETS_GB.map((gb) => (
              <button
                key={gb}
                type="button"
                onClick={() => handlePresetClick(gb)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  nominalGB === gb
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {gb === 1024 ? '1 TB' : `${gb} GB`}
              </button>
            ))}
            <label className="inline-flex items-center gap-1 ml-1">
              <span className="sr-only">Custom USB GB</span>
              <input
                type="number"
                min={16}
                max={4096}
                value={customGB}
                onChange={(e) => handleCustomSubmit(e.target.value)}
                className="w-16 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">GB</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Your PC:</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {([
                { id: 'linux', label: 'Ubuntu / Linux' },
                { id: 'windows', label: 'Windows' },
              ] as const).map((os) => (
                <button
                  key={os.id}
                  type="button"
                  onClick={() => setHostOs(os.id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    hostOs === os.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {os.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Partition style:</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['GPT', 'MBR'] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => onUpdateConfig({ partitionStyle: style })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    config.partitionStyle === style
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {style === 'GPT' ? 'GPT (UEFI)' : 'MBR (Legacy)'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live 4-Metric Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Usable capacity (GiB)</span>
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {math.usableGB.toFixed(1)} GB
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Partition 1 · Ventoy</span>
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              ~{math.ventoyPartitionGB.toFixed(0)} GB
            </span>
          </div>
          <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-blue-700 dark:text-blue-400">Partition 2 · Reserve</span>
              <CopyButton value={String(math.aiDataPreserveMB)} label="Copy" compact />
            </div>
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {math.aiDataPreserveMB.toLocaleString()} MB
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Free room inside {config.volumeLabel}
            </span>
            <span
              className={`text-xl font-semibold font-mono tabular-nums ${
                math.overflow ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {math.overflow ? `-${math.overflowGB.toFixed(1)}` : math.aiDataFreeBackupGB.toFixed(1)} GB
            </span>
          </div>
        </div>

        {/* Grouped Two-Partition Allocation Map */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Partition Allocation Map (Only 2 Data Partitions · 0 GB unallocated)
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {(math.ventoyFilesGB + math.aiDataFilesGB).toFixed(1)} GB selected on {math.usableGB.toFixed(1)} GB usable
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div
              style={{ flexGrow: Math.max(18, Math.round(pctVentoyFiles + pctVentoyHeadroom)) }}
              className="min-w-0 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  Partition 1: Ventoy
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  ~{math.ventoyPartitionGB.toFixed(0)} GB
                </span>
              </div>
              <div className="h-9 w-full rounded-lg overflow-hidden flex border-2 border-slate-400 dark:border-slate-500 bg-slate-100 dark:bg-slate-800">
                <div
                  style={{
                    width: `${math.ventoyPartitionGB > 0 ? Math.min(100, (math.ventoyFilesGB / math.ventoyPartitionGB) * 100) : 0}%`,
                  }}
                  className="bg-slate-800 dark:bg-slate-200 flex items-center justify-center overflow-hidden"
                  title={`Ventoy ISOs: ${math.ventoyFilesGB.toFixed(1)} GB`}
                >
                  <span className="text-[10px] font-medium text-white dark:text-slate-900 truncate px-1.5">
                    ISOs
                  </span>
                </div>
                <div
                  style={{
                    width: `${math.ventoyPartitionGB > 0 ? Math.max(0, ((math.ventoyPartitionGB - math.ventoyFilesGB) / math.ventoyPartitionGB) * 100) : 0}%`,
                  }}
                  className="bg-slate-200 dark:bg-slate-700"
                  title={`Empty inside Ventoy: ${Math.max(0, math.ventoyPartitionGB - math.ventoyFilesGB).toFixed(1)} GB`}
                />
              </div>
            </div>

            <div
              style={{ flexGrow: Math.max(25, Math.round(pctAiFiles + pctFree)) }}
              className="min-w-0 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                  Partition 2: {config.volumeLabel} (exFAT)
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  ~{math.aiDataPartitionGB.toFixed(0)} GB ({math.aiDataPreserveMB.toLocaleString()} MB)
                </span>
              </div>
              <div className="h-9 w-full rounded-lg overflow-hidden flex border-2 border-blue-600 dark:border-blue-400 bg-emerald-50 dark:bg-emerald-950/40">
                <div
                  style={{
                    width: `${math.aiDataPartitionGB > 0 ? Math.min(100, (math.aiDataFilesGB / math.aiDataPartitionGB) * 100) : 0}%`,
                  }}
                  className="bg-blue-700 dark:bg-blue-500 flex items-center justify-center overflow-hidden"
                  title={`${config.volumeLabel} models & runtime: ${math.aiDataFilesGB.toFixed(1)} GB`}
                >
                  <span className="text-[10px] font-medium text-white truncate px-1.5">
                    AI files ({math.aiDataFilesGB.toFixed(1)} GB)
                  </span>
                </div>
                <div
                  style={{
                    width: `${math.aiDataPartitionGB > 0 ? Math.max(0, (math.aiDataFreeBackupGB / math.aiDataPartitionGB) * 100) : 0}%`,
                  }}
                  className="bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center overflow-hidden"
                  title={`Empty inside ${config.volumeLabel} for backups: ${Math.max(0, math.aiDataFreeBackupGB).toFixed(1)} GB`}
                >
                  {!math.overflow && math.aiDataFreeBackupGB > 4 && (
                    <span className="text-[10px] font-medium text-emerald-900 dark:text-emerald-200 truncate px-1.5">
                      Empty inside {config.volumeLabel} ({math.aiDataFreeBackupGB.toFixed(1)} GB backups)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Ventoy also creates a tiny hidden ~32 MB <code className="font-mono">VTOYEFI</code> boot partition automatically. Your backup space lives right inside <code className="font-mono">{config.volumeLabel}/backups/</code> — no 3rd data partition is ever created.
          </p>
        </div>
      </section>

      {/* STEP 2: Choose ISOs & AI Models */}
      <section className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Step 2 of 4
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            Choose what goes on your USB
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            <strong className="text-emerald-700 dark:text-emerald-400">Auto-download</strong> items download silently.{' '}
            <strong className="text-blue-700 dark:text-blue-400">Auto-guided</strong> items open the vendor page during setup, watch your Downloads folder, and copy to the USB the moment they finish.
          </p>
        </div>

        {math.overflow && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold">Selected files exceed available space by {math.overflowGB.toFixed(1)} GB</p>
              <p className="text-amber-800 dark:text-amber-300 mt-0.5">
                Pick a larger USB size in Step 1 or uncheck an optional model or ISO below.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Partition 1: Ventoy ISOs</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Bootable Linux, WinPE, and Windows installers</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {math.ventoyFilesGB.toFixed(2)} GB
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {ventoyItems.map((item) => {
                const checked = Boolean(enabledIds[item.id]);
                const isGated = BROWSER_GATED_COMPONENT_IDS.has(item.id);
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3.5 px-6 py-4 transition-colors ${
                      item.required ? 'cursor-default' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={item.required}
                      onClick={() => onToggleComponent(item.id)}
                      className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                      } ${item.required ? 'opacity-80' : 'cursor-pointer'}`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          {item.sizeGB.toFixed(2)} GB
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.description}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs pt-0.5">
                        <span
                          className={
                            isGated
                              ? 'font-medium text-blue-700 dark:text-blue-400'
                              : 'font-medium text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {isGated ? 'Auto-guided' : 'Auto-download'}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">{item.shortLabel}</span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.sourceLabel}
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Partition 2: {config.volumeLabel} Payload
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Shared runtime, Python embed, GGUF models, and ISO copy</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {math.aiDataFilesGB.toFixed(2)} GB
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {aiDataItems.map((item) => {
                const checked = Boolean(enabledIds[item.id]);
                const isGated = BROWSER_GATED_COMPONENT_IDS.has(item.id);
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3.5 px-6 py-4 transition-colors ${
                      item.required ? 'cursor-default' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={item.required}
                      onClick={() => onToggleComponent(item.id)}
                      className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                      } ${item.required ? 'opacity-80' : 'cursor-pointer'}`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          {item.sizeGB < 0.1 ? `${Math.round(item.sizeGB * 1000)} MB` : `${item.sizeGB.toFixed(2)} GB`}
                        </span>
                      </div>
                      {item.recommendedFor && (
                        <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                          Best for: {item.recommendedFor}
                        </p>
                      )}
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.description}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs pt-0.5">
                        <span
                          className={
                            isGated
                              ? 'font-medium text-blue-700 dark:text-blue-400'
                              : 'font-medium text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {isGated ? (item.id === 'win11_dism_copy' ? 'Auto-copied' : 'Auto-guided') : 'Auto-download'}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">{item.shortLabel}</span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.sourceLabel}
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* STEP 3: Preview Model Selection & Drive Layout */}
      <section className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Step 3 of 4
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            Preview how your RescueDrive will behave
          </h2>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">RAM Auto-Selection Preview</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Test a broken host PC’s memory to see which selected model launches automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {HOST_RAM_SAMPLES.map((sample) => (
                <button
                  key={sample.mb}
                  type="button"
                  onClick={() => setSelectedRamMB(sample.mb)}
                  className={`flex-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedRamMB === sample.mb
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2 bg-slate-50 dark:bg-slate-950/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Selected GGUF model</p>
              {predicted.model ? (
                <>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50">{predicted.model.name}</p>
                  <p className="text-xs font-mono text-blue-700 dark:text-blue-400">{predicted.model.shortLabel}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">{predicted.reason}</p>
                </>
              ) : (
                <p className="text-sm text-amber-700 dark:text-amber-400">{predicted.reason}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="py-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 block">Tier 2 threshold</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {config.ramTierMediumMB.toLocaleString()} MB
                </span>
              </div>
              <div className="py-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 block">Tier 3 threshold</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {config.ramTierLargeMB.toLocaleString()} MB
                </span>
              </div>
            </div>
          </div>

          <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Generated Drive Layout</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Exact folder structure the installer will create on your USB
                </p>
              </div>
              <CopyButton value={treeLines.map((l) => l.text).join('\n')} label="Copy tree" compact />
            </div>

            <div className="rounded-lg bg-slate-950 text-slate-100 p-4 overflow-x-auto border border-slate-800">
              <pre className="text-xs leading-relaxed font-mono tabular-nums">
                {treeLines.map((line, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-1.5 ${
                      line.kind === 'root'
                        ? 'text-white font-semibold'
                        : line.kind === 'dir'
                          ? 'text-blue-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {line.kind === 'dir' && <Folder className="w-3 h-3 opacity-70 shrink-0 hidden sm:inline" aria-hidden="true" />}
                    {line.kind === 'file' && <FileCode2 className="w-3 h-3 opacity-50 shrink-0 hidden sm:inline" aria-hidden="true" />}
                    <span>{line.text}</span>
                  </div>
                ))}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 4: Download & Run the All-in-One Automated Installer (Grand Finale) */}
      <section
        id="planner-step-build"
        className="bg-white dark:bg-slate-900 border-2 border-blue-600/80 dark:border-blue-500/80 rounded-xl p-6 sm:p-8 space-y-6 scroll-mt-20"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-[66ch]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Step 4 of 4 · Ready to Build
            </p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              Download &amp; run your customized auto-installer
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your choices above are baked straight into <code className="font-mono font-medium">{activeScriptFilename}</code> ({nominalGB} GB · {config.partitionStyle} · <code className="font-mono">{config.volumeLabel}</code> · {enabledModels.length} LLM{enabledModels.length === 1 ? '' : 's'}). Download it once and run the single command below.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
            {([
              { id: 'linux', label: 'Ubuntu / Linux (.sh)' },
              { id: 'windows', label: 'Windows (.ps1)' },
            ] as const).map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => setHostOs(os.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  hostOs === os.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sequential Pipeline Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>What {activeScriptFilename} will do automatically ({pipelineStages.length} sequential stages)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pipelineStages.map((stage) => (
              <div
                key={stage.title}
                className={`rounded-lg border p-3 space-y-1 ${
                  stage.mode === 'guided'
                    ? 'border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/25'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{stage.title}</span>
                  <span
                    className={`text-[10px] font-medium whitespace-nowrap ${
                      stage.mode === 'guided'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {stage.mode === 'guided' ? 'Auto-guided' : 'Auto'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{stage.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Final Action Bar */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={skipPartition}
                onClick={() => setSkipPartition((prev) => !prev)}
                className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  skipPartition
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                }`}
              >
                {skipPartition && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
              </button>
              <span>
                My USB already has <code className="font-mono">Ventoy</code> +{' '}
                <code className="font-mono">{config.volumeLabel}</code> (skip wipe &amp; format)
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadInstaller}
                disabled={math.overflow}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download {activeScriptFilename}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScriptSource((prev) => !prev)}
                className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {showScriptSource ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hide script</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Inspect script</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-slate-950 text-slate-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Terminal className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-medium text-slate-400 block">
                  Then run once in {hostOs === 'linux' ? 'Terminal' : 'PowerShell (Administrator)'}:
                </span>
                <code className="text-xs font-mono text-emerald-300 break-all">{activeRunCommand}</code>
              </div>
            </div>
            <div className="shrink-0">
              <CopyButton value={activeRunCommand} label="Copy command" compact />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                Optional dry-run: check what is already downloaded before wiping or fetching anything
              </span>
              <code className="text-xs font-mono text-slate-800 dark:text-slate-200 break-all">{activeCheckCommand}</code>
            </div>
            <div className="shrink-0">
              <CopyButton value={activeCheckCommand} label="Copy check" compact />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Browsers block websites from formatting USB drives directly, so this single self-contained file runs locally on your PC with strict safety checks (blocks internal/root disks, requires typed confirmation before wiping, validates existing cached downloads, and resumes interrupted downloads).
          </p>

          {showScriptSource && (
            <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono">{activeScriptFilename} (includes embedded agent.py, gui.html &amp; KB)</span>
                <CopyButton value={previewSource} label="Copy all" compact />
              </div>
              <pre className="p-4 text-[11px] leading-relaxed font-mono text-slate-200 overflow-x-auto max-h-80 overflow-y-auto">
                {previewSource}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
