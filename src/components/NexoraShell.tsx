import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  Database,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { AppThemeMode, NexoraRoute, UserProfile } from '../types/nexora';

interface NexoraShellProps {
  activeRoute: NexoraRoute;
  pageTitle: string;
  dashboardCount: number;
  datasetCount: number;
  collapsed: boolean;
  density: 'comfortable' | 'compact';
  appearanceMode: AppThemeMode;
  profile: UserProfile | null;
  onChangeAppearanceMode: (mode: AppThemeMode) => void;
  onToggleCollapse: () => void;
  onNavigate: (route: NexoraRoute) => void;
  onSignOut: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { route: NexoraRoute; label: string; icon: typeof Home }[] = [
  { route: 'overview', label: 'Overview', icon: Home },
  { route: 'projects', label: 'My Projects', icon: FolderKanban },
  { route: 'datasets', label: 'Datasets', icon: Database },
  { route: 'dashboards', label: 'My Dashboards', icon: LayoutDashboard },
  { route: 'ask', label: 'AI Analyst', icon: MessageSquareText },
  { route: 'profile', label: 'My Profile', icon: User },
  { route: 'settings', label: 'Settings', icon: Settings },
];

function NexoraMark({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7 shrink-0" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="#2563EB" />
        <path
          d="M8 19V9L16.5 19V9"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20.5" cy="18.5" r="2" fill="#FFFFFF" fillOpacity="0.9" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          Nexora
        </span>
      )}
    </span>
  );
}

function AvatarBadge({ profile }: { profile: UserProfile | null }) {
  const initials = (profile?.displayName || profile?.email || 'N')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (profile?.avatarUrl) {
    return (
      <img
        src={profile.avatarUrl}
        alt={profile.displayName || 'Profile'}
        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
      />
    );
  }

  return (
    <span className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-xs inline-flex items-center justify-center shrink-0">
      {initials}
    </span>
  );
}

export function NexoraShell({
  activeRoute,
  pageTitle,
  dashboardCount,
  datasetCount,
  collapsed,
  density,
  appearanceMode,
  profile,
  onChangeAppearanceMode,
  onToggleCollapse,
  onNavigate,
  onSignOut,
  children,
}: NexoraShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = (route: NexoraRoute) => {
    onNavigate(route);
    setMobileOpen(false);
    setMenuOpen(false);
  };

  const sidebarWidth = collapsed ? 'w-[72px]' : 'w-60';
  const mainOffset = collapsed ? 'lg:ml-[72px]' : 'lg:ml-60';

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex">
      {/* Desktop Collapsible Sidebar (App theme stays calm & light) */}
      <aside
        aria-label="Primary navigation"
        className={`hidden lg:flex flex-col ${sidebarWidth} fixed inset-y-0 left-0 z-30 bg-white border-r border-slate-200/90 transition-[width] duration-200`}
      >
        <div
          className={`h-16 flex items-center border-b border-slate-100 shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="cursor-pointer focus-visible:rounded"
          >
            <NexoraMark compact={collapsed} />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 px-2.5 py-4 flex flex-col gap-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            const count =
              item.route === 'dashboards'
                ? dashboardCount
                : item.route === 'datasets'
                  ? datasetCount
                  : 0;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelect(item.route)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-3'
                } gap-3 h-10 rounded-xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="w-full h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelect('profile')}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
            >
              <AvatarBadge profile={profile} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {profile?.displayName || 'Your Account'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {profile?.email || ''}
                </div>
              </div>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setMobileOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-64 h-full bg-white border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
              <NexoraMark />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleSelect(item.route)}
                    className={`flex items-center gap-3 h-10 px-3 rounded-xl text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className={`flex-1 min-w-0 ${mainOffset} flex flex-col transition-[margin] duration-200`}>
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80">
          <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Quick Light / Dark / System Switch */}
              <div
                className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 bg-slate-50"
                role="group"
                aria-label="Appearance mode"
              >
                {(
                  [
                    { id: 'light', icon: Sun, label: 'Light mode' },
                    { id: 'dark', icon: Moon, label: 'Dark mode' },
                    { id: 'system', icon: Monitor, label: 'System default' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = appearanceMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeAppearanceMode(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      aria-pressed={active}
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>

              {activeRoute !== 'datasets' && (
                <button
                  type="button"
                  onClick={() => handleSelect('datasets')}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Upload Data</span>
                </button>
              )}

              {/* Personalised User Profile Menu */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-full hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer"
                >
                  <AvatarBadge profile={profile} />
                  <span className="hidden md:inline text-xs font-medium text-slate-800 max-w-[120px] truncate">
                    {profile?.displayName || 'Account'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {profile?.displayName || 'Your Account'}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{profile?.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelect('profile')}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      My Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelect('settings')}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      Theme &amp; Preferences
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main
          className={`flex-1 w-full max-w-[1460px] mx-auto px-4 sm:px-6 lg:px-8 ${
            density === 'compact' ? 'py-5' : 'py-7'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
