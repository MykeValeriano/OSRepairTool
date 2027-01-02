/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Download,
  FileCode2,
  HardDrive,
  Library,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import {
  DEFAULT_KB_DOCUMENTS,
  DEFAULT_SCRIPT_CONFIG,
  INITIAL_CHECKLIST,
  KIT_COMPONENTS,
} from './data/kitData';
import { ActiveSection, KbDocument, ScriptConfig, ThemeMode } from './types';
import { calculatePartitionMath, exportKitZip } from './utils/scriptGenerators';
import { DrivePlannerView } from './components/DrivePlannerView';
import { ChecklistView } from './components/ChecklistView';
import { ScriptsExportView } from './components/ScriptsExportView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { FieldGuideView } from './components/FieldGuideView';

const STORAGE_KEY = 'rescuedrive_studio_v1';

interface PersistedState {
  nominalGB: number;
  enabledIds: Record<string, boolean>;
  checkedIds: Record<string, boolean>;
  config: ScriptConfig;
  kbDocs: KbDocument[];
  theme: ThemeMode;
}

function buildDefaultEnabled(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const c of KIT_COMPONENTS) {
    map[c.id] = c.defaultEnabled;
  }
  return map;
}

function loadPersistedState(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

const NAV_ITEMS: Array<{ id: ActiveSection; label: string; icon: typeof HardDrive }> = [
  { id: 'planner', label: 'Drive Planner', icon: HardDrive },
  { id: 'checklist', label: 'Build Checklist', icon: CheckSquare },
  { id: 'scripts', label: 'Scripts & Export', icon: FileCode2 },
  { id: 'kb', label: 'Knowledge Base', icon: Library },
  { id: 'guide', label: 'Field Guide', icon: BookOpen },
];

export default function App() {
  const initial = useMemo(() => loadPersistedState(), []);

  const [section, setSection] = useState<ActiveSection>('planner');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [nominalGB, setNominalGB] = useState<number>(initial.nominalGB ?? 256);
  const [enabledIds, setEnabledIds] = useState<Record<string, boolean>>(
    () => ({ ...buildDefaultEnabled(), ...(initial.enabledIds ?? {}) }),
  );
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(
    () => initial.checkedIds ?? {},
  );
  const [config, setConfig] = useState<ScriptConfig>(
    () => ({ ...DEFAULT_SCRIPT_CONFIG, ...(initial.config ?? {}) }),
  );
  const [kbDocs, setKbDocs] = useState<KbDocument[]>(() => {
    if (!initial.kbDocs || initial.kbDocs.length === 0) return DEFAULT_KB_DOCUMENTS;
    const existingIds = new Set(initial.kbDocs.map((d) => d.id));
    const missingDefaults = DEFAULT_KB_DOCUMENTS.filter((d) => !existingIds.has(d.id));
    return missingDefaults.length > 0 ? [...initial.kbDocs, ...missingDefaults] : initial.kbDocs;
  });
  const [theme, setTheme] = useState<ThemeMode>(initial.theme ?? 'light');
  const [exportingZip, setExportingZip] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Persist user configuration locally
  useEffect(() => {
    try {
      const payload: PersistedState = {
        nominalGB,
        enabledIds,
        checkedIds,
        config,
        kbDocs,
        theme,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [nominalGB, enabledIds, checkedIds, config, kbDocs, theme]);

  const math = useMemo(
    () => calculatePartitionMath(nominalGB, KIT_COMPONENTS, enabledIds),
    [nominalGB, enabledIds],
  );

  const relevantChecklist = useMemo(
    () => INITIAL_CHECKLIST.filter((i) => !i.requiresComponentId || Boolean(enabledIds[i.requiresComponentId])),
    [enabledIds],
  );
  const completedCount = relevantChecklist.filter((i) => checkedIds[i.id]).length;

  const handleToggleComponent = (id: string) => {
    const target = KIT_COMPONENTS.find((c) => c.id === id);
    if (!target || target.required) return;

    setEnabledIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      // Treat thin vs full llamafile as mutually exclusive runtime choices
      if (id === 'llamafile_full' && next[id]) {
        next['llamafile_thin'] = false;
      } else if (id === 'llamafile_full' && !next[id]) {
        next['llamafile_thin'] = true;
      }
      return next;
    });
  };

  const handleUpdateConfig = (patch: Partial<ScriptConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleResetConfig = () => {
    setConfig(DEFAULT_SCRIPT_CONFIG);
  };

  const handleToggleCheck = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleResetChecks = () => {
    setCheckedIds({});
  };

  const handleUpdateKbDoc = (id: string, patch: Partial<KbDocument>) => {
    setKbDocs((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleAddKbDoc = (doc: KbDocument) => {
    setKbDocs((prev) => [...prev, doc]);
  };

  const handleDeleteKbDoc = (id: string) => {
    setKbDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const handleResetKbDocs = () => {
    setKbDocs(DEFAULT_KB_DOCUMENTS);
  };

  const handleDownloadZip = async () => {
    setExportingZip(true);
    setExportNotice(null);
    try {
      await exportKitZip(config, math, KIT_COMPONENTS, enabledIds, kbDocs);
      setExportNotice(`Exported ${config.volumeLabel}_RescueKit_${math.nominalGB}GB.zip`);
      window.setTimeout(() => setExportNotice(null), 3500);
    } catch {
      setExportNotice('Failed to generate ZIP archive. Please try again.');
      window.setTimeout(() => setExportNotice(null), 3500);
    } finally {
      setExportingZip(false);
    }
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === section) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
          RescueDrive Studio
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
        <div className="text-xs space-y-1.5 px-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Target drive</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {nominalGB === 1024 ? '1 TB' : `${nominalGB} GB`}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Reserve space</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {math.aiDataPreserveMB.toLocaleString()} MB
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Checklist</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {completedCount}/{relevantChecklist.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark mode</span>
            </>
          ) : (
            <>
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Light mode</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
                RescueDrive Studio
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={exportingZip}
            title="Download standalone kit ZIP bundle (agent, GUI, launchers, KB playbooks)"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exportingZip ? 'Building ZIP…' : 'Download Kit (.zip)'}</span>
          </button>
        </header>

        {/* Export Notification */}
        {exportNotice && (
          <div
            role="status"
            className="mx-4 sm:mx-8 mt-4 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {exportNotice}
          </div>
        )}

        {/* Content Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 w-full max-w-6xl mx-auto">
          {section === 'planner' && (
            <DrivePlannerView
              nominalGB={nominalGB}
              onChangeNominalGB={setNominalGB}
              components={KIT_COMPONENTS}
              enabledIds={enabledIds}
              onToggleComponent={handleToggleComponent}
              config={config}
              onUpdateConfig={handleUpdateConfig}
              math={math}
              kbDocs={kbDocs}
              onOpenScripts={() => setSection('scripts')}
            />
          )}

          {section === 'checklist' && (
            <ChecklistView
              items={INITIAL_CHECKLIST}
              checkedIds={checkedIds}
              onToggleCheck={handleToggleCheck}
              onResetChecks={handleResetChecks}
              enabledComponents={enabledIds}
              math={math}
              config={config}
              onOpenPlanner={() => setSection('planner')}
            />
          )}

          {section === 'scripts' && (
            <ScriptsExportView
              config={config}
              onUpdateConfig={handleUpdateConfig}
              onResetConfig={handleResetConfig}
              math={math}
              components={KIT_COMPONENTS}
              enabledIds={enabledIds}
              kbDocs={kbDocs}
              onDownloadZip={handleDownloadZip}
              exportingZip={exportingZip}
            />
          )}

          {section === 'kb' && (
            <KnowledgeBaseView
              docs={kbDocs}
              onUpdateDoc={handleUpdateKbDoc}
              onAddDoc={handleAddKbDoc}
              onDeleteDoc={handleDeleteKbDoc}
              onResetDocs={handleResetKbDocs}
            />
          )}

          {section === 'guide' && <FieldGuideView config={config} />}
        </main>
      </div>
    </div>
  );
}
