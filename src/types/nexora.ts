export type NexoraRoute =
  | 'overview'
  | 'projects'
  | 'datasets'
  | 'dashboards'
  | 'ask'
  | 'profile'
  | 'settings';

export type DatasetDomain =
  | 'Sales'
  | 'Marketing'
  | 'Customer'
  | 'Inventory'
  | 'Finance'
  | 'General';

export type ColumnSemanticType =
  | 'currency'
  | 'percentage'
  | 'number'
  | 'date'
  | 'category'
  | 'boolean'
  | 'id'
  | 'text';

export interface ColumnProfile {
  name: string;
  type: ColumnSemanticType;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  sum?: number;
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  q1?: number;
  q3?: number;
  outlierCount?: number;
  minDate?: string;
  maxDate?: string;
  inconsistentCaseGroups?: { normalized: string; variants: string[] }[];
  topValues?: { value: string; count: number; pct: number }[];
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  strength: 'strong positive' | 'moderate positive' | 'strong negative' | 'moderate negative';
}

export interface CleaningSuggestion {
  id: string;
  kind: 'trim_case' | 'remove_duplicates' | 'impute_median' | 'cap_outliers';
  column?: string;
  title: string;
  description: string;
  affectedCount: number;
}

export type DataRow = Record<string, string | number | boolean | null>;

export interface RawDataset {
  id: string;
  dbId?: number;
  projectId?: number | null;
  name: string;
  fileName: string;
  relativePath: string;
  fileType: 'csv' | 'xlsx' | 'xls' | 'merged';
  sheetName?: string;
  archiveName?: string;
  rowCount: number;
  columnCount: number;
  columns: string[];
  rows: DataRow[];
  uploadedAt: string;
  sizeBytes: number;
  isCleanedCopy?: boolean;
  parentDatasetKey?: string;
  sourceDatasets?: { id: string; name: string; joinKey: string }[];
}

export interface DatasetSummary {
  dbId: number;
  id: string;
  projectId: number | null;
  name: string;
  fileName: string;
  relativePath: string;
  fileType: 'csv' | 'xlsx' | 'xls' | 'merged';
  sheetName?: string;
  archiveName?: string;
  rowCount: number;
  columnCount: number;
  columns: string[];
  sizeBytes: number;
  isCleanedCopy?: boolean;
  parentDatasetKey?: string;
  sourceDatasets?: { id: string; name: string; joinKey: string }[];
  uploadedAt: string;
}

export interface DatasetProfile {
  domain: DatasetDomain;
  domainConfidence: 'high' | 'medium' | 'adaptive';
  domainReason: string;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  totalMissingCells: number;
  completenessPct: number;
  columns: ColumnProfile[];
  numericColumns: string[];
  currencyColumns: string[];
  percentageColumns: string[];
  dateColumns: string[];
  categoryColumns: string[];
  geoColumns: string[];
  primaryDateColumn: string | null;
  primaryMetricColumn: string | null;
  secondaryMetricColumn: string | null;
  costOrExpenseColumn: string | null;
  profitOrMarginColumn: string | null;
  quantityColumn: string | null;
  primaryCategoryColumn: string | null;
  correlations: CorrelationPair[];
  cleaningSuggestions: CleaningSuggestion[];
}

export interface RelationshipSuggestion {
  id: string;
  leftDatasetId: string;
  leftDatasetName: string;
  leftColumn: string;
  rightDatasetId: string;
  rightDatasetName: string;
  rightColumn: string;
  matchCount: number;
  overlapPct: number;
  cardinality: 'One-to-One' | 'Many-to-One' | 'One-to-Many' | 'Shared Dimension';
}

export interface UploadIssue {
  file: string;
  reason: string;
  severity: 'error' | 'warning';
}

export interface UploadResponse {
  datasets: RawDataset[];
  ignoredFiles: { file: string; reason: string }[];
  issues: UploadIssue[];
  relationships: RelationshipSuggestion[];
}

export interface ProjectRecord {
  id: number;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export type RichChartType =
  | 'bar'
  | 'horizontal-bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'treemap'
  | 'waterfall'
  | 'funnel';

export interface CustomChartConfig {
  id: string;
  title: string;
  chartType: RichChartType;
  xColumn: string;
  yColumn: string;
  agg: 'sum' | 'avg' | 'count';
  reason?: string;
}

export type PaletteFamily =
  | 'Professional'
  | 'Creative'
  | 'Nature'
  | 'Vibrant'
  | 'Minimal';

export type PaletteId =
  | 'corporate-blue'
  | 'ocean-blue'
  | 'navy-silver'
  | 'slate-teal'
  | 'lavender-dreams'
  | 'purple-haze'
  | 'pastel-bloom'
  | 'peach-coral'
  | 'sage-green'
  | 'forest-green'
  | 'emerald'
  | 'earth-tones'
  | 'sunset'
  | 'tropical'
  | 'electric-blue'
  | 'berry-fusion'
  | 'monochrome'
  | 'warm-neutral'
  | 'soft-grey'
  | 'beige-cream';

export interface DashboardPalettePreset {
  id: PaletteId;
  family: PaletteFamily;
  label: string;
  accent: string;
  highlight: string;
  colors: string[];
  lightBg: string;
  lightCard: string;
  lightText: string;
  darkBg: string;
  darkCard: string;
  darkText: string;
}

export interface DashboardThemeConfig {
  mode: 'light' | 'dark';
  paletteId: PaletteId;
  accentColor: string;
  chartColors: string[];
  backgroundColor: string;
  cardColor: string;
  textColor: string;
  highlightColor: string;
  showFindingsPanel: boolean;
}

export type AppThemeMode = 'light' | 'dark' | 'system';

export type DarkPaletteId =
  | 'midnight-purple'
  | 'deep-ocean'
  | 'dark-emerald'
  | 'charcoal-blue'
  | 'dark-rose'
  | 'graphite'
  | 'twilight';

export interface DarkPalettePreset {
  id: DarkPaletteId;
  label: string;
  background: string;
  sidebar: string;
  card: string;
  subtle: string;
  border: string;
  primaryAccent: string;
  secondaryAccent: string;
  text: string;
  textMuted: string;
}

export interface AppAppearanceConfig {
  mode: AppThemeMode;
  darkPaletteId: DarkPaletteId;
  accentColor: string;
  secondaryAccent: string;
  backgroundColor: string;
  sidebarColor: string;
  cardColor: string;
  borderColor: string;
  textColor: string;
  textMutedColor: string;
}

export interface AppPreferences {
  sidebarCollapsed: boolean;
  density: 'comfortable' | 'compact';
  appearance?: AppAppearanceConfig;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  jobTitle: string;
  company: string;
  savedDashboardTheme: DashboardThemeConfig | null;
  appPreferences: AppPreferences | null;
  createdAt: string;
}

export interface DashboardRecord {
  id: string;
  dbId?: number;
  projectId?: number | null;
  datasetDbId?: number;
  datasetId: string;
  originalDatasetId: string;
  title: string;
  domain: DatasetDomain;
  createdAt: string;
  updatedAt: string;
  rowCount: number;
  columnCount: number;
  cleaningApplied: string[];
  isCleanedCopy: boolean;
  themeConfig?: DashboardThemeConfig | null;
  customCharts?: CustomChartConfig[];
}

export interface PrioritisedInsight {
  id: string;
  kind: 'positive' | 'negative' | 'unusual' | 'opportunity';
  category: 'Observed Finding' | 'Recommended Check';
  title: string;
  detail: string;
  linkedMetric: string;
  priority: 'high' | 'medium' | 'low';
}

export interface SuggestedChartPayload {
  title: string;
  chartType: RichChartType;
  xColumn: string;
  yColumn: string;
  agg: 'sum' | 'avg' | 'count';
  reason: string;
}

export interface AskNexoraAnswer {
  answer: string;
  observedFindings: string[];
  assumptions: string[];
  recommendations: string[];
  calculationsUsed: { label: string; value: string }[];
  followUpQuestions: string[];
  suggestedChart?: SuggestedChartPayload | null;
}

export interface AskNexoraMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  structured?: AskNexoraAnswer;
  timestamp: string;
}

export interface ConversationRecord {
  id: number;
  datasetId: number | null;
  dashboardId: number | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type ChartVisualType = 'bar' | 'horizontal-bar' | 'area' | 'line' | 'pie' | 'donut';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}
