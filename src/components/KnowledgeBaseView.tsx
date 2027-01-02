import { useMemo, useState } from 'react';
import { Download, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { KbDocument } from '../types';
import { runKbSearch, triggerFileDownload } from '../utils/scriptGenerators';
import { CopyButton } from './CopyButton';

interface KnowledgeBaseViewProps {
  docs: KbDocument[];
  onUpdateDoc: (id: string, patch: Partial<KbDocument>) => void;
  onAddDoc: (doc: KbDocument) => void;
  onDeleteDoc: (id: string) => void;
  onResetDocs: () => void;
}

export function KnowledgeBaseView({
  docs,
  onUpdateDoc,
  onAddDoc,
  onDeleteDoc,
  onResetDocs,
}: KnowledgeBaseViewProps) {
  const [selectedId, setSelectedId] = useState<string>(docs[0]?.id ?? '');
  const [testQuery, setTestQuery] = useState('INACCESSIBLE_BOOT_DEVICE');
  const [newTitle, setNewTitle] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  const selectedDoc = useMemo(
    () => docs.find((d) => d.id === selectedId) ?? docs[0],
    [docs, selectedId],
  );

  const searchHits = useMemo(() => runKbSearch(testQuery, docs), [testQuery, docs]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom_playbook';
    const nextIdx = String(docs.length + 1).padStart(2, '0');
    const id = `custom_${Date.now()}`;
    const doc: KbDocument = {
      id,
      filename: `${nextIdx}_${slug}.md`,
      title: trimmed,
      summary: 'Custom offline troubleshooting playbook embedded in RescueDrive_Setup and ZIP exports.',
      content: `# ${trimmed}\n\n## Symptoms\n- Describe the error message or stop code.\n\n## Read-Only Checks\n- List diagnostic steps before modifying system files.\n\n## Repair Commands\n- Add verified commands for Linux or WinPE.`,
      isCustom: true,
    };
    onAddDoc(doc);
    setSelectedId(id);
    setNewTitle('');
    setShowNewForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Search Tester */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Offline Knowledge Base
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Edit or add Markdown playbooks — your changes are automatically embedded in <span className="font-mono text-xs">RescueDrive_Setup</span> and ZIP exports under <span className="font-mono text-xs">agent/kb/</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetDocs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore defaults</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New playbook</span>
            </button>
          </div>
        </div>

        {showNewForm && (
          <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Playbook title (e.g. Intel VMD Storage Drivers)"
              className="flex-1 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              autoFocus
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Retrieval Tester mirroring agent.py */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Test agent.py Retrieval (BM25 Section RAG)
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Splits Markdown by ## headings and returns top 3 IDF-weighted sections
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Try: bcdboot EFI, DISM esd, chntpw, BitLocker, pending.xml..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {['bcdboot EFI', 'DISM esd', 'chntpw', 'pending.xml', 'MemTest86'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setTestQuery(sample)}
                  className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {testQuery.trim() && (
            <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-col gap-1.5">
              {searchHits.length === 0 ? (
                <span>No matching KB sections found for “{testQuery}”.</span>
              ) : (
                searchHits.slice(0, 3).map((hit, i) => (
                  <button
                    key={`${hit.doc.id}-${i}`}
                    type="button"
                    onClick={() => setSelectedId(hit.doc.id)}
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-left hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                  >
                    <span className="font-mono tabular-nums text-slate-500">#{i + 1}</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{hit.doc.filename}</span>
                    <span aria-hidden="true">→</span>
                    <span className="text-slate-700 dark:text-slate-300">{hit.heading}</span>
                    <span className="font-mono tabular-nums text-slate-500">(BM25 {hit.score})</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </section>

      {/* Split Playbook List + Editor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Playbooks ({docs.length})
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {docs.map((doc) => {
              const active = selectedDoc?.id === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedId(doc.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer space-y-1 ${
                    active
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-medium truncate ${active ? 'text-blue-800 dark:text-blue-300' : 'text-slate-900 dark:text-slate-100'}`}>
                      {doc.title}
                    </span>
                    {doc.isCustom && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">Custom</span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">{doc.filename}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{doc.summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {selectedDoc ? (
            <>
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">agent/kb/{selectedDoc.filename}</p>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate mt-0.5">
                    {selectedDoc.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <CopyButton value={selectedDoc.content} label="Copy" compact />
                  <button
                    type="button"
                    onClick={() => triggerFileDownload(selectedDoc.content, selectedDoc.filename)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save .md</span>
                  </button>
                  {selectedDoc.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteDoc(selectedDoc.id);
                        setSelectedId(docs.find((d) => d.id !== selectedDoc.id)?.id ?? '');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      aria-label={`Delete ${selectedDoc.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-3">
                <label className="block">
                  <span className="sr-only">Markdown content editor</span>
                  <textarea
                    value={selectedDoc.content}
                    onChange={(e) => onUpdateDoc(selectedDoc.id, { content: e.target.value })}
                    rows={18}
                    spellCheck={false}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed focus-visible:outline-2 focus-visible:outline-blue-600"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Changes persist locally and are automatically included in ZIP exports.</span>
                  <span className="font-mono tabular-nums">{selectedDoc.content.length.toLocaleString()} chars</span>
                </div>
              </div>
            </>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500">Select a playbook to edit.</div>
          )}
        </div>
      </section>
    </div>
  );
}
