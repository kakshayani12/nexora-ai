import {
  ArrowRight,
  Database,
  FolderKanban,
  LayoutDashboard,
  MessageSquareText,
  Upload,
} from 'lucide-react';
import type {
  DashboardRecord,
  DatasetSummary,
  NexoraRoute,
  ProjectRecord,
  UserProfile,
} from '../types/nexora';

interface OverviewViewProps {
  profile: UserProfile | null;
  projects: ProjectRecord[];
  datasets: DatasetSummary[];
  dashboards: DashboardRecord[];
  onNavigate: (route: NexoraRoute) => void;
  onOpenDashboard: (dashboardId: string) => void;
}

export function OverviewView({
  profile,
  projects,
  datasets,
  dashboards,
  onNavigate,
  onOpenDashboard,
}: OverviewViewProps) {
  const firstName = (profile?.displayName || 'there').split(/\s+/)[0];
  const totalRows = datasets.reduce((sum, d) => sum + d.rowCount, 0);

  return (
    <div className="space-y-7">
      {/* Calm Welcome Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-9">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Welcome back, {firstName}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            Upload your business files to automatically inspect data quality, build an
            interactive dashboard tailored to your numbers, and ask follow-up questions
            in plain English.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload Dataset
            </button>
            {dashboards.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenDashboard(dashboards[0].id)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 cursor-pointer"
              >
                Open Latest Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Workspace KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">Projects</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
            {projects.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Private folders</div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">Saved Datasets</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
            {datasets.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {totalRows > 0 ? `${totalRows.toLocaleString()} total rows` : 'CSV, Excel, ZIP'}
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">My Dashboards</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
            {dashboards.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Saved to your account</div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">Supported Files</div>
          <div className="mt-2 font-mono text-lg font-bold text-slate-900 pt-1.5">
            CSV · XLSX · XLS · ZIP
          </div>
          <div className="mt-1.5 text-xs text-slate-500">Multi-sheet &amp; nested folders</div>
        </div>
      </div>

      {/* Simple Workflow Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          {
            route: 'projects' as NexoraRoute,
            icon: FolderKanban,
            title: 'Organise Projects',
            desc: 'Group related files and dashboards by team, client, or period.',
          },
          {
            route: 'datasets' as NexoraRoute,
            icon: Database,
            title: 'Upload & Inspect',
            desc: 'Review quality checks, cleaning steps, and suggested joins.',
          },
          {
            route: 'dashboards' as NexoraRoute,
            icon: LayoutDashboard,
            title: 'Build Dashboards',
            desc: 'Explore adaptive charts with 20 curated palettes and exports.',
          },
          {
            route: 'ask' as NexoraRoute,
            icon: MessageSquareText,
            title: 'Ask AI Analyst',
            desc: 'Get plain-language answers and add suggested charts in one click.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.route}
              type="button"
              onClick={() => onNavigate(card.route)}
              className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
            >
              <Icon className="w-5 h-5 text-blue-600 mb-3" />
              <h3 className="font-display text-sm font-semibold text-slate-900">{card.title}</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{card.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Recent Dashboards */}
      {dashboards.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Recent Dashboards
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('dashboards')}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {dashboards.slice(0, 5).map((db) => (
              <button
                key={db.id}
                type="button"
                onClick={() => onOpenDashboard(db.id)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{db.title}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {db.domain} · {db.rowCount.toLocaleString()} rows · {db.columnCount} columns
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
