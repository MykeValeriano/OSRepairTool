import { useMemo, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { DEFAULT_SCRIPT_CONFIG } from '../data/kitData';
import { KbDocument, KitComponent, PartitionMath, ScriptConfig } from '../types';
import {
  generateAgentGuiHtml,
  generateAgentPy,
  generateAutoSetupPs1,
  generateAutoSetupSh,
  generateLaunchBat,
  generateLaunchSh,
  generateStartHereTxt,
  generateVerifyUsbPs1,
  generateVerifyUsbSh,
  triggerFileDownload,
} from '../utils/scriptGenerators';
import { CopyButton } from './CopyButton';

interface ScriptsExportViewProps {
  config: ScriptConfig;
  onUpdateConfig: (patch: Partial<ScriptConfig>) => void;
  onResetConfig: () => void;
  math: PartitionMath;
  components: KitComponent[];
  enabledIds: Record<string, boolean>;
  kbDocs: KbDocument[];
  onDownloadZip: () => void;
  exportingZip: boolean;
}

type ScriptTab = 'setup_sh' | 'setup_ps1' | 'agent_gui' | 'launch_sh' | 'launch_bat' | 'agent_py' | 'verify_ps1' | 'verify_sh' | 'readme';

export function ScriptsExportView({
  config,
  onUpdateConfig,
  onResetConfig,
  math,
  components,
  enabledIds,
  kbDocs,
  onDownloadZip,
  exportingZip,
}: ScriptsExportViewProps) {
  const [activeTab, setActiveTab] = useState<ScriptTab>('setup_sh');
  const [guiViewMode, setGuiViewMode] = useState<'preview' | 'code'>('preview');

  const files = useMemo(() => {
    const enabledModels = components
      .filter((c) => c.category === 'model' && enabledIds[c.id])
      .map((c) => ({
        filename: c.shortLabel,
        sizeGB: c.sizeGB,
        bestFor: c.recommendedFor,
        description: c.description,
      }));
    return {
      setup_sh: {
        filename: 'RescueDrive_Setup.sh',
        label: 'RescueDrive_Setup.sh',
        meta: 'All-in-one Ubuntu / Linux auto-installer · Embedded kit + downloads + Ventoy + format + verify',
        content: generateAutoSetupSh(config, math, components, enabledIds, kbDocs),
      },
      setup_ps1: {
        filename: 'RescueDrive_Setup.ps1',
        label: 'RescueDrive_Setup.ps1',
        meta: 'All-in-one Windows PowerShell auto-installer · Embedded kit + downloads + Ventoy + format + verify',
        content: generateAutoSetupPs1(config, math, components, enabledIds, kbDocs),
      },
      agent_gui: {
        filename: 'gui.html',
        label: 'agent/gui.html',
        meta: 'Zero-dependency offline browser GUI · Served locally by agent.py --gui',
        content: generateAgentGuiHtml(config, enabledModels),
      },
      launch_sh: {
        filename: 'launch.sh',
        label: 'launch.sh',
        meta: 'Linux · SystemRescue 13.04 · Auto-opens GUI on desktop (--cli for terminal)',
        content: generateLaunchSh(config),
      },
      launch_bat: {
        filename: 'launch.bat',
        label: 'launch.bat',
        meta: "Windows · Hiren's BootCD PE · CRLF on ZIP export",
        content: generateLaunchBat(config),
      },
      agent_py: {
        filename: 'agent.py',
        label: 'agent/agent.py',
        meta: 'Cross-platform · Minidump parser, danger scanner, audit log & backups',
        content: generateAgentPy(config),
      },
      verify_ps1: {
        filename: 'verify_usb.ps1',
        label: 'verify_usb.ps1',
        meta: 'Windows PowerShell pre-flight check + optional -Hash SHA256',
        content: generateVerifyUsbPs1(config, components, enabledIds),
      },
      verify_sh: {
        filename: 'verify_usb.sh',
        label: 'verify_usb.sh',
        meta: 'Linux/macOS pre-flight check + optional --hash SHA256',
        content: generateVerifyUsbSh(config, components, enabledIds),
      },
      readme: {
        filename: 'START_HERE.txt',
        label: 'START_HERE.txt',
        meta: 'Tailored deployment & boot reference card',
        content: generateStartHereTxt(config, math, components, enabledIds),
      },
    };
  }, [config, math, components, enabledIds, kbDocs]);

  const current = files[activeTab];

  const handleLabelChange = (raw: string) => {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 11);
    onUpdateConfig({ volumeLabel: cleaned || 'AI_DATA' });
  };

  const handleDownloadSingle = () => {
    const text =
      activeTab === 'launch_bat' || activeTab === 'verify_ps1' || activeTab === 'setup_ps1' || activeTab === 'readme'
        ? current.content.replace(/\r?\n/g, '\r\n')
        : current.content.replace(/\r\n/g, '\n');
    triggerFileDownload(text, current.filename);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Scripts &amp; Bundle Export
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Customize launcher parameters once and every script, threshold, and your exported ZIP archive updates immediately.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onResetConfig}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Defaults</span>
            </button>
            <button
              type="button"
              onClick={onDownloadZip}
              disabled={exportingZip}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportingZip ? 'Building ZIP…' : 'Download Kit (.zip)'}</span>
            </button>
          </div>
        </div>

        {/* Config Form Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              exFAT Volume Label
            </span>
            <input
              type="text"
              value={config.volumeLabel}
              onChange={(e) => handleLabelChange(e.target.value)}
              maxLength={11}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Localhost Server Port
            </span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={config.serverPort}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 1024 && n <= 65535) onUpdateConfig({ serverPort: n });
              }}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Context Window (tokens)
            </span>
            <select
              value={config.contextSize}
              onChange={(e) => onUpdateConfig({ contextSize: Number(e.target.value) as ScriptConfig['contextSize'] })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            >
              <option value={8192}>8192 (Low RAM)</option>
              <option value={16384}>16384 (Recommended)</option>
              <option value={32768}>32768 (32 GB+ PCs)</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              GPU Acceleration Mode
            </span>
            <select
              value={config.gpuMode}
              onChange={(e) => onUpdateConfig({ gpuMode: e.target.value as ScriptConfig['gpuMode'] })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="disable">Disable (safest CPU mode)</option>
              <option value="auto">Auto (requires full llamafile)</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Tier 2 RAM Threshold (MB)
            </span>
            <input
              type="number"
              min={8000}
              max={64000}
              step={500}
              value={config.ramTierMediumMB}
              onChange={(e) => onUpdateConfig({ ramTierMediumMB: Number(e.target.value) || DEFAULT_SCRIPT_CONFIG.ramTierMediumMB })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Tier 3 RAM Threshold (MB)
            </span>
            <input
              type="number"
              min={16000}
              max={128000}
              step={1000}
              value={config.ramTierLargeMB}
              onChange={(e) => onUpdateConfig({ ramTierLargeMB: Number(e.target.value) || DEFAULT_SCRIPT_CONFIG.ramTierLargeMB })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Agent Temperature
            </span>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={config.temperature}
              onChange={(e) => onUpdateConfig({ temperature: Math.min(1, Math.max(0, Number(e.target.value))) })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Max Tool Output (chars)
            </span>
            <input
              type="number"
              min={2000}
              max={20000}
              step={500}
              value={config.maxToolOutputChars}
              onChange={(e) => onUpdateConfig({ maxToolOutputChars: Math.max(1000, Number(e.target.value) || 7000) })}
              className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        {/* LLM Quality & Speed Tuning */}
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                LLM Quality &amp; Speed Tuning
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tune llamafile memory, KV cache, and agent reasoning behavior for stronger offline accuracy
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {([
                { label: 'Strict', patch: { temperature: 0.1, topP: 0.85, repeatPenalty: 1.05 } },
                { label: 'Balanced', patch: { temperature: 0.2, topP: 0.9, repeatPenalty: 1.05 } },
                { label: 'Deep Reasoning', patch: { temperature: 0.35, topP: 0.95, repeatPenalty: 1.08 } },
              ] as const).map((preset) => {
                const active =
                  Math.abs(config.temperature - preset.patch.temperature) < 0.01 &&
                  Math.abs(config.topP - preset.patch.topP) < 0.01;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateConfig(preset.patch)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                KV Cache Quantization
              </span>
              <select
                value={config.kvCacheQuant}
                onChange={(e) => onUpdateConfig({ kvCacheQuant: e.target.value as ScriptConfig['kvCacheQuant'] })}
                className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="q8_0">q8_0 (Saves ~45% RAM, minimal loss)</option>
                <option value="q4_0">q4_0 (Lowest RAM for 8 GB PCs)</option>
                <option value="f16">f16 (Full precision, high RAM)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                CPU Inference Threads
              </span>
              <select
                value={config.threads === 'auto' ? 'auto' : String(config.threads)}
                onChange={(e) =>
                  onUpdateConfig({
                    threads: e.target.value === 'auto' ? 'auto' : Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="auto">Auto (Cores - 1 for OS headroom)</option>
                <option value="4">4 threads</option>
                <option value="6">6 threads</option>
                <option value="8">8 threads</option>
                <option value="12">12 threads</option>
                <option value="16">16 threads</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Top-P / Repeat Penalty
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={config.topP}
                  onChange={(e) => onUpdateConfig({ topP: Math.min(1, Math.max(0.1, Number(e.target.value))) })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  aria-label="Top-P"
                />
                <input
                  type="number"
                  min={1}
                  max={1.3}
                  step={0.01}
                  value={config.repeatPenalty}
                  onChange={(e) => onUpdateConfig({ repeatPenalty: Math.min(1.3, Math.max(1, Number(e.target.value))) })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  aria-label="Repeat Penalty"
                />
              </div>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Diagnostic Reasoning Style
              </span>
              <select
                value={config.reasoningMode}
                onChange={(e) => onUpdateConfig({ reasoningMode: e.target.value as ScriptConfig['reasoningMode'] })}
                className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="structured">Structured (Evidence → Cause → Risk)</option>
                <option value="concise">Concise (Direct answers)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.flashAttn}
                onChange={(e) => onUpdateConfig({ flashAttn: e.target.checked })}
                className="w-4 h-4 rounded-sm accent-blue-700"
              />
              <span>Enable Flash Attention (--flash-attn on)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoContextTrim}
                onChange={(e) => onUpdateConfig({ autoContextTrim: e.target.checked })}
                className="w-4 h-4 rounded-sm accent-blue-700"
              />
              <span>Auto-condense old tool logs to preserve context window</span>
            </label>
          </div>
        </div>
      </section>

      {/* Code Previewer */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(Object.keys(files) as ScriptTab[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {files[key].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <CopyButton value={current.content} label="Copy file" compact />
            <button
              type="button"
              onClick={handleDownloadSingle}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save {current.filename}</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{current.meta}</span>
          <div className="flex items-center gap-3">
            {activeTab === 'agent_gui' && (
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setGuiViewMode('preview')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    guiViewMode === 'preview'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Interactive Preview
                </button>
                <button
                  type="button"
                  onClick={() => setGuiViewMode('code')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    guiViewMode === 'code'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  HTML Source
                </button>
              </div>
            )}
            <span className="font-mono tabular-nums">{current.content.split('\n').length} lines</span>
          </div>
        </div>

        {activeTab === 'agent_gui' && guiViewMode === 'preview' ? (
          <div className="bg-slate-100 dark:bg-slate-950">
            <iframe
              title="RescueDrive Agent GUI Preview"
              srcDoc={current.content}
              sandbox="allow-scripts"
              className="w-full h-[640px] border-0 block bg-white"
            />
          </div>
        ) : (
          <div className="bg-slate-950 text-slate-100 p-5 overflow-x-auto max-h-[560px] overflow-y-auto">
            <pre className="text-xs leading-relaxed font-mono">{current.content}</pre>
          </div>
        )}
      </section>
    </div>
  );
}
