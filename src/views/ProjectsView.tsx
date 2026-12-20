import { useState, type FormEvent } from 'react';
import { FolderKanban, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import type { DashboardRecord, DatasetSummary, ProjectRecord } from '../types/nexora';

interface ProjectsViewProps {
  projects: ProjectRecord[];
  datasets: DatasetSummary[];
  dashboards: DashboardRecord[];
  onCreateProject: (name: string, description: string) => Promise<void>;
  onUpdateProject: (id: number, name: string, description: string) => Promise<void>;
  onDeleteProject: (id: number) => Promise<void>;
  onOpenProjectDashboards: (projectId: number) => void;
}

export function ProjectsView({
  projects,
  datasets,
  dashboards,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onOpenProjectDashboards,
}: ProjectsViewProps) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreateProject(name.trim(), desc.trim());
      setName('');
      setDesc('');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (id: number) => {
    if (!editName.trim()) return;
    await onUpdateProject(id, editName.trim(), editDesc.trim());
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Organise work into Projects
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Group related datasets and dashboards together for quarterly reporting, teams, or clients.
        </p>

        <form onSubmit={handleCreate} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name (e.g. Q4 Revenue Review)"
            className="md:col-span-4 h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="md:col-span-6 h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!name.trim() || creating}
            className="md:col-span-2 h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        </form>
      </div>

      {projects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center">
          <FolderKanban className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900">
            No projects yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Create your first project above to keep datasets and dashboards neatly grouped.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((p) => {
            const dsCount = datasets.filter((d) => d.projectId === p.id).length;
            const dbCount = dashboards.filter((d) => d.projectId === p.id).length;
            const isEditing = editingId === p.id;
            return (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900"
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Description"
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                    />
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(p.id)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 text-xs text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FolderKanban className="w-4 h-4 text-blue-600 shrink-0" />
                        <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                          {p.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(p.id);
                            setEditName(p.name);
                            setEditDesc(p.description);
                          }}
                          aria-label={`Rename ${p.name}`}
                          className="p-1.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteProject(p.id)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {p.description && (
                      <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                        {p.description}
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-500 tabular-nums">
                    {dsCount} dataset{dsCount === 1 ? '' : 's'} · {dbCount} dashboard{dbCount === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenProjectDashboards(p.id)}
                    className="font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    View dashboards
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
