import { AppAppearancePanel } from '../components/AppAppearancePanel';
import { DashboardThemePanel } from '../components/DashboardThemePanel';
import type { AppAppearanceConfig, AppPreferences, DashboardThemeConfig } from '../types/nexora';

interface NexoraSettingsViewProps {
  appearance: AppAppearanceConfig;
  defaultDashboardTheme: DashboardThemeConfig;
  appPreferences: AppPreferences;
  onChangeAppearance: (next: AppAppearanceConfig) => void;
  onUpdateDefaultTheme: (next: DashboardThemeConfig) => Promise<void>;
  onUpdateAppPreferences: (next: AppPreferences) => Promise<void>;
}

export function NexoraSettingsView({
  appearance,
  defaultDashboardTheme,
  appPreferences,
  onChangeAppearance,
  onUpdateDefaultTheme,
  onUpdateAppPreferences,
}: NexoraSettingsViewProps) {
  return (
    <div className="max-w-4xl space-y-6">
      {/* Main App Appearance & Dark Mode */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <AppAppearancePanel appearance={appearance} onChange={onChangeAppearance} />
      </div>

      {/* Separate Default Dashboard Theme Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <DashboardThemePanel
          theme={defaultDashboardTheme}
          onChange={(next) => void onUpdateDefaultTheme(next)}
          onSaveAsDefault={(next) => void onUpdateDefaultTheme(next)}
        />
      </div>

      {/* Main Workspace UI Preferences */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Workspace Preferences
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Controls how the main Nexora navigation and tables feel. Kept separate from your dashboard colours above.
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <div className="text-sm font-medium text-slate-900">Layout Density</div>
            <div className="text-xs text-slate-500">
              Choose spacious cards or tighter rows for detailed tables.
            </div>
          </div>
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-xs">
            {(['comfortable', 'compact'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => void onUpdateAppPreferences({ ...appPreferences, density: d })}
                className={`px-3 py-1.5 rounded-md capitalize cursor-pointer ${
                  appPreferences.density === d
                    ? 'bg-white font-medium text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900">Start with Collapsed Sidebar</div>
            <div className="text-xs text-slate-500">
              Give charts and tables extra horizontal space on desktop screens.
            </div>
          </div>
          <input
            type="checkbox"
            checked={appPreferences.sidebarCollapsed}
            onChange={(e) =>
              void onUpdateAppPreferences({
                ...appPreferences,
                sidebarCollapsed: e.target.checked,
              })
            }
            className="w-4 h-4 accent-blue-600 rounded"
          />
        </label>

        <label className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900">
              Show Business Insights Panel by Default
            </div>
            <div className="text-xs text-slate-500">
              Automatically include prioritised findings below generated dashboard charts.
            </div>
          </div>
          <input
            type="checkbox"
            checked={defaultDashboardTheme.showFindingsPanel}
            onChange={(e) =>
              void onUpdateDefaultTheme({
                ...defaultDashboardTheme,
                showFindingsPanel: e.target.checked,
              })
            }
            className="w-4 h-4 accent-blue-600 rounded"
          />
        </label>
      </div>
    </div>
  );
}
