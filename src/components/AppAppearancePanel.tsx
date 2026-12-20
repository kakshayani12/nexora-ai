import { Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import type { AppAppearanceConfig, AppThemeMode } from '../types/nexora';
import {
  buildAppAppearanceFromDarkPreset,
  DARK_PALETTES,
  DEFAULT_APP_APPEARANCE,
} from '../utils/themes';

interface AppAppearancePanelProps {
  appearance: AppAppearanceConfig;
  onChange: (next: AppAppearanceConfig) => void;
}

export function AppAppearancePanel({ appearance, onChange }: AppAppearancePanelProps) {
  const modeOptions: { id: AppThemeMode; label: string; desc: string; icon: typeof Sun }[] = [
    { id: 'light', label: 'Light Mode', desc: 'Crisp off-white workspace', icon: Sun },
    { id: 'dark', label: 'Dark Mode', desc: 'Comfortable low-light palette', icon: Moon },
    { id: 'system', label: 'System Default', desc: 'Matches your device setting', icon: Monitor },
  ];

  const handleReset = () => {
    onChange({
      ...DEFAULT_APP_APPEARANCE,
      mode: appearance.mode,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Appearance &amp; Dark Mode
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Applies immediately across navigation, cards, tables, uploads, AI Analyst, and your profile.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset colours
        </button>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {modeOptions.map((opt) => {
          const Icon = opt.icon;
          const active = appearance.mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...appearance, mode: opt.id })}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-500/25'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <Icon className={`w-4 h-4 mb-2 ${active ? 'text-blue-600' : 'text-slate-500'}`} />
              <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
              <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
            </button>
          );
        })}
      </div>

      {/* 7 Ready-Made Dark Palettes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            Dark Mode Palettes (7 curated themes)
          </span>
          <span className="text-[11px] text-slate-500">
            Selecting a palette applies it immediately in Dark or System-Dark mode
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DARK_PALETTES.map((p) => {
            const active = appearance.darkPaletteId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onChange(
                    buildAppAppearanceFromDarkPreset(
                      p.id,
                      appearance.mode === 'light' ? 'dark' : appearance.mode,
                    ),
                  )
                }
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 ring-1 ring-blue-500/30'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
                style={{
                  backgroundColor: p.background,
                  color: p.text,
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold truncate">{p.label}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.primaryAccent }}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="flex-1 h-4 rounded-sm" style={{ backgroundColor: p.sidebar }} />
                  <span className="flex-1 h-4 rounded-sm" style={{ backgroundColor: p.card }} />
                  <span className="flex-1 h-4 rounded-sm" style={{ backgroundColor: p.primaryAccent }} />
                  <span className="flex-1 h-4 rounded-sm" style={{ backgroundColor: p.secondaryAccent }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Dark Surface & Accent Adjustments */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <span className="text-xs font-semibold text-slate-700 block">
          Custom Dark Palette Adjustments
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(
            [
              { key: 'accentColor', label: 'Primary Accent' },
              { key: 'secondaryAccent', label: 'Secondary Accent' },
              { key: 'backgroundColor', label: 'Background' },
              { key: 'sidebarColor', label: 'Sidebar' },
              { key: 'cardColor', label: 'Cards' },
              { key: 'borderColor', label: 'Borders' },
              { key: 'textColor', label: 'Main Text' },
              { key: 'textMutedColor', label: 'Secondary Text' },
            ] as const
          ).map((field) => (
            <label
              key={field.key}
              className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
            >
              <input
                type="color"
                value={appearance[field.key]}
                onChange={(e) =>
                  onChange({
                    ...appearance,
                    mode: appearance.mode === 'light' ? 'dark' : appearance.mode,
                    [field.key]: e.target.value,
                  })
                }
                className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-700 truncate">
                  {field.label}
                </div>
                <div className="text-[10px] font-mono text-slate-400 uppercase truncate">
                  {appearance[field.key]}
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
