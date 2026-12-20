import { Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { NexoraTooltip } from './NexoraTooltip';
import type {
  ColumnSemanticType,
  CustomChartConfig,
  DashboardThemeConfig,
  DataRow,
} from '../types/nexora';
import {
  buildBoxPlotData,
  buildHeatmapData,
  buildScatterData,
  buildWaterfallData,
  formatMetricValue,
  groupByCategory,
  type BoxPlotGroup,
  type HeatmapMatrix,
} from '../utils/nexoraEngine';

interface CustomChartRendererProps {
  config: CustomChartConfig;
  rows: DataRow[];
  yType: ColumnSemanticType;
  theme: DashboardThemeConfig;
  onRemove?: (id: string) => void;
}

export function CustomChartRenderer({
  config,
  rows,
  yType,
  theme,
  onRemove,
}: CustomChartRendererProps) {
  const palette = theme.chartColors;
  const gridStroke = theme.mode === 'dark' ? 'rgba(148,163,184,0.14)' : '#E2E8F0';
  const tickColor = theme.mode === 'dark' ? '#94A3B8' : '#64748B';
  const cardStyle = {
    backgroundColor: theme.cardColor,
    borderColor: theme.mode === 'dark' ? 'rgba(148,163,184,0.16)' : '#E2E8F0',
    color: theme.textColor,
  };

  const grouped = groupByCategory(rows, config.xColumn, config.yColumn, config.agg, 12);
  const scatterData =
    config.chartType === 'scatter'
      ? buildScatterData(rows, config.xColumn, config.yColumn, null, 150)
      : [];
  const waterfallData =
    config.chartType === 'waterfall' ? buildWaterfallData(grouped) : [];

  return (
    <div className="print-card rounded-xl border p-5 flex flex-col" style={cardStyle}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold truncate">{config.title}</h3>
          <p className="text-[11px] opacity-65 truncate">
            {config.chartType} · {config.yColumn} ({config.agg}) by {config.xColumn}
          </p>
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(config.id)}
            aria-label={`Remove ${config.title}`}
            className="no-print p-1 rounded opacity-50 hover:opacity-100 hover:text-rose-500 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="h-[250px] w-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          {config.chartType === 'line' ? (
            <LineChart data={grouped} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Line type="monotone" dataKey="value" name={config.yColumn} stroke={palette[0]} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          ) : config.chartType === 'area' ? (
            <AreaChart data={grouped} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Area type="monotone" dataKey="value" name={config.yColumn} stroke={palette[0]} fill={palette[0]} fillOpacity={0.18} strokeWidth={2.2} />
            </AreaChart>
          ) : config.chartType === 'pie' || config.chartType === 'donut' ? (
            <PieChart>
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Pie
                data={grouped.slice(0, 7)}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={config.chartType === 'donut' ? 54 : 0}
                outerRadius={90}
              >
                {grouped.slice(0, 7).map((item, idx) => (
                  <Cell key={item.name} fill={palette[idx % palette.length]} />
                ))}
              </Pie>
            </PieChart>
          ) : config.chartType === 'scatter' ? (
            <ScatterChart margin={{ top: 8, right: 14, left: -4, bottom: 4 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
              <XAxis type="number" dataKey="x" name={config.xColumn} stroke={tickColor} fontSize={11} />
              <YAxis type="number" dataKey="y" name={config.yColumn} stroke={tickColor} fontSize={11} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <ZAxis range={[45, 45]} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<NexoraTooltip />} />
              <Scatter name={config.title} data={scatterData} fill={palette[0]} fillOpacity={0.78} />
            </ScatterChart>
          ) : config.chartType === 'treemap' ? (
            <Treemap
              data={grouped.slice(0, 10).map((g, i) => ({
                name: g.name,
                size: Math.max(g.value, 0.01),
                fill: palette[i % palette.length],
              }))}
              dataKey="size"
              aspectRatio={4 / 3}
              stroke={theme.cardColor}
            >
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
            </Treemap>
          ) : config.chartType === 'waterfall' ? (
            <BarChart data={waterfallData} margin={{ top: 6, right: 10, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Bar dataKey="offset" stackId="wf" fill="transparent" />
              <Bar dataKey="value" stackId="wf" name={config.yColumn} radius={[4, 4, 0, 0]}>
                {waterfallData.map((entry, idx) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.isTotal
                        ? theme.accentColor
                        : entry.rawValue >= 0
                          ? palette[idx % palette.length]
                          : '#EF4444'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          ) : config.chartType === 'funnel' ? (
            <FunnelChart>
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Funnel dataKey="value" data={grouped.slice(0, 6)} isAnimationActive={false}>
                <LabelList position="right" fill={tickColor} stroke="none" dataKey="name" fontSize={11} />
                {grouped.slice(0, 6).map((item, idx) => (
                  <Cell key={item.name} fill={palette[idx % palette.length]} />
                ))}
              </Funnel>
            </FunnelChart>
          ) : config.chartType === 'horizontal-bar' ? (
            <BarChart data={grouped} layout="vertical" margin={{ top: 4, right: 16, left: 20, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <YAxis type="category" dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} width={88} />
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Bar dataKey="value" name={config.yColumn} radius={[0, 4, 4, 0]}>
                {grouped.map((item, idx) => (
                  <Cell key={item.name} fill={palette[idx % palette.length]} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <BarChart data={grouped} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, yType)} />
              <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, yType)} />} />
              <Bar dataKey="value" name={config.yColumn} radius={[4, 4, 0, 0]}>
                {grouped.map((item, idx) => (
                  <Cell key={item.name} fill={palette[idx % palette.length]} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function BoxPlotVisual({
  rows,
  categoryCol,
  metricCol,
  metricType,
  theme,
}: {
  rows: DataRow[];
  categoryCol: string;
  metricCol: string;
  metricType: ColumnSemanticType;
  theme: DashboardThemeConfig;
}) {
  const groups: BoxPlotGroup[] = buildBoxPlotData(rows, categoryCol, metricCol, 6);
  if (groups.length === 0) return null;
  const globalMin = Math.min(...groups.map((g) => g.min));
  const globalMax = Math.max(...groups.map((g) => g.max));
  const span = Math.max(globalMax - globalMin, 1);
  const toPct = (v: number) => ((v - globalMin) / span) * 100;

  return (
    <div className="space-y-3">
      {groups.map((g, i) => {
        const color = theme.chartColors[i % theme.chartColors.length];
        return (
          <div key={g.name} className="grid grid-cols-12 items-center gap-3 text-xs">
            <div className="col-span-3 truncate font-medium" title={g.name}>
              {g.name}
            </div>
            <div className="col-span-7 relative h-6 flex items-center">
              <div
                className="absolute h-0.5 opacity-55"
                style={{
                  left: `${toPct(g.min)}%`,
                  width: `${Math.max(toPct(g.max) - toPct(g.min), 0.8)}%`,
                  backgroundColor: color,
                }}
              />
              <div
                className="absolute h-3.5 rounded-sm border"
                style={{
                  left: `${toPct(g.q1)}%`,
                  width: `${Math.max(toPct(g.q3) - toPct(g.q1), 2)}%`,
                  backgroundColor: color,
                  opacity: 0.35,
                  borderColor: color,
                }}
              />
              <div
                className="absolute h-4 w-0.5 rounded"
                style={{ left: `${toPct(g.median)}%`, backgroundColor: color }}
              />
            </div>
            <div className="col-span-2 text-right font-mono text-[11px] opacity-75 tabular-nums">
              {formatMetricValue(g.median, metricType)}
            </div>
          </div>
        );
      })}
      <div className="flex justify-between text-[10px] font-mono opacity-55 pt-1 border-t border-slate-200/40">
        <span>Min {formatMetricValue(globalMin, metricType)}</span>
        <span>Median shown right · Whiskers = Min/Max</span>
        <span>Max {formatMetricValue(globalMax, metricType)}</span>
      </div>
    </div>
  );
}

export function HeatmapVisual({
  rows,
  rowDim,
  colDim,
  metricCol,
  metricType,
  theme,
}: {
  rows: DataRow[];
  rowDim: string;
  colDim: string;
  metricCol: string | null;
  metricType: ColumnSemanticType;
  theme: DashboardThemeConfig;
}) {
  const matrix: HeatmapMatrix = buildHeatmapData(rows, rowDim, colDim, metricCol);
  if (matrix.xLabels.length === 0 || matrix.yLabels.length === 0) return null;

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="text-left font-medium opacity-60 pr-2 pb-1">{rowDim} \ {colDim}</th>
            {matrix.xLabels.map((x) => (
              <th key={x} className="font-medium opacity-75 text-center px-1.5 pb-1 truncate max-w-[90px]">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.yLabels.map((y) => (
            <tr key={y}>
              <td className="font-medium pr-2 whitespace-nowrap truncate max-w-[110px]">{y}</td>
              {matrix.xLabels.map((x) => {
                const cell = matrix.cells.find((c) => c.x === x && c.y === y);
                const val = cell?.value ?? 0;
                const intensity = matrix.maxVal > 0 ? val / matrix.maxVal : 0;
                return (
                  <td
                    key={x}
                    title={`${y} · ${x}: ${formatMetricValue(val, metricType)}`}
                    className="rounded-md px-2 py-2 text-center font-mono tabular-nums"
                    style={{
                      backgroundColor: theme.accentColor,
                      opacity: Math.max(0.1, intensity * 0.92),
                      color: intensity > 0.45 ? '#FFFFFF' : theme.textColor,
                    }}
                  >
                    {val > 0 ? formatMetricValue(val, metricType) : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
