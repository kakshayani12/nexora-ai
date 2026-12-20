import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Globe2,
  Lightbulb,
  MessageSquareText,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { DashboardThemePanel } from '../components/DashboardThemePanel';
import { NexoraTooltip } from '../components/NexoraTooltip';
import { BoxPlotVisual, CustomChartRenderer, HeatmapVisual } from '../components/RichChartCard';
import type {
  ChartVisualType,
  ColumnSemanticType,
  CustomChartConfig,
  DashboardThemeConfig,
  DataRow,
  DatasetDomain,
  DatasetProfile,
  RawDataset,
  RichChartType,
} from '../types/nexora';
import {
  avgColumn,
  buildHistogram,
  buildScatterData,
  buildTimeSeries,
  filterRows,
  formatMetricValue,
  generatePrioritisedInsights,
  groupByCategory,
  profileDataset,
  sumColumn,
  type DashboardFilterState,
} from '../utils/nexoraEngine';
import { exportDashboardToExcel, exportRowsToCsv, printDashboardPdf } from '../utils/exportUtils';
import { DEFAULT_DASHBOARD_THEME } from '../utils/themes';

interface NexoraDashboardViewProps {
  dataset: RawDataset;
  dashboardTitle: string;
  cleaningApplied: string[];
  dashboardTheme: DashboardThemeConfig | null;
  defaultDashboardTheme: DashboardThemeConfig;
  customCharts: CustomChartConfig[];
  density: 'comfortable' | 'compact';
  onUpdateTheme: (next: DashboardThemeConfig) => Promise<void>;
  onSaveDefaultTheme: (next: DashboardThemeConfig) => Promise<void>;
  onUpdateCustomCharts: (charts: CustomChartConfig[]) => Promise<void>;
  onBackToList: () => void;
  onAskNexora: (datasetId: string) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const DOMAIN_TITLES: Record<DatasetDomain, string> = {
  Sales: 'Sales Analytics Dashboard',
  Marketing: 'Marketing Performance Dashboard',
  Customer: 'Customer Analytics Dashboard',
  Inventory: 'Inventory & Stock Dashboard',
  Finance: 'Financial Performance Dashboard',
  General: 'Adaptive Business Dashboard',
};

interface ComputedKpi {
  id: string;
  label: string;
  value: string;
  sublabel: string;
}

function buildDomainKpis(rows: DataRow[], profile: DatasetProfile): ComputedKpi[] {
  const kpis: ComputedKpi[] = [];
  const typeOf = (col: string | null): ColumnSemanticType =>
    profile.columns.find((c) => c.name === col)?.type ?? 'number';

  const primary = profile.primaryMetricColumn;
  const cost = profile.costOrExpenseColumn;
  const profit = profile.profitOrMarginColumn;
  const qty = profile.quantityColumn;

  const findCol = (re: RegExp) =>
    profile.numericColumns.find((c) => re.test(c.toLowerCase())) ?? null;

  if (profile.domain === 'Marketing') {
    const spendCol = findCol(/spend|cost/);
    const convCol = findCol(/conversion|lead|sql/);
    const revCol = findCol(/revenue|sales/);
    const clickCol = findCol(/click/);
    const impCol = findCol(/impression/);

    if (spendCol) {
      kpis.push({
        id: 'spend',
        label: `Total ${spendCol}`,
        value: formatMetricValue(sumColumn(rows, spendCol), 'currency'),
        sublabel: `${rows.length.toLocaleString()} records`,
      });
    }
    if (convCol) {
      const convTotal = sumColumn(rows, convCol);
      kpis.push({
        id: 'conv',
        label: `Total ${convCol}`,
        value: formatMetricValue(convTotal, 'number'),
        sublabel:
          spendCol && convTotal > 0
            ? `CPA ${formatMetricValue(sumColumn(rows, spendCol) / convTotal, 'currency')}`
            : 'Conversions',
      });
    }
    if (revCol) {
      const revTotal = sumColumn(rows, revCol);
      const spendTotal = spendCol ? sumColumn(rows, spendCol) : 0;
      kpis.push({
        id: 'rev',
        label: `Total ${revCol}`,
        value: formatMetricValue(revTotal, 'currency'),
        sublabel: spendTotal > 0 ? `ROAS ${(revTotal / spendTotal).toFixed(2)}x` : 'Attributed',
      });
    }
    if (clickCol && impCol) {
      const clicks = sumColumn(rows, clickCol);
      const imps = sumColumn(rows, impCol);
      kpis.push({
        id: 'ctr',
        label: 'Blended CTR',
        value: `${imps > 0 ? ((clicks / imps) * 100).toFixed(2) : '0.00'}%`,
        sublabel: `${formatMetricValue(clicks, 'number')} clicks`,
      });
    }
  } else if (profile.domain === 'Inventory') {
    const stockCol = findCol(/on_hand|stock|qty|quantity/);
    const reorderCol = findCol(/reorder/);
    const valCol = findCol(/stock_value|value|total/);

    kpis.push({
      id: 'skus',
      label: 'Tracked Items',
      value: rows.length.toLocaleString(),
      sublabel: 'Active rows',
    });
    if (valCol) {
      kpis.push({
        id: 'val',
        label: `Total ${valCol}`,
        value: formatMetricValue(sumColumn(rows, valCol), 'currency'),
        sublabel: 'On-hand valuation',
      });
    }
    if (stockCol) {
      kpis.push({
        id: 'units',
        label: `Total ${stockCol}`,
        value: formatMetricValue(sumColumn(rows, stockCol), 'number'),
        sublabel: `Avg ${formatMetricValue(avgColumn(rows, stockCol), 'number')} / item`,
      });
    }
    if (stockCol && reorderCol) {
      const lowCount = rows.filter((r) => {
        const s = r[stockCol];
        const rp = r[reorderCol];
        return typeof s === 'number' && typeof rp === 'number' && s <= rp;
      }).length;
      kpis.push({
        id: 'low',
        label: 'Below Reorder Point',
        value: lowCount.toLocaleString(),
        sublabel: 'Items needing restock',
      });
    }
  } else {
    if (primary) {
      kpis.push({
        id: 'primary',
        label: `Total ${primary}`,
        value: formatMetricValue(sumColumn(rows, primary), typeOf(primary)),
        sublabel: `Avg ${formatMetricValue(avgColumn(rows, primary), typeOf(primary))} / row`,
      });
    }
    if (profit && profit !== primary) {
      const profSum = sumColumn(rows, profit);
      const revSum = primary ? sumColumn(rows, primary) : 0;
      kpis.push({
        id: 'profit',
        label: `Total ${profit}`,
        value: formatMetricValue(profSum, typeOf(profit)),
        sublabel:
          revSum > 0 && typeOf(primary) === 'currency'
            ? `Margin ${((profSum / revSum) * 100).toFixed(1)}%`
            : 'Total recorded',
      });
    }
    if (cost && cost !== primary && cost !== profit) {
      kpis.push({
        id: 'cost',
        label: `Total ${cost}`,
        value: formatMetricValue(sumColumn(rows, cost), typeOf(cost)),
        sublabel: `Avg ${formatMetricValue(avgColumn(rows, cost), typeOf(cost))}`,
      });
    }
    if (qty && qty !== primary && qty !== cost && qty !== profit) {
      kpis.push({
        id: 'qty',
        label: `Total ${qty}`,
        value: formatMetricValue(sumColumn(rows, qty), 'number'),
        sublabel: `${rows.length.toLocaleString()} records`,
      });
    }
  }

  const used = new Set(kpis.map((k) => k.label.toLowerCase()));
  for (const col of profile.numericColumns) {
    if (kpis.length >= 4) break;
    if (used.has(`total ${col.toLowerCase()}`)) continue;
    const t = typeOf(col);
    const val = t === 'percentage' ? avgColumn(rows, col) : sumColumn(rows, col);
    kpis.push({
      id: `col-${col}`,
      label: t === 'percentage' ? `Avg ${col}` : `Total ${col}`,
      value: formatMetricValue(val, t),
      sublabel:
        t === 'percentage'
          ? 'Mean across rows'
          : `Avg ${formatMetricValue(avgColumn(rows, col), t)}`,
    });
    used.add(`total ${col.toLowerCase()}`);
  }

  if (kpis.length < 4) {
    kpis.push({
      id: 'records',
      label: 'Filtered Records',
      value: rows.length.toLocaleString(),
      sublabel: `of ${profile.rowCount.toLocaleString()} total rows`,
    });
  }

  return kpis.slice(0, 4);
}

export function NexoraDashboardView({
  dataset,
  dashboardTitle,
  cleaningApplied,
  dashboardTheme,
  defaultDashboardTheme,
  customCharts,
  density,
  onUpdateTheme,
  onSaveDefaultTheme,
  onUpdateCustomCharts,
  onBackToList,
  onAskNexora,
  onToast,
}: NexoraDashboardViewProps) {
  const profile = useMemo(() => profileDataset(dataset), [dataset]);
  const [localTheme, setLocalTheme] = useState<DashboardThemeConfig>(
    dashboardTheme ?? defaultDashboardTheme ?? DEFAULT_DASHBOARD_THEME,
  );
  const [themeOpen, setThemeOpen] = useState(false);
  const [addChartOpen, setAddChartOpen] = useState(false);

  // Add Chart modal state
  const [newTitle, setNewTitle] = useState('');
  const [newChartType, setNewChartType] = useState<RichChartType>('bar');
  const [newXCol, setNewXCol] = useState(
    profile.categoryColumns[0] ?? profile.dateColumns[0] ?? dataset.columns[0] ?? '',
  );
  const [newYCol, setNewYCol] = useState(
    profile.numericColumns[0] ?? dataset.columns[0] ?? '',
  );
  const [newAgg, setNewAgg] = useState<'sum' | 'avg' | 'count'>('sum');

  const palette = localTheme.chartColors;
  const isDark = localTheme.mode === 'dark';
  const borderCol = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const gridStroke = isDark ? 'rgba(148,163,184,0.12)' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const subtleBg = isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC';

  const cardStyle = {
    backgroundColor: localTheme.cardColor,
    borderColor: borderCol,
    color: localTheme.textColor,
  };

  const slicerColumns = profile.categoryColumns.slice(0, 3);
  const dateColumn = profile.primaryDateColumn;
  const dateMeta = profile.columns.find((c) => c.name === dateColumn);

  const [filters, setFilters] = useState<DashboardFilterState>({
    dateFrom: '',
    dateTo: '',
    categoryFilters: {},
    crossFilter: null,
  });

  const [trendChartType, setTrendChartType] = useState<ChartVisualType>('area');
  const [catChartType, setCatChartType] = useState<ChartVisualType>('bar');
  const [secondaryViewMode, setSecondaryViewMode] = useState<'bar' | 'treemap'>('bar');
  const [selectedMetric, setSelectedMetric] = useState<string>(
    profile.primaryMetricColumn ?? profile.numericColumns[0] ?? '',
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    profile.primaryCategoryColumn ?? profile.categoryColumns[0] ?? '',
  );

  // Table state
  const [tableSearch, setTableSearch] = useState('');
  const [sortCol, setSortCol] = useState<string>(dataset.columns[0] ?? '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const pageSize = density === 'compact' ? 15 : 10;

  const filteredRows = useMemo(
    () => filterRows(dataset.rows, dateColumn, filters),
    [dataset.rows, dateColumn, filters],
  );

  const kpis = useMemo(() => buildDomainKpis(filteredRows, profile), [filteredRows, profile]);

  const activeMetricCol = selectedMetric || profile.primaryMetricColumn;
  const activeMetricType: ColumnSemanticType =
    profile.columns.find((c) => c.name === activeMetricCol)?.type ?? 'number';

  const timeSeries = useMemo(
    () =>
      dateColumn
        ? buildTimeSeries(
            filteredRows,
            dateColumn,
            activeMetricCol,
            profile.secondaryMetricColumn !== activeMetricCol ? profile.secondaryMetricColumn : null,
          )
        : [],
    [filteredRows, dateColumn, activeMetricCol, profile.secondaryMetricColumn],
  );

  const primaryCategoryData = useMemo(
    () =>
      selectedCategory
        ? groupByCategory(
            filteredRows,
            selectedCategory,
            activeMetricCol,
            activeMetricCol ? 'sum' : 'count',
            10,
          )
        : [],
    [filteredRows, selectedCategory, activeMetricCol],
  );

  const secondaryCategoryCol =
    profile.categoryColumns.find((c) => c !== selectedCategory) ?? null;

  const secondaryCategoryData = useMemo(
    () =>
      secondaryCategoryCol
        ? groupByCategory(
            filteredRows,
            secondaryCategoryCol,
            activeMetricCol,
            activeMetricCol ? 'sum' : 'count',
            8,
          )
        : [],
    [filteredRows, secondaryCategoryCol, activeMetricCol],
  );

  const histogramData = useMemo(
    () => (activeMetricCol ? buildHistogram(filteredRows, activeMetricCol, 8) : []),
    [filteredRows, activeMetricCol],
  );

  const scatterPair = useMemo(() => {
    if (profile.numericColumns.length < 2) return null;
    const xCol = profile.numericColumns.find((c) => c !== activeMetricCol) ?? profile.numericColumns[1];
    const yCol = activeMetricCol ?? profile.numericColumns[0];
    return {
      xCol,
      yCol,
      points: buildScatterData(filteredRows, xCol, yCol, selectedCategory || null, 140),
    };
  }, [filteredRows, profile.numericColumns, activeMetricCol, selectedCategory]);

  const geoData = useMemo(() => {
    const geoCol = profile.geoColumns[0];
    if (!geoCol) return null;
    const rows = groupByCategory(
      filteredRows,
      geoCol,
      activeMetricCol,
      activeMetricCol ? 'sum' : 'count',
      8,
    );
    const total = rows.reduce((s, r) => s + r.value, 0);
    return { geoCol, rows, total };
  }, [filteredRows, profile.geoColumns, activeMetricCol]);

  const insights = useMemo(
    () => generatePrioritisedInsights(filteredRows, profile),
    [filteredRows, profile],
  );

  const tableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const matched = q
      ? filteredRows.filter((row) =>
          dataset.columns.some((c) => String(row[c] ?? '').toLowerCase().includes(q)),
        )
      : filteredRows;

    return [...matched].sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      const dir = sortDir === 'asc' ? 1 : -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
    });
  }, [filteredRows, tableSearch, dataset.columns, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = tableRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const hasActiveFilters =
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    Boolean(filters.crossFilter) ||
    Object.values(filters.categoryFilters).some((v) => v && v !== '__ALL__');

  const toggleCrossFilter = (column: string, value: string) => {
    setPage(0);
    setFilters((prev) => ({
      ...prev,
      crossFilter:
        prev.crossFilter?.column === column && prev.crossFilter.value === value
          ? null
          : { column, value },
    }));
  };

  const resetAllFilters = () => {
    setPage(0);
    setFilters({ dateFrom: '', dateTo: '', categoryFilters: {}, crossFilter: null });
    setTableSearch('');
  };

  const handleThemeChange = (next: DashboardThemeConfig) => {
    setLocalTheme(next);
    void onUpdateTheme(next);
  };

  const handleAddCustomChart = async () => {
    if (!newXCol || !newYCol) return;
    const chart: CustomChartConfig = {
      id: `cc-${Date.now()}`,
      title: newTitle.trim() || `${newYCol} by ${newXCol}`,
      chartType: newChartType,
      xColumn: newXCol,
      yColumn: newYCol,
      agg: newAgg,
    };
    await onUpdateCustomCharts([...customCharts, chart]);
    setNewTitle('');
    setAddChartOpen(false);
    onToast('Added custom chart to dashboard.', 'success');
  };

  const handleRemoveCustomChart = async (id: string) => {
    await onUpdateCustomCharts(customCharts.filter((c) => c.id !== id));
    onToast('Removed custom chart.', 'info');
  };

  return (
    <div
      data-dashboard-scoped="true"
      className="rounded-2xl p-4 sm:p-6 transition-colors duration-200 border"
      style={{
        backgroundColor: localTheme.backgroundColor,
        borderColor: borderCol,
        color: localTheme.textColor,
      }}
    >
      <div className="space-y-6">
        {/* Header & Actions */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToList}
              className="no-print text-xs font-medium opacity-70 hover:opacity-100 cursor-pointer mb-1.5 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              My Dashboards
            </button>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              {dashboardTitle}
            </h2>
            <p className="mt-1 text-xs opacity-70">
              {DOMAIN_TITLES[profile.domain]} · {filteredRows.length.toLocaleString()} of {dataset.rowCount.toLocaleString()} rows
              {cleaningApplied.length > 0 ? ` · Cleaned copy (${cleaningApplied.length} fixes)` : ' · Original data'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setThemeOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={cardStyle}
            >
              <Palette className="w-3.5 h-3.5" style={{ color: localTheme.accentColor }} />
              Theme
            </button>
            <button
              type="button"
              onClick={() => setAddChartOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={cardStyle}
            >
              <Plus className="w-3.5 h-3.5" style={{ color: localTheme.accentColor }} />
              Add Chart
            </button>
            <button
              type="button"
              onClick={() => {
                exportRowsToCsv(dataset.name, dataset.columns, filteredRows);
                onToast('Filtered data exported to CSV.', 'success');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={cardStyle}
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                exportDashboardToExcel(dataset, profile, filteredRows);
                onToast('Exported dashboard summary and data to Excel.', 'success');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={cardStyle}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => printDashboardPdf()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={cardStyle}
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => onAskNexora(dataset.id)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium text-white cursor-pointer"
              style={{ backgroundColor: localTheme.accentColor }}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Ask AI Analyst
            </button>
          </div>
        </div>

        {/* Dedicated Theme Customizer Panel (Light App Surface so controls are always legible) */}
        {themeOpen && (
          <div className="no-print bg-white text-slate-900 border border-slate-200 rounded-xl p-5 shadow-sm">
            <DashboardThemePanel
              theme={localTheme}
              onChange={handleThemeChange}
              onSaveAsDefault={onSaveDefaultTheme}
            />
          </div>
        )}

        {/* Add Custom Chart Builder */}
        {addChartOpen && (
          <div className="no-print bg-white text-slate-900 border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Add Visualisation</h3>
              <button
                type="button"
                onClick={() => setAddChartOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Chart title"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              />
              <select
                value={newChartType}
                onChange={(e) => setNewChartType(e.target.value as RichChartType)}
                className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                <option value="bar">Bar Chart</option>
                <option value="horizontal-bar">Horizontal Bar</option>
                <option value="line">Line Chart</option>
                <option value="area">Area Chart</option>
                <option value="pie">Pie Chart</option>
                <option value="donut">Donut Chart</option>
                <option value="scatter">Scatter Plot</option>
                <option value="treemap">Treemap</option>
                <option value="waterfall">Waterfall</option>
                <option value="funnel">Funnel</option>
              </select>
              <select
                value={newXCol}
                onChange={(e) => setNewXCol(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                {dataset.columns.map((c) => (
                  <option key={c} value={c}>X / Group: {c}</option>
                ))}
              </select>
              <select
                value={newYCol}
                onChange={(e) => setNewYCol(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                {dataset.columns.map((c) => (
                  <option key={c} value={c}>Y / Metric: {c}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={newAgg}
                  onChange={(e) => setNewAgg(e.target.value as 'sum' | 'avg' | 'count')}
                  className="flex-1 h-9 px-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <option value="sum">Sum</option>
                  <option value="avg">Average</option>
                  <option value="count">Count</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleAddCustomChart()}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Slicers */}
        <div className="no-print rounded-xl border p-4 flex flex-wrap items-end gap-3" style={cardStyle}>
          {dateColumn && (
            <>
              <div>
                <label className="block text-[11px] opacity-65 mb-1">From ({dateColumn})</label>
                <input
                  type="date"
                  min={dateMeta?.minDate}
                  max={dateMeta?.maxDate}
                  value={filters.dateFrom}
                  onChange={(e) => {
                    setPage(0);
                    setFilters((f) => ({ ...f, dateFrom: e.target.value }));
                  }}
                  className="h-8 px-2.5 rounded-md border text-xs"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol, color: localTheme.textColor }}
                />
              </div>
              <div>
                <label className="block text-[11px] opacity-65 mb-1">To ({dateColumn})</label>
                <input
                  type="date"
                  min={dateMeta?.minDate}
                  max={dateMeta?.maxDate}
                  value={filters.dateTo}
                  onChange={(e) => {
                    setPage(0);
                    setFilters((f) => ({ ...f, dateTo: e.target.value }));
                  }}
                  className="h-8 px-2.5 rounded-md border text-xs"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol, color: localTheme.textColor }}
                />
              </div>
            </>
          )}

          {slicerColumns.map((col) => {
            const uniqueVals = Array.from(
              new Set(
                dataset.rows.map((r) => String(r[col] ?? '').trim()).filter((v) => v !== ''),
              ),
            ).sort();
            return (
              <div key={col}>
                <label className="block text-[11px] opacity-65 mb-1">{col}</label>
                <select
                  value={filters.categoryFilters[col] ?? '__ALL__'}
                  onChange={(e) => {
                    setPage(0);
                    setFilters((f) => ({
                      ...f,
                      categoryFilters: { ...f.categoryFilters, [col]: e.target.value },
                    }));
                  }}
                  className="h-8 px-2.5 rounded-md border text-xs max-w-[170px]"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol, color: localTheme.textColor }}
                >
                  <option value="__ALL__" className="text-slate-900">All {col}</option>
                  {uniqueVals.map((val) => (
                    <option key={val} value={val} className="text-slate-900">
                      {val}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}

          {profile.numericColumns.length > 1 && (
            <div>
              <label className="block text-[11px] opacity-65 mb-1">Active Metric</label>
              <select
                value={activeMetricCol ?? ''}
                onChange={(e) => setSelectedMetric(e.target.value)}
                className="h-8 px-2.5 rounded-md border text-xs font-semibold max-w-[170px]"
                style={{ backgroundColor: subtleBg, borderColor: borderCol, color: localTheme.accentColor }}
              >
                {profile.numericColumns.map((col) => (
                  <option key={col} value={col} className="text-slate-900">
                    {col}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filters.crossFilter && (
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, crossFilter: null }))}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium text-white cursor-pointer"
              style={{ backgroundColor: localTheme.accentColor }}
            >
              {filters.crossFilter.column}: {filters.crossFilter.value}
              <X className="w-3 h-3" />
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium opacity-75 hover:opacity-100 cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((kpi) => (
            <div key={kpi.id} className="print-card rounded-xl border p-5" style={cardStyle}>
              <div className="text-xs font-medium opacity-65 truncate">{kpi.label}</div>
              <div className="mt-2 font-mono tabular-nums text-2xl sm:text-[28px] font-bold tracking-tight">
                {kpi.value}
              </div>
              <div className="mt-1.5 text-xs font-medium" style={{ color: localTheme.highlightColor }}>
                {kpi.sublabel}
              </div>
            </div>
          ))}
        </div>

        {/* Primary Charts Row */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {timeSeries.length > 0 && (
            <div className="print-card xl:col-span-7 rounded-xl border p-5 flex flex-col" style={cardStyle}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-sm font-semibold">{activeMetricCol} Over Time</h3>
                  <p className="text-xs opacity-60">Grouped by {dateColumn}</p>
                </div>
                <div className="no-print flex items-center gap-1 p-0.5 rounded-md text-xs" style={{ backgroundColor: subtleBg }}>
                  {(['area', 'line', 'bar'] as ChartVisualType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTrendChartType(t)}
                      className="px-2 py-1 rounded capitalize cursor-pointer font-medium"
                      style={
                        trendChartType === t
                          ? { backgroundColor: localTheme.accentColor, color: '#FFFFFF' }
                          : { opacity: 0.7 }
                      }
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[260px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  {trendChartType === 'line' ? (
                    <LineChart data={timeSeries} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Line type="monotone" dataKey="primary" name={activeMetricCol ?? 'Value'} stroke={palette[0]} strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  ) : trendChartType === 'bar' ? (
                    <BarChart data={timeSeries} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Bar dataKey="primary" name={activeMetricCol ?? 'Value'} fill={palette[0]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <AreaChart data={timeSeries} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="nxDashTrendFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={palette[0]} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={palette[0]} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Area type="monotone" dataKey="primary" name={activeMetricCol ?? 'Value'} stroke={palette[0]} strokeWidth={2.2} fill="url(#nxDashTrendFill)" />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {primaryCategoryData.length > 0 && (
            <div
              className={`print-card ${
                timeSeries.length > 0 ? 'xl:col-span-5' : 'xl:col-span-12'
              } rounded-xl border p-5 flex flex-col`}
              style={cardStyle}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <select
                    value={selectedCategory}
                    onChange={(e) => {
                      setSelectedCategory(e.target.value);
                      setFilters((f) => ({ ...f, crossFilter: null }));
                    }}
                    className="font-display text-sm font-semibold bg-transparent cursor-pointer focus:outline-none"
                  >
                    {profile.categoryColumns.map((col) => (
                      <option key={col} value={col} className="text-slate-900">
                        By {col}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] opacity-50 no-print">(click to filter)</span>
                </div>
                <div className="no-print flex items-center gap-1 p-0.5 rounded-md text-xs" style={{ backgroundColor: subtleBg }}>
                  {(['bar', 'horizontal-bar', 'pie', 'donut'] as ChartVisualType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCatChartType(t)}
                      className="px-2 py-1 rounded cursor-pointer font-medium"
                      style={
                        catChartType === t
                          ? { backgroundColor: localTheme.accentColor, color: '#FFFFFF' }
                          : { opacity: 0.7 }
                      }
                    >
                      {t === 'horizontal-bar' ? 'H-Bar' : t === 'pie' ? 'Pie' : t === 'donut' ? 'Donut' : 'Bar'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[260px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  {catChartType === 'pie' || catChartType === 'donut' ? (
                    <PieChart>
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Pie
                        data={primaryCategoryData.slice(0, 6)}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={catChartType === 'donut' ? 54 : 0}
                        outerRadius={92}
                        onClick={(entry) => {
                          if (entry?.name) toggleCrossFilter(selectedCategory, String(entry.name));
                        }}
                        className="cursor-pointer"
                      >
                        {primaryCategoryData.slice(0, 6).map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={palette[idx % palette.length]}
                            opacity={
                              !filters.crossFilter ||
                              filters.crossFilter.column !== selectedCategory ||
                              filters.crossFilter.value === entry.name
                                ? 1
                                : 0.35
                            }
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  ) : catChartType === 'horizontal-bar' ? (
                    <BarChart data={primaryCategoryData} layout="vertical" margin={{ top: 4, right: 16, left: 20, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <YAxis type="category" dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} width={88} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Bar
                        dataKey="value"
                        name={activeMetricCol ?? 'Count'}
                        radius={[0, 4, 4, 0]}
                        className="cursor-pointer"
                        onClick={(data) => {
                          if (data?.name) toggleCrossFilter(selectedCategory, String(data.name));
                        }}
                      >
                        {primaryCategoryData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={palette[idx % palette.length]}
                            opacity={
                              !filters.crossFilter ||
                              filters.crossFilter.column !== selectedCategory ||
                              filters.crossFilter.value === entry.name
                                ? 1
                                : 0.35
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : (
                    <BarChart data={primaryCategoryData} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Bar
                        dataKey="value"
                        name={activeMetricCol ?? 'Count'}
                        radius={[4, 4, 0, 0]}
                        className="cursor-pointer"
                        onClick={(data) => {
                          if (data?.name) toggleCrossFilter(selectedCategory, String(data.name));
                        }}
                      >
                        {primaryCategoryData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={palette[idx % palette.length]}
                            opacity={
                              !filters.crossFilter ||
                              filters.crossFilter.column !== selectedCategory ||
                              filters.crossFilter.value === entry.name
                                ? 1
                                : 0.35
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Adaptive Rich Analytical Charts Row */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {secondaryCategoryData.length > 0 && secondaryCategoryCol && (
            <div className="print-card xl:col-span-6 rounded-xl border p-5" style={cardStyle}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="font-display text-sm font-semibold">
                  {activeMetricCol ?? 'Records'} by {secondaryCategoryCol}
                </h3>
                <div className="no-print flex items-center gap-1 p-0.5 rounded-md text-xs" style={{ backgroundColor: subtleBg }}>
                  {(['bar', 'treemap'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSecondaryViewMode(m)}
                      className="px-2 py-1 rounded capitalize cursor-pointer font-medium"
                      style={
                        secondaryViewMode === m
                          ? { backgroundColor: localTheme.accentColor, color: '#FFFFFF' }
                          : { opacity: 0.7 }
                      }
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {secondaryViewMode === 'treemap' ? (
                    <Treemap
                      data={secondaryCategoryData.map((g, i) => ({
                        name: g.name,
                        size: Math.max(g.value, 0.01),
                        fill: palette[i % palette.length],
                      }))}
                      dataKey="size"
                      aspectRatio={4 / 3}
                      stroke={localTheme.cardColor}
                    >
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                    </Treemap>
                  ) : (
                    <BarChart data={secondaryCategoryData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <Tooltip content={<NexoraTooltip valueFormatter={(v) => formatMetricValue(v, activeMetricType)} />} />
                      <Bar
                        dataKey="value"
                        name={activeMetricCol ?? 'Count'}
                        fill={palette[1 % palette.length]}
                        radius={[4, 4, 0, 0]}
                        className="cursor-pointer"
                        onClick={(data) => {
                          if (data?.name) toggleCrossFilter(secondaryCategoryCol, String(data.name));
                        }}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {histogramData.length > 0 && activeMetricCol && (
            <div
              className={`print-card ${
                secondaryCategoryData.length > 0 ? 'xl:col-span-6' : 'xl:col-span-12'
              } rounded-xl border p-5`}
              style={cardStyle}
            >
              <h3 className="font-display text-sm font-semibold mb-4">
                Distribution of {activeMetricCol}
              </h3>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={histogramData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="range" stroke={tickColor} fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke={tickColor} fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip content={<NexoraTooltip />} />
                    <Bar dataKey="count" name="Rows" fill={palette[2 % palette.length]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Advanced Visuals: Scatter, Box Plot, Heatmap & Geographic Breakdown (only shown when data fits!) */}
        {(scatterPair || (selectedCategory && activeMetricCol) || (secondaryCategoryCol && selectedCategory) || geoData) && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {scatterPair && scatterPair.points.length >= 4 && (
              <div className="print-card xl:col-span-6 rounded-xl border p-5" style={cardStyle}>
                <h3 className="font-display text-sm font-semibold mb-1">
                  Relationship: {scatterPair.xCol} vs {scatterPair.yCol}
                </h3>
                <p className="text-[11px] opacity-60 mb-3">Scatter plot of numeric observations</p>
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 6, right: 12, left: -6, bottom: 4 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
                      <XAxis type="number" dataKey="x" name={scatterPair.xCol} stroke={tickColor} fontSize={11} />
                      <YAxis type="number" dataKey="y" name={scatterPair.yCol} stroke={tickColor} fontSize={11} tickFormatter={(v: number) => formatMetricValue(v, activeMetricType)} />
                      <ZAxis range={[42, 42]} />
                      <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<NexoraTooltip />} />
                      <Scatter name="Records" data={scatterPair.points} fill={palette[0]} fillOpacity={0.72} />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {selectedCategory && activeMetricCol && (
              <div className="print-card xl:col-span-6 rounded-xl border p-5" style={cardStyle}>
                <h3 className="font-display text-sm font-semibold mb-1">
                  Spread &amp; Range of {activeMetricCol} by {selectedCategory}
                </h3>
                <p className="text-[11px] opacity-60 mb-4">Box plot showing quartiles, median, and min/max</p>
                <BoxPlotVisual
                  rows={filteredRows}
                  categoryCol={selectedCategory}
                  metricCol={activeMetricCol}
                  metricType={activeMetricType}
                  theme={localTheme}
                />
              </div>
            )}

            {selectedCategory && secondaryCategoryCol && (
              <div className="print-card xl:col-span-6 rounded-xl border p-5" style={cardStyle}>
                <h3 className="font-display text-sm font-semibold mb-1">
                  Heatmap: {selectedCategory} × {secondaryCategoryCol}
                </h3>
                <p className="text-[11px] opacity-60 mb-3">Darker cells represent higher {activeMetricCol ?? 'counts'}</p>
                <HeatmapVisual
                  rows={filteredRows}
                  rowDim={selectedCategory}
                  colDim={secondaryCategoryCol}
                  metricCol={activeMetricCol}
                  metricType={activeMetricType}
                  theme={localTheme}
                />
              </div>
            )}

            {geoData && geoData.rows.length > 0 && (
              <div className="print-card xl:col-span-6 rounded-xl border p-5" style={cardStyle}>
                <div className="flex items-center gap-2 mb-3">
                  <Globe2 className="w-4 h-4" style={{ color: localTheme.accentColor }} />
                  <h3 className="font-display text-sm font-semibold">
                    Regional Breakdown ({geoData.geoCol})
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {geoData.rows.map((item, idx) => {
                    const pct = geoData.total > 0 ? (item.value / geoData.total) * 100 : 0;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => toggleCrossFilter(geoData.geoCol, item.name)}
                        className="w-full text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium group-hover:underline">{item.name}</span>
                          <span className="font-mono tabular-nums opacity-80">
                            {formatMetricValue(item.value, activeMetricType)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: subtleBg }}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(pct, 2)}%`,
                              backgroundColor: palette[idx % palette.length],
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* User / AI-Added Custom Charts */}
        {customCharts.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold opacity-80">
              Custom Visualisations ({customCharts.length})
            </h3>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {customCharts.map((cc) => {
                const yType =
                  profile.columns.find((c) => c.name === cc.yColumn)?.type ?? 'number';
                return (
                  <CustomChartRenderer
                    key={cc.id}
                    config={cc}
                    rows={filteredRows}
                    yType={yType}
                    theme={localTheme}
                    onRemove={handleRemoveCustomChart}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Prioritised Intelligent Business Insights */}
        {localTheme.showFindingsPanel && insights.length > 0 && (
          <div className="print-card rounded-xl border p-5 space-y-4" style={cardStyle}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold">
                Intelligent Business Insights
              </h3>
              <span className="text-[11px] opacity-60">
                Prioritised · Separates observed facts from recommended checks
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {insights.map((ins) => {
                const Icon =
                  ins.kind === 'positive'
                    ? TrendingUp
                    : ins.kind === 'negative'
                      ? TrendingDown
                      : ins.kind === 'unusual'
                        ? AlertTriangle
                        : Lightbulb;
                const toneColor =
                  ins.kind === 'positive'
                    ? '#059669'
                    : ins.kind === 'negative'
                      ? '#DC2626'
                      : ins.kind === 'unusual'
                        ? '#D97706'
                        : localTheme.accentColor;

                return (
                  <div
                    key={ins.id}
                    className="rounded-lg border p-3.5 space-y-1.5"
                    style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: toneColor }}>
                        <Icon className="w-3.5 h-3.5" />
                        {ins.category}
                      </span>
                      <span className="opacity-60 font-medium uppercase tracking-wide text-[10px]">
                        {ins.priority}
                      </span>
                    </div>
                    <div className="text-xs font-semibold leading-snug">{ins.title}</div>
                    <p className="text-[11px] opacity-75 leading-relaxed">{ins.detail}</p>
                    <div className="text-[10px] opacity-55 pt-0.5">
                      Linked metric: {ins.linkedMetric}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Drill-Down Records Table */}
        <div className="print-card rounded-xl border overflow-hidden" style={cardStyle}>
          <div className="px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: borderCol }}>
            <h3 className="font-display text-sm font-semibold">
              Detailed Records ({tableRows.length.toLocaleString()})
            </h3>
            <div className="no-print relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 opacity-50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search records…"
                className="w-full h-8 pl-8 pr-3 rounded-md border text-xs"
                style={{ backgroundColor: subtleBg, borderColor: borderCol, color: localTheme.textColor }}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr style={{ backgroundColor: subtleBg, borderBottom: `1px solid ${borderCol}` }}>
                  {dataset.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap opacity-80">
                      <button
                        type="button"
                        onClick={() => {
                          if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                          else {
                            setSortCol(col);
                            setSortDir('desc');
                          }
                        }}
                        className="inline-flex items-center gap-1 cursor-pointer"
                      >
                        {col}
                        {sortCol === col &&
                          (sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={dataset.columns.length} className="py-10 text-center opacity-60">
                      No records match your current search or filters.
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: `1px solid ${borderCol}` }}>
                      {dataset.columns.map((col) => {
                        const val = row[col];
                        return (
                          <td
                            key={col}
                            className={`py-2 px-3 whitespace-nowrap ${
                              typeof val === 'number' ? 'font-mono tabular-nums' : ''
                            }`}
                          >
                            {val === null || val === undefined ? '—' : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="no-print px-5 py-3 flex items-center justify-between text-xs opacity-75">
              <span>
                Page {safePage + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="p-1.5 rounded border disabled:opacity-40 cursor-pointer"
                  style={{ borderColor: borderCol }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="p-1.5 rounded border disabled:opacity-40 cursor-pointer"
                  style={{ borderColor: borderCol }}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
