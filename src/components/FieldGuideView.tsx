import { useState } from 'react';
import { BIOS_BOOT_KEYS, CAPABILITY_MATRIX } from '../data/kitData';
import { ScriptConfig } from '../types';
import { CopyButton } from './CopyButton';

interface FieldGuideViewProps {
  config: ScriptConfig;
}

type BootMode = 'linux' | 'winpe';

export function FieldGuideView({ config }: FieldGuideViewProps) {
  const [mode, setMode] = useState<BootMode>('linux');

  const linuxMountCmd = `mkdir -p /mnt/ai && mount /dev/disk/by-label/${config.volumeLabel} /mnt/ai\nbash /mnt/ai/launch.sh`;
  const linuxDislockerCmd = `mkdir -p /mnt/dislocker /mnt/win_ro\ndislocker -V /dev/nvme0n1p3 -p<48-DIGIT-KEY> -- /mnt/dislocker\nmount -o loop,ro /mnt/dislocker/dislocker-file /mnt/win_ro`;
  const winpeLaunchCmd = `D:\\launch.bat`;
  const winpeDismCmd = `DISM /Image:C:\\ /Cleanup-Image /RestoreHealth /Source:wim:E:\\sources\\install.wim:1 /LimitAccess /ScratchDir:C:\\Windows\\Temp`;
  const winpeUnlockCmd = `manage-bde -unlock C: -RecoveryPassword <48-DIGIT-KEY>`;

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Field Guide &amp; Boot Workflows
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Use Linux mode first for hardware triage and raw recovery, then switch to WinPE for native Windows servicing.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('linux')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'linux'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Linux (SystemRescue)
            </button>
            <button
              type="button"
              onClick={() => setMode('winpe')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'winpe'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Windows (Hiren’s PE)
            </button>
          </div>
        </div>

        {mode === 'linux' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Booting SystemRescue with copytoram
              </h2>
              <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Plug the USB into the broken PC and open the boot menu (typically <span className="font-mono">F12</span>, <span className="font-mono">F11</span>, <span className="font-mono">F8</span>, or <span className="font-mono">Esc</span>).</li>
                <li>In Ventoy, select <span className="font-mono text-xs">systemrescue-13.04-amd64.iso</span>.</li>
                <li>Press <span className="font-mono">e</span> (UEFI) or <span className="font-mono">Tab</span> (Legacy BIOS), append <span className="font-mono font-medium">copytoram</span> to the kernel line, then boot.</li>
                <li>Wait for the OS to load into RAM, then mount <span className="font-mono">{config.volumeLabel}</span> and run <span className="font-mono">launch.sh</span>.</li>
                <li>Start with: “Scan the system, check SMART health on all drives, and inspect why Windows won’t boot.”</li>
              </ol>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Mount &amp; Launch AI Agent</span>
                  <CopyButton value={linuxMountCmd} compact />
                </div>
                <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  {linuxMountCmd}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Manual BitLocker Read-Only Unlock</span>
                  <CopyButton value={linuxDislockerCmd} compact />
                </div>
                <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  {linuxDislockerCmd}
                </pre>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Running Native Repairs in Hiren’s BootCD PE
              </h2>
              <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Reboot to Ventoy and select <span className="font-mono text-xs">HBCD_PE_x64_v2.0.3.iso</span>.</li>
                <li>If you need offline <span className="font-mono">DISM /RestoreHealth</span>, open This PC, browse to <span className="font-mono">{config.volumeLabel}\isos\</span>, and double-click <span className="font-mono">Win11_x64.iso</span> to mount it as a virtual DVD drive.</li>
                <li>Open Command Prompt on the desktop, check which drive letter holds <span className="font-mono">{config.volumeLabel}</span> (commonly <span className="font-mono">D:</span> or <span className="font-mono">E:</span>), and run <span className="font-mono">launch.bat</span>.</li>
                <li>The same agent starts with native <span className="font-mono">wevtutil</span>, <span className="font-mono">bcdedit</span>, <span className="font-mono">DISM</span>, <span className="font-mono">SFC</span>, and <span className="font-mono">manage-bde</span> tools.</li>
              </ol>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Launch Agent (adjust drive letter)</span>
                  <CopyButton value={winpeLaunchCmd} compact />
                </div>
                <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  {winpeLaunchCmd}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Offline DISM RestoreHealth Example</span>
                  <CopyButton value={winpeDismCmd} compact />
                </div>
                <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  {winpeDismCmd}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Native BitLocker Unlock</span>
                  <CopyButton value={winpeUnlockCmd} compact />
                </div>
                <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  {winpeUnlockCmd}
                </pre>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Capability Comparison Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Environment Capability Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Which boot mode handles each diagnostic and repair task best
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-6">Task</th>
                <th className="py-3 px-6">SystemRescue (Linux)</th>
                <th className="py-3 px-6">Hiren’s BootCD PE (Win11)</th>
                <th className="py-3 px-6">Preferred</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {CAPABILITY_MATRIX.map((row) => (
                <tr key={row.capability} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{row.capability}</td>
                  <td className="py-3 px-6 text-xs text-slate-600 dark:text-slate-400">{row.linux}</td>
                  <td className="py-3 px-6 text-xs text-slate-600 dark:text-slate-400">{row.winpe}</td>
                  <td className="py-3 px-6 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">{row.recommended}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Brand BIOS Boot Menu Keys */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            BIOS Boot Menu &amp; Setup Keys by Brand
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tap the boot menu key repeatedly right after pressing the power button
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-6">Brand</th>
                <th className="py-3 px-6">Boot Menu</th>
                <th className="py-3 px-6">BIOS Setup</th>
                <th className="py-3 px-6">Tip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {BIOS_BOOT_KEYS.map((row) => (
                <tr key={row.vendor} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-2.5 px-6 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{row.vendor}</td>
                  <td className="py-2.5 px-6 text-xs font-mono text-blue-700 dark:text-blue-400 whitespace-nowrap">{row.bootMenu}</td>
                  <td className="py-2.5 px-6 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">{row.biosSetup}</td>
                  <td className="py-2.5 px-6 text-xs text-slate-600 dark:text-slate-400">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pre-Flight Verify & Updating Commands */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Verify or Update Your USB Anytime
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <code className="font-mono">RescueDrive_Setup</code> runs <code className="font-mono">verify_usb</code> automatically at the end. Use these commands later to re-verify hashes or add new models without erasing your USB.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Re-verify on Windows PowerShell ({config.volumeLabel})</span>
              <CopyButton value=".\verify_usb.ps1 -Hash" compact />
            </div>
            <pre className="rounded-lg bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto border border-slate-800">
              {'.\\verify_usb.ps1 -Hash'}
            </pre>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Re-verify on Linux / macOS</span>
              <CopyButton value="bash verify_usb.sh --hash" compact />
            </div>
            <pre className="rounded-lg bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto border border-slate-800">
              {'bash verify_usb.sh --hash'}
            </pre>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Update models/kit on Linux (keeps partitions)</span>
              <CopyButton value="sudo bash ~/Downloads/RescueDrive_Setup.sh --skip-partition" compact />
            </div>
            <pre className="rounded-lg bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto border border-slate-800">
              {'sudo bash ~/Downloads/RescueDrive_Setup.sh --skip-partition'}
            </pre>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Update models/kit on Windows (keeps partitions)</span>
              <CopyButton value={'powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\RescueDrive_Setup.ps1" -SkipPartition'} compact />
            </div>
            <pre className="rounded-lg bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto border border-slate-800">
              {'.\\RescueDrive_Setup.ps1 -SkipPartition'}
            </pre>
          </div>
        </div>
      </section>

      {/* Critical Real-World Gotchas */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            title: 'BitLocker Encryption',
            body: 'Modern Windows 11 PCs often enable Device Encryption automatically. Booting from USB changes UEFI state so the TPM will not auto-unlock. Obtain the 48-digit BitLocker Recovery Key before mounting or attempting repairs.',
          },
          {
            title: 'Secure Boot & MOK Enrollment',
            body: 'Enroll Ventoy’s MOK key on first UEFI boot if prompted. Hiren’s BootCD PE v2.0.3 supports Secure Boot out of the box. If an older host blocks SystemRescue, disable Secure Boot temporarily and re-enable it afterward.',
          },
          {
            title: 'Failing Hardware Stop Rule',
            body: 'If smartctl reports Media and Data Integrity Errors > 0, Reallocated_Sector_Ct > 0, or Critical Warning != 0x00, stop OS repairs immediately. Running chkdsk or DISM on dying NAND can destroy recoverable files—switch to ddrescue first.',
          },
          {
            title: 'Intel VMD & llamafile Quirks',
            body: "Hiren’s BootCD PE v2.0.3 includes Intel VMD drivers so NVMe drives remain visible on modern laptops. If Linux ever reports a binary-format error running /tmp/llamafile, invoke it explicitly with sh /tmp/llamafile instead.",
          },
          {
            title: 'High-Risk Confirmation & Audit Log',
            body: `agent.py scans proposed commands for destructive patterns (diskpart clean, format, rm -rf, dd of=/dev/...) and requires typing CONFIRM in uppercase. Every prompt, tool call, and output is logged to ${config.volumeLabel}/backups/session_<date>.log.`,
          },
          {
            title: 'RAM Testing Before Repairs',
            body: 'If you see 0x50 PAGE_FAULT_IN_NONPAGED_AREA or 0x1A MEMORY_MANAGEMENT crashes, boot memtest86plus.iso from Ventoy first. Bad RAM silently corrupts files written during DISM or chkdsk repairs.',
          },
          {
            title: 'Offline Browser GUI & Approval-Gated Plan',
            body: `Launching launch.bat (Windows PE) or launch.sh on a Linux desktop opens the RescueDrive Agent GUI automatically in your browser (pass --cli for terminal mode). Describe what’s wrong in plain English or click Start Automatic Check—approve, skip, or abort every step visually (high-risk commands still require CONFIRM), and rebooted sessions pick up automatically from ${config.volumeLabel}/backups/active_case.json.`,
          },
          {
            title: 'Manual Model Selection (Linux)',
            body: 'Run bash /mnt/ai/launch.sh --pick to choose a specific GGUF model (such as Qwen3-Coder-30B-A3B or gpt-oss-20b) instead of RAM auto-selection.',
          },
        ].map((item) => (
          <div
            key={item.title}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{item.title}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
