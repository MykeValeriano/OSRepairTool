import { useMemo, useState } from 'react';
import { Check, ExternalLink, RotateCcw, Search, Sparkles } from 'lucide-react';
import { PHASE_LABELS } from '../data/kitData';
import { ChecklistItem, PartitionMath, ScriptConfig } from '../types';

interface ChecklistViewProps {
  items: ChecklistItem[];
  checkedIds: Record<string, boolean>;
  onToggleCheck: (id: string) => void;
  onResetChecks: () => void;
  enabledComponents: Record<string, boolean>;
  math: PartitionMath;
  config: ScriptConfig;
  onOpenPlanner: () => void;
}

type StatusFilter = 'all' | 'remaining' | 'completed';

export function ChecklistView({
  items,
  checkedIds,
  onToggleCheck,
  onResetChecks,
  enabledComponents,
  math,
  config,
  onOpenPlanner,
}: ChecklistViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  // Show items relevant to the selected drive components (plus all universal tasks)
  const relevantItems = useMemo(
    () => items.filter((item) => !item.requiresComponentId || Boolean(enabledComponents[item.requiresComponentId])),
    [items, enabledComponents],
  );

  const completedCount = relevantItems.filter((item) => checkedIds[item.id]).length;
  const totalCount = relevantItems.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return relevantItems.filter((item) => {
      const done = Boolean(checkedIds[item.id]);
      if (filter === 'remaining' && done) return false;
      if (filter === 'completed' && !done) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.detail.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [relevantItems, checkedIds, filter, query]);

  const phases = ([1, 2, 3, 4, 5] as const).map((phase) => ({
    phase,
    meta: PHASE_LABELS[phase],
    rows: filteredItems.filter((item) => item.phase === phase),
  })).filter((p) => p.rows.length > 0);

  return (
    <div className="space-y-6">
      {/* Header & Progress */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Build Checklist
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Phases 1–3 are now automated by <code className="font-mono text-xs">RescueDrive_Setup</code>. Use this checklist as a manual fallback reference and to complete Phases 4–5 after your USB finishes building.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {completedCount} / {totalCount} done ({progressPct}%)
            </span>
            <button
              type="button"
              onClick={onResetChecks}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Auto-Installer Shortcut Callout */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/25 px-4 py-3 text-xs">
          <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
            <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Want to skip manual downloading, partitioning, and copying? Run the single generated installer from Drive Planner Step 4 — then come back here for <strong>Phases 4 &amp; 5</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenPlanner}
            className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Go to Drive Planner →
          </button>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Exact reminder numbers */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Ventoy2Disk reserve: <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{math.aiDataPreserveMB.toLocaleString()} MB</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Partition style: <strong className="font-mono text-slate-800 dark:text-slate-200">{config.partitionStyle}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            exFAT label: <strong className="font-mono text-slate-800 dark:text-slate-200">{config.volumeLabel}</strong>
          </span>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
            {([
              { id: 'all', label: 'All Steps' },
              { id: 'remaining', label: 'Remaining' },
              { id: 'completed', label: 'Completed' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter checklist steps..."
              className="w-full pl-9 pr-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>
        </div>
      </section>

      {/* Phase Groups */}
      {phases.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No steps match your current filter</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Clear your search query or switch back to All Steps.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {phases.map(({ phase, meta, rows }) => (
            <section
              key={phase}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{meta.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{meta.subtitle}</p>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map((item) => {
                  const done = Boolean(checkedIds[item.id]);
                  return (
                    <div
                      key={item.id}
                      onClick={() => onToggleCheck(item.id)}
                      className="flex items-start gap-3.5 px-6 py-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={done}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleCheck(item.id);
                        }}
                        className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          done
                            ? 'bg-blue-700 border-blue-700 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                        }`}
                      >
                        {done && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span
                            className={`text-sm font-medium ${
                              done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.title}
                          </span>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                            {item.sizeLabel && <span>{item.sizeLabel}</span>}
                            {item.destination && (
                              <>
                                {item.sizeLabel && <span aria-hidden="true">·</span>}
                                <span>{item.destination}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.detail}</p>
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline pt-0.5"
                          >
                            Open {item.urlLabel || 'Download Page'}
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
