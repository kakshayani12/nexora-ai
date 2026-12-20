import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  LayoutDashboard,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DashboardRecord, NexoraRoute, ProjectRecord } from '../types/nexora';

interface MyDashboardsViewProps {
  dashboards: DashboardRecord[];
  projects: ProjectRecord[];
  initialProjectFilter: number | 'all';
  onOpenDashboard: (id: string) => void;
  onRenameDashboard: (id: string, title: string) => Promise<void>;
  onDuplicateDashboard: (id: string) => Promise<void>;
  onDeleteDashboard: (id: string) => Promise<void>;
  onNavigate: (route: NexoraRoute) => void;
}

export function MyDashboardsView({
  dashboards,
  projects,
  initialProjectFilter,
  onOpenDashboard,
  onRenameDashboard,
  onDuplicateDashboard,
  onDeleteDashboard,
  onNavigate,
}: MyDashboardsViewProps) {
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<number | 'all'>(initialProjectFilter);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const filtered = dashboards.filter((d) => {
    const matchProj = projectFilter === 'all' || d.projectId === projectFilter;
    const matchQuery =
      !search.trim() ||
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.domain.toLowerCase().includes(search.toLowerCase());
    return matchProj && matchQuery;
  });

  if (dashboards.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-20 px-6 text-center max-w-xl mx-auto">
        <LayoutDashboard className="w-8 h-8 text-slate-400 mx-auto mb-4" />
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No dashboards saved yet
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Upload a CSV, Excel workbook, or ZIP archive in Datasets to automatically generate your first interactive dashboard.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('datasets')}
          className="mt-6 inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          Go to Datasets
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dashboards…"
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
        {projects.length > 0 && (
          <select
            value={projectFilter === 'all' ? 'all' : String(projectFilter)}
            onChange={(e) =>
              setProjectFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-14 text-center text-sm text-slate-500">
          No dashboards match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((db) => {
            const proj = projects.find((p) => p.id === db.projectId);
            const isEditing = editingId === db.id;
            return (
              <div
                key={db.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-blue-600">{db.domain}</span>
                    <span className="text-slate-400 truncate">
                      {proj ? proj.name : db.isCleanedCopy ? 'Cleaned copy' : 'Original'}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 h-8 px-2.5 rounded-lg border border-blue-400 text-sm text-slate-900"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (editTitle.trim()) {
                            await onRenameDashboard(db.id, editTitle.trim());
                          }
                          setEditingId(null);
                        }}
                        className="p-1.5 rounded bg-blue-600 text-white cursor-pointer"
                        aria-label="Save title"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded border border-slate-200 text-slate-500 cursor-pointer"
                        aria-label="Cancel rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 truncate">
                      {db.title}
                    </h2>
                  )}

                  <p className="mt-2 text-xs font-mono tabular-nums text-slate-500">
                    {db.rowCount.toLocaleString()} rows · {db.columnCount} columns
                  </p>
                  {db.customCharts && db.customCharts.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">
                      +{db.customCharts.length} custom chart{db.customCharts.length === 1 ? '' : 's'}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(db.id);
                        setEditTitle(db.title);
                      }}
                      title="Rename dashboard"
                      aria-label={`Rename ${db.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDuplicateDashboard(db.id)}
                      title="Duplicate dashboard"
                      aria-label={`Duplicate ${db.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-blue-600 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteDashboard(db.id)}
                      title="Delete dashboard"
                      aria-label={`Delete ${db.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDashboard(db.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Open dashboard
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
