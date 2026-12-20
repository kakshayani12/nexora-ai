import type {
  AppAppearanceConfig,
  AppThemeMode,
  DarkPaletteId,
  DarkPalettePreset,
  DashboardPalettePreset,
  DashboardThemeConfig,
  PaletteFamily,
  PaletteId,
} from '../types/nexora';

export const APP_APPEARANCE_STORAGE_KEY = 'nexora_appearance_v2';

export const DARK_PALETTES: DarkPalettePreset[] = [
  {
    id: 'midnight-purple',
    label: 'Midnight Purple',
    background: '#151722',
    sidebar: '#1C2030',
    card: '#242A3B',
    subtle: '#1E2334',
    border: '#353B50',
    primaryAccent: '#9B8AFB',
    secondaryAccent: '#79B8F5',
    text: '#F1F2F8',
    textMuted: '#A4A9BA',
  },
  {
    id: 'deep-ocean',
    label: 'Deep Ocean',
    background: '#101924',
    sidebar: '#152230',
    card: '#1D2D3F',
    subtle: '#182636',
    border: '#2E435A',
    primaryAccent: '#5CB8F5',
    secondaryAccent: '#5AD1C8',
    text: '#EEF4FA',
    textMuted: '#9FB2C7',
  },
  {
    id: 'dark-emerald',
    label: 'Dark Emerald',
    background: '#121B18',
    sidebar: '#182420',
    card: '#20302B',
    subtle: '#1A2723',
    border: '#31463F',
    primaryAccent: '#52C49A',
    secondaryAccent: '#7EC4CF',
    text: '#EFF6F3',
    textMuted: '#9FB5AC',
  },
  {
    id: 'charcoal-blue',
    label: 'Charcoal and Blue',
    background: '#181B20',
    sidebar: '#20242B',
    card: '#282D36',
    subtle: '#22262E',
    border: '#3A414E',
    primaryAccent: '#6BA3F7',
    secondaryAccent: '#86BBD8',
    text: '#F2F4F7',
    textMuted: '#A5AEBD',
  },
  {
    id: 'dark-rose',
    label: 'Dark Rose',
    background: '#1B1519',
    sidebar: '#241C21',
    card: '#2E242B',
    subtle: '#271F25',
    border: '#443540',
    primaryAccent: '#E38BA8',
    secondaryAccent: '#B7A2F5',
    text: '#F7F0F3',
    textMuted: '#B8A2AD',
  },
  {
    id: 'graphite',
    label: 'Graphite',
    background: '#18191C',
    sidebar: '#202226',
    card: '#282B30',
    subtle: '#222429',
    border: '#3B3F47',
    primaryAccent: '#9AA8C7',
    secondaryAccent: '#82B5A5',
    text: '#F2F3F5',
    textMuted: '#A8ACB5',
  },
  {
    id: 'twilight',
    label: 'Twilight',
    background: '#171625',
    sidebar: '#1F1D32',
    card: '#282640',
    subtle: '#222036',
    border: '#3B3858',
    primaryAccent: '#A594F9',
    secondaryAccent: '#E3A1C9',
    text: '#F3F2FA',
    textMuted: '#AAA6C2',
  },
];

export function getDarkPaletteById(id: DarkPaletteId): DarkPalettePreset {
  return DARK_PALETTES.find((p) => p.id === id) ?? DARK_PALETTES[0];
}

export function buildAppAppearanceFromDarkPreset(
  id: DarkPaletteId,
  mode: AppThemeMode = 'dark',
): AppAppearanceConfig {
  const p = getDarkPaletteById(id);
  return {
    mode,
    darkPaletteId: p.id,
    accentColor: p.primaryAccent,
    secondaryAccent: p.secondaryAccent,
    backgroundColor: p.background,
    sidebarColor: p.sidebar,
    cardColor: p.card,
    borderColor: p.border,
    textColor: p.text,
    textMutedColor: p.textMuted,
  };
}

export const DEFAULT_APP_APPEARANCE: AppAppearanceConfig =
  buildAppAppearanceFromDarkPreset('midnight-purple', 'light');

export function resolveEffectiveAppMode(mode: AppThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyAppAppearanceToDocument(config: AppAppearanceConfig): 'light' | 'dark' {
  const root = document.documentElement;
  const effective = resolveEffectiveAppMode(config.mode);
  root.classList.toggle('dark', effective === 'dark');

  if (effective === 'dark') {
    const preset = getDarkPaletteById(config.darkPaletteId);
    root.style.setProperty('--nx-accent', config.accentColor || preset.primaryAccent);
    root.style.setProperty('--app-accent-2', config.secondaryAccent || preset.secondaryAccent);
    root.style.setProperty('--app-bg', config.backgroundColor || preset.background);
    root.style.setProperty('--app-sidebar', config.sidebarColor || preset.sidebar);
    root.style.setProperty('--app-card', config.cardColor || preset.card);
    root.style.setProperty('--app-subtle', preset.subtle);
    root.style.setProperty('--app-border', config.borderColor || preset.border);
    root.style.setProperty('--app-text', config.textColor || preset.text);
    root.style.setProperty('--app-text-muted', config.textMutedColor || preset.textMuted);
  } else {
    root.style.setProperty('--nx-accent', '#2563EB');
    root.style.setProperty('--app-accent-2', '#0EA5E9');
    root.style.setProperty('--app-bg', '#F6F8FB');
    root.style.setProperty('--app-sidebar', '#FFFFFF');
    root.style.setProperty('--app-card', '#FFFFFF');
    root.style.setProperty('--app-subtle', '#F8FAFC');
    root.style.setProperty('--app-border', '#E2E8F0');
    root.style.setProperty('--app-text', '#0F172A');
    root.style.setProperty('--app-text-muted', '#64748B');
  }

  return effective;
}

export const PALETTE_FAMILIES: PaletteFamily[] = [
  'Professional',
  'Creative',
  'Nature',
  'Vibrant',
  'Minimal',
];

export const DASHBOARD_PALETTES: DashboardPalettePreset[] = [
  // Professional
  {
    id: 'corporate-blue',
    family: 'Professional',
    label: 'Corporate Blue',
    accent: '#2563EB',
    highlight: '#0EA5E9',
    colors: ['#2563EB', '#0EA5E9', '#1E40AF', '#14B8A6', '#64748B', '#F59E0B'],
    lightBg: '#F6F8FB',
    lightCard: '#FFFFFF',
    lightText: '#0F172A',
    darkBg: '#0B1220',
    darkCard: '#121C2E',
    darkText: '#F1F5F9',
  },
  {
    id: 'ocean-blue',
    family: 'Professional',
    label: 'Ocean Blue',
    accent: '#0284C7',
    highlight: '#06B6D4',
    colors: ['#0369A1', '#0284C7', '#06B6D4', '#38BDF8', '#0D9488', '#475569'],
    lightBg: '#F3F8FC',
    lightCard: '#FFFFFF',
    lightText: '#0C2238',
    darkBg: '#081421',
    darkCard: '#102133',
    darkText: '#E8F4FA',
  },
  {
    id: 'navy-silver',
    family: 'Professional',
    label: 'Navy and Silver',
    accent: '#1E3A5F',
    highlight: '#64748B',
    colors: ['#1E3A5F', '#3B5E8C', '#64748B', '#94A3B8', '#0F766E', '#B45309'],
    lightBg: '#F5F7FA',
    lightCard: '#FFFFFF',
    lightText: '#111827',
    darkBg: '#0B111C',
    darkCard: '#131C2B',
    darkText: '#F1F5F9',
  },
  {
    id: 'slate-teal',
    family: 'Professional',
    label: 'Slate and Teal',
    accent: '#0D9488',
    highlight: '#334155',
    colors: ['#0D9488', '#0F766E', '#334155', '#475569', '#2DD4BF', '#D97706'],
    lightBg: '#F4F7F7',
    lightCard: '#FFFFFF',
    lightText: '#132024',
    darkBg: '#0C1417',
    darkCard: '#142024',
    darkText: '#ECFDF5',
  },

  // Creative
  {
    id: 'lavender-dreams',
    family: 'Creative',
    label: 'Lavender Dreams',
    accent: '#7C3AED',
    highlight: '#A78BFA',
    colors: ['#7C3AED', '#A78BFA', '#6366F1', '#C084FC', '#38BDF8', '#EC4899'],
    lightBg: '#F8F6FC',
    lightCard: '#FFFFFF',
    lightText: '#1E1535',
    darkBg: '#120E1E',
    darkCard: '#1C162E',
    darkText: '#F5F3FF',
  },
  {
    id: 'purple-haze',
    family: 'Creative',
    label: 'Purple Haze',
    accent: '#6D28D9',
    highlight: '#DB2777',
    colors: ['#6D28D9', '#9333EA', '#DB2777', '#4F46E5', '#14B8A6', '#F59E0B'],
    lightBg: '#F7F5FB',
    lightCard: '#FFFFFF',
    lightText: '#1F1336',
    darkBg: '#110D1D',
    darkCard: '#1A142B',
    darkText: '#FAF5FF',
  },
  {
    id: 'pastel-bloom',
    family: 'Creative',
    label: 'Pastel Bloom',
    accent: '#EC4899',
    highlight: '#8B5CF6',
    colors: ['#EC4899', '#8B5CF6', '#38BDF8', '#34D399', '#FBBF24', '#FB7185'],
    lightBg: '#FCF7F9',
    lightCard: '#FFFFFF',
    lightText: '#2A1A26',
    darkBg: '#181118',
    darkCard: '#231A23',
    darkText: '#FDF2F8',
  },
  {
    id: 'peach-coral',
    family: 'Creative',
    label: 'Peach and Coral',
    accent: '#EA580C',
    highlight: '#FB7185',
    colors: ['#EA580C', '#FB923C', '#FB7185', '#F43F5E', '#0D9488', '#64748B'],
    lightBg: '#FCF7F4',
    lightCard: '#FFFFFF',
    lightText: '#2B1912',
    darkBg: '#19110E',
    darkCard: '#241814',
    darkText: '#FFF7ED',
  },

  // Nature
  {
    id: 'sage-green',
    family: 'Nature',
    label: 'Sage Green',
    accent: '#4D7C5D',
    highlight: '#84A98C',
    colors: ['#4D7C5D', '#6B9080', '#84A98C', '#354F52', '#C2A878', '#52796F'],
    lightBg: '#F4F7F5',
    lightCard: '#FFFFFF',
    lightText: '#1A2820',
    darkBg: '#0E1512',
    darkCard: '#16201C',
    darkText: '#ECFDF5',
  },
  {
    id: 'forest-green',
    family: 'Nature',
    label: 'Forest Green',
    accent: '#166534',
    highlight: '#65A30D',
    colors: ['#166534', '#15803D', '#65A30D', '#0F766E', '#A16207', '#475569'],
    lightBg: '#F3F7F4',
    lightCard: '#FFFFFF',
    lightText: '#0F2417',
    darkBg: '#0B140E',
    darkCard: '#132118',
    darkText: '#ECFDF5',
  },
  {
    id: 'emerald',
    family: 'Nature',
    label: 'Emerald',
    accent: '#059669',
    highlight: '#10B981',
    colors: ['#059669', '#10B981', '#0284C7', '#0F766E', '#D97706', '#475569'],
    lightBg: '#F2F9F6',
    lightCard: '#FFFFFF',
    lightText: '#0B261C',
    darkBg: '#091511',
    darkCard: '#11221C',
    darkText: '#ECFDF5',
  },
  {
    id: 'earth-tones',
    family: 'Nature',
    label: 'Earth Tones',
    accent: '#9A6324',
    highlight: '#6B8E23',
    colors: ['#9A6324', '#C28246', '#6B8E23', '#7F5539', '#52796F', '#B08968'],
    lightBg: '#F8F5F1',
    lightCard: '#FFFFFF',
    lightText: '#2A1F16',
    darkBg: '#16120E',
    darkCard: '#211B16',
    darkText: '#FAF5EF',
  },

  // Vibrant
  {
    id: 'sunset',
    family: 'Vibrant',
    label: 'Sunset',
    accent: '#E11D48',
    highlight: '#F97316',
    colors: ['#E11D48', '#F97316', '#F59E0B', '#9333EA', '#0EA5E9', '#10B981'],
    lightBg: '#FCF6F6',
    lightCard: '#FFFFFF',
    lightText: '#231217',
    darkBg: '#160E12',
    darkCard: '#22161B',
    darkText: '#FFF1F2',
  },
  {
    id: 'tropical',
    family: 'Vibrant',
    label: 'Tropical',
    accent: '#0891B2',
    highlight: '#10B981',
    colors: ['#0891B2', '#10B981', '#F59E0B', '#F43F5E', '#6366F1', '#14B8A6'],
    lightBg: '#F3FAFB',
    lightCard: '#FFFFFF',
    lightText: '#0D262E',
    darkBg: '#091519',
    darkCard: '#112228',
    darkText: '#ECFEFF',
  },
  {
    id: 'electric-blue',
    family: 'Vibrant',
    label: 'Electric Blue',
    accent: '#2563EB',
    highlight: '#06B6D4',
    colors: ['#1D4ED8', '#06B6D4', '#4F46E5', '#10B981', '#F59E0B', '#EC4899'],
    lightBg: '#F3F7FE',
    lightCard: '#FFFFFF',
    lightText: '#0C1B3B',
    darkBg: '#081022',
    darkCard: '#101A34',
    darkText: '#EFF6FF',
  },
  {
    id: 'berry-fusion',
    family: 'Vibrant',
    label: 'Berry Fusion',
    accent: '#BE185D',
    highlight: '#7C3AED',
    colors: ['#BE185D', '#7C3AED', '#DB2777', '#2563EB', '#14B8A6', '#F59E0B'],
    lightBg: '#FBF4F8',
    lightCard: '#FFFFFF',
    lightText: '#2B1120',
    darkBg: '#180D15',
    darkCard: '#241420',
    darkText: '#FDF2F8',
  },

  // Minimal
  {
    id: 'monochrome',
    family: 'Minimal',
    label: 'Monochrome',
    accent: '#18181B',
    highlight: '#52525B',
    colors: ['#18181B', '#3F3F46', '#71717A', '#A1A1AA', '#52525B', '#27272A'],
    lightBg: '#F7F7F8',
    lightCard: '#FFFFFF',
    lightText: '#111113',
    darkBg: '#0F0F11',
    darkCard: '#18181B',
    darkText: '#F4F4F5',
  },
  {
    id: 'warm-neutral',
    family: 'Minimal',
    label: 'Warm Neutral',
    accent: '#78716C',
    highlight: '#A8A29E',
    colors: ['#57534E', '#78716C', '#A8A29E', '#B45309', '#44403C', '#D6D3D1'],
    lightBg: '#F8F7F5',
    lightCard: '#FFFFFF',
    lightText: '#1C1917',
    darkBg: '#141210',
    darkCard: '#1E1B18',
    darkText: '#F5F5F4',
  },
  {
    id: 'soft-grey',
    family: 'Minimal',
    label: 'Soft Grey',
    accent: '#475569',
    highlight: '#64748B',
    colors: ['#334155', '#475569', '#64748B', '#94A3B8', '#0284C7', '#0D9488'],
    lightBg: '#F6F7F9',
    lightCard: '#FFFFFF',
    lightText: '#0F172A',
    darkBg: '#0E1218',
    darkCard: '#171E27',
    darkText: '#F1F5F9',
  },
  {
    id: 'beige-cream',
    family: 'Minimal',
    label: 'Beige and Cream',
    accent: '#92704D',
    highlight: '#B89B72',
    colors: ['#92704D', '#B89B72', '#6F5B48', '#8F9B82', '#C5A880', '#4A4238'],
    lightBg: '#FAF6F0',
    lightCard: '#FFFFFF',
    lightText: '#2A231C',
    darkBg: '#171310',
    darkCard: '#221C17',
    darkText: '#FAF6F0',
  },
];

export function getPaletteById(id: PaletteId): DashboardPalettePreset {
  return DASHBOARD_PALETTES.find((p) => p.id === id) ?? DASHBOARD_PALETTES[0];
}

export function buildDashboardThemeFromPreset(
  id: PaletteId,
  mode: 'light' | 'dark' = 'light',
  showFindingsPanel = true,
): DashboardThemeConfig {
  const p = getPaletteById(id);
  return {
    mode,
    paletteId: p.id,
    accentColor: p.accent,
    chartColors: [...p.colors],
    backgroundColor: mode === 'dark' ? p.darkBg : p.lightBg,
    cardColor: mode === 'dark' ? p.darkCard : p.lightCard,
    textColor: mode === 'dark' ? p.darkText : p.lightText,
    highlightColor: p.highlight,
    showFindingsPanel,
  };
}

export const DEFAULT_DASHBOARD_THEME: DashboardThemeConfig =
  buildDashboardThemeFromPreset('corporate-blue', 'light', true);

export const APP_ACCENT = '#2563EB';
