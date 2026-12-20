import { useState } from 'react';
import { Bookmark, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import type { DashboardThemeConfig, PaletteFamily } from '../types/nexora';
import {
  buildDashboardThemeFromPreset,
  DASHBOARD_PALETTES,
  DEFAULT_DASHBOARD_THEME,
  PALETTE_FAMILIES,
} from '../utils/themes';

interface DashboardThemePanelProps {
  theme: DashboardThemeConfig;
  onChange: (next: DashboardThemeConfig) => void;
  onSaveAsDefault?: (theme: DashboardThemeConfig) => void;
  compactHeader?: boolean;
}

export function DashboardThemePanel({
  theme,
  onChange,
  onSaveAsDefault,
  compactHeader = false,
}: DashboardThemePanelProps) {
  const [activeFamily, setActiveFamily] = useState<PaletteFamily | 'All'>('All');

  const visiblePalettes =
    activeFamily === 'All'
      ? DASHBOARD_PALETTES
      : DASHBOARD_PALETTES.filter((p) => p.family === activeFamily);

  const handleMode = (mode: 'light' | 'dark') => {
    onChange(buildDashboardThemeFromPreset(theme.paletteId, mode, theme.showFindingsPanel));
  };

  const handleChartColorChange = (idx: number, hex: string) => {
    const nextColors = [...theme.chartColors];
    nextColors[idx] = hex;
    onChange({ ...theme, chartColors: nextColors });
  };

  return (
    <div className="space-y-6">
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600" />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Dashboard Colours &amp; Theme
              </h3>
              <p className="text-xs text-slate-500">
                Applies only to generated dashboards — keeps the main Nexora workspace calm and light.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_DASHBOARD_THEME)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            {onSaveAsDefault && (
              <button
                type="button"
                onClick={() => onSaveAsDefault(theme)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                Save as default
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live Preview Strip */}
      <div
        className="rounded-xl p-4 border transition-colors"
        style={{
          backgroundColor: theme.backgroundColor,
          borderColor: theme.mode === 'dark' ? 'rgba(148,163,184,0.2)' : '#E2E8F0',
          color: theme.textColor,
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
            Live Dashboard Preview
          </span>
          <span
            className="text-[11px] font-medium px-2 py-0.5 rounded-md text-white"
            style={{ backgroundColor: theme.accentColor }}
          >
            Accent
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div
            className="rounded-lg p-3 border"
            style={{
              backgroundColor: theme.cardColor,
              borderColor: theme.mode === 'dark' ? 'rgba(148,163,184,0.16)' : '#E2E8F0',
            }}
          >
            <div className="text-[10px] opacity-65">Total Sales</div>
            <div className="font-mono text-sm font-bold mt-1">$142.8K</div>
            <div className="text-[10px] font-medium mt-0.5" style={{ color: theme.highlightColor }}>
              +12.4% trend
            </div>
          </div>
          <div
            className="col-span-2 rounded-lg p-3 border flex items-end gap-1.5"
            style={{
              backgroundColor: theme.cardColor,
              borderColor: theme.mode === 'dark' ? 'rgba(148,163,184,0.16)' : '#E2E8F0',
            }}
          >
            {[42, 68, 55, 88, 62, 78].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-sm transition-colors"
                style={{
                  height: `${h * 0.48}px`,
                  backgroundColor: theme.chartColors[i % theme.chartColors.length],
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Dashboard Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-700">Dashboard Canvas Mode</span>
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-xs">
          <button
            type="button"
            onClick={() => handleMode('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer ${
              theme.mode === 'light'
                ? 'bg-white text-slate-900 font-medium shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => handleMode('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer ${
              theme.mode === 'dark'
                ? 'bg-white text-slate-900 font-medium shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </div>

      {/* 20 Named Palettes across 5 Families */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            20 Curated Colour Palettes
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(['All', ...PALETTE_FAMILIES] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setActiveFamily(fam)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  activeFamily === fam
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {fam}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
          {visiblePalettes.map((p) => {
            const active = theme.paletteId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onChange(buildDashboardThemeFromPreset(p.id, theme.mode, theme.showFindingsPanel))
                }
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {p.label}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {p.colors.map((hex) => (
                    <span
                      key={hex}
                      className="flex-1 h-3 rounded-sm"
                      style={{ backgroundColor: hex }}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <div className="mt-1 text-[10px] text-slate-400">{p.family}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Colour Overrides */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <span className="text-xs font-semibold text-slate-700 block">
          Custom Colour Adjustments
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(
            [
              { key: 'accentColor', label: 'Accent' },
              { key: 'highlightColor', label: 'Highlight' },
              { key: 'backgroundColor', label: 'Background' },
              { key: 'cardColor', label: 'Card' },
              { key: 'textColor', label: 'Text' },
            ] as const
          ).map((field) => (
            <label
              key={field.key}
              className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-white cursor-pointer"
            >
              <input
                type="color"
                value={theme[field.key]}
                onChange={(e) => onChange({ ...theme, [field.key]: e.target.value })}
                className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-700">{field.label}</div>
                <div className="text-[10px] font-mono text-slate-400 uppercase truncate">
                  {theme[field.key]}
                </div>
              </div>
            </label>
          ))}
        </div>

        <div className="pt-2">
          <div className="text-[11px] font-medium text-slate-500 mb-2">Chart Series Colours</div>
          <div className="flex flex-wrap items-center gap-2">
            {theme.chartColors.map((hex, idx) => (
              <label
                key={idx}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-white cursor-pointer"
              >
                <input
                  type="color"
                  value={hex}
                  onChange={(e) => handleChartColorChange(idx, e.target.value)}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {compactHeader && (
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_DASHBOARD_THEME)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          {onSaveAsDefault && (
            <button
              type="button"
              onClick={() => onSaveAsDefault(theme)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save as default
            </button>
          )}
        </div>
      )}
    </div>
  );
}
