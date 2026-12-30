import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ExternalLink, Folder, FileCode2, HardDrive } from 'lucide-react';
import { DRIVE_PRESETS_GB } from '../data/kitData';
import { KitComponent, PartitionMath, ScriptConfig } from '../types';
import { predictSelectedModel } from '../utils/scriptGenerators';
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
  onOpenScripts,
}: DrivePlannerViewProps) {
  const [customGB, setCustomGB] = useState<string>(String(nominalGB));
  const [selectedRamMB, setSelectedRamMB] = useState<number>(16000);
  const [imageFailed, setImageFailed] = useState(false);

  const ventoyItems = useMemo(() => components.filter((c) => c.target === 'ventoy'), [components]);
  const aiDataItems = useMemo(() => components.filter((c) => c.target === 'ai_data'), [components]);

  const predicted = useMemo(
    () => predictSelectedModel(selectedRamMB, components, enabledIds, config),
    [selectedRamMB, components, enabledIds, config],
  );

  // Segment widths for the visual partition bar (percentages of usableGB)
  const safeUsable = Math.max(1, math.usableGB);
  const pctVentoyFiles = Math.min(100, (math.ventoyFilesGB / safeUsable) * 100);
  const pctVentoyHeadroom = Math.min(100 - pctVentoyFiles, ((math.ventoyPartitionGB - math.ventoyFilesGB) / safeUsable) * 100);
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
    const enabledModels = aiDataItems.filter((c) => c.category === 'model' && enabledIds[c.id]);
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
    if (hasWinPy) {
      lines.push({ text: '    │   └── win_python/python.exe', kind: 'file' });
    }
    lines.push({ text: '    ├── models/', kind: 'dir' });
    enabledModels.forEach((m, idx) => {
      const branch = idx === enabledModels.length - 1 ? '└──' : '├──';
      lines.push({ text: `    │   ${branch} ${m.shortLabel}  (${m.sizeGB} GB)`, kind: 'file' });
    });
    if (enabledModels.length === 0) {
      lines.push({ text: '    │   └── (no GGUF models selected)', kind: 'file' });
    }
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
  }, [ventoyItems, aiDataItems, enabledIds, nominalGB, config.partitionStyle, config.volumeLabel, math.ventoyPartitionGB, math.aiDataPartitionGB]);

  return (
    <div className="space-y-8">
      {/* Intro Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dual-Boot Architecture · SystemRescue Linux + Hiren’s Windows 11 PE
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
              Configure your offline AI rescue drive
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-[60ch]">
              Plan exact Ventoy partition sizes, select your bootable ISOs and tiered Qwen3.5 GGUF models, and export ready-to-run Linux and WinPE scripts with built-in offline repair playbooks.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap">
                USB capacity:
              </span>
              {DRIVE_PRESETS_GB.map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => handlePresetClick(gb)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    nominalGB === gb
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {gb === 1024 ? '1 TB' : `${gb} GB`}
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 ml-1">
                <span className="sr-only">Custom USB GB</span>
                <input
                  type="number"
                  min={16}
                  max={4096}
                  value={customGB}
                  onChange={(e) => handleCustomSubmit(e.target.value)}
                  className="w-20 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400">GB</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['GPT', 'MBR'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onUpdateConfig({ partitionStyle: style })}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      config.partitionStyle === style
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {style === 'GPT' ? 'GPT (UEFI)' : 'MBR (Legacy)'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenScripts}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Customize launcher settings →
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative min-h-[220px]">
          {!imageFailed ? (
            <img
              src="/src/assets/images/usb_rescue_hardware_1798603610192.jpg"
              alt="Anodized aluminum USB 3.2 rescue flash drive"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900">
              <HardDrive className="w-10 h-10 text-slate-500 mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">USB 3.2 Multiboot Rescue Drive</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{nominalGB} GB Dual-Partition Layout</p>
            </div>
          )}
        </div>
      </section>

      {/* Overflow Warning */}
      {math.overflow && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-semibold">Selected files exceed available space by {math.overflowGB.toFixed(1)} GB</p>
            <p className="text-amber-800 dark:text-amber-300 mt-0.5">
              Increase your USB capacity or uncheck optional assets (such as the 20 GB 35B MoE model or duplicate Win11 ISO copy) so both partitions fit cleanly.
            </p>
          </div>
        </div>
      )}

      {/* Key Metrics Row (Full Width Below Hero) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Usable capacity (GiB)</span>
          <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {math.usableGB.toFixed(1)} GB
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">From {math.nominalGB} GB nominal drive</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Ventoy partition</span>
          <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {math.ventoyPartitionGB.toFixed(0)} GB
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {math.ventoyFilesGB.toFixed(1)} GB ISOs · +{math.ventoyHeadroomGB} GB free
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-blue-700 dark:text-blue-400">Ventoy2Disk reserve (MB)</span>
            <CopyButton value={String(math.aiDataPreserveMB)} label="Copy" compact />
          </div>
          <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {math.aiDataPreserveMB.toLocaleString()} MB
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Enter in Partition Configuration → {config.volumeLabel}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Free backup space</span>
          <span
            className={`text-2xl font-semibold font-mono tabular-nums ${
              math.overflow ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {math.overflow ? `-${math.overflowGB.toFixed(1)}` : math.aiDataFreeBackupGB.toFixed(1)} GB
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            For ddrescue images &amp; registry backups
          </span>
        </div>
      </section>

      {/* Visual Partition Allocation Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Partition Allocation Map</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Total planned: {(math.ventoyFilesGB + math.aiDataFilesGB).toFixed(2)} GB payload on {math.usableGB.toFixed(1)} GB usable
          </p>
        </div>

        <div className="h-7 w-full rounded-lg overflow-hidden flex bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div
            style={{ width: `${pctVentoyFiles}%` }}
            className="bg-slate-800 dark:bg-slate-200 transition-opacity duration-200"
            title={`Ventoy ISOs: ${math.ventoyFilesGB} GB`}
          />
          <div
            style={{ width: `${pctVentoyHeadroom}%` }}
            className="bg-slate-300 dark:bg-slate-600 transition-opacity duration-200"
            title={`Ventoy Headroom: ${(math.ventoyPartitionGB - math.ventoyFilesGB).toFixed(1)} GB`}
          />
          <div
            style={{ width: `${pctAiFiles}%` }}
            className="bg-blue-700 dark:bg-blue-500 transition-opacity duration-200"
            title={`${config.volumeLabel} Assets: ${math.aiDataFilesGB} GB`}
          />
          <div
            style={{ width: `${pctFree}%` }}
            className="bg-emerald-100 dark:bg-emerald-950/60 transition-opacity duration-200"
            title={`Emergency Backup Space: ${Math.max(0, math.aiDataFreeBackupGB).toFixed(1)} GB`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-slate-800 dark:bg-slate-200" aria-hidden="true" />
            <span>Ventoy ISOs</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{math.ventoyFilesGB.toFixed(1)} GB</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
            <span>Ventoy headroom</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {Math.max(0, math.ventoyPartitionGB - math.ventoyFilesGB).toFixed(1)} GB
            </span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-blue-700 dark:bg-blue-500" aria-hidden="true" />
            <span>{config.volumeLabel} models &amp; runtime</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{math.aiDataFilesGB.toFixed(1)} GB</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700" aria-hidden="true" />
            <span>Free backup space</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {Math.max(0, math.aiDataFreeBackupGB).toFixed(1)} GB
            </span>
          </div>
        </div>
      </section>

      {/* Component Selector Split */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Partition 1: Ventoy ISOs</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Bootable Linux, WinPE, and Windows installers</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {math.ventoyFilesGB.toFixed(2)} GB
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {ventoyItems.map((item) => {
              const checked = Boolean(enabledIds[item.id]);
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
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                      <span className="font-mono">{item.shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      {item.required && (
                        <>
                          <span>Required</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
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
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Partition 2: {config.volumeLabel} Payload
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Shared runtime, Python embed, GGUF models, and ISO copy</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {math.aiDataFilesGB.toFixed(2)} GB
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {aiDataItems.map((item) => {
              const checked = Boolean(enabledIds[item.id]);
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
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                      <span className="font-mono">{item.shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      {item.required && (
                        <>
                          <span>Required</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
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
      </section>

      {/* Bottom Split: RAM Auto-Select Simulator + Folder Tree */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">RAM Auto-Selection Preview</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Simulate a broken host PC’s memory to verify which model your launcher selects automatically.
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
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Generated Drive Layout</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Live directory blueprint matching your enabled components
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
      </section>
    </div>
  );
}
