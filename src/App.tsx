import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { NexoraShell } from './components/NexoraShell';
import { ToastBar } from './components/ToastBar';
import { auth, authFetch, logOut } from './lib/firebase';
import type {
  AppAppearanceConfig,
  AppPreferences,
  AppThemeMode,
  ConversationRecord,
  CustomChartConfig,
  DashboardRecord,
  DashboardThemeConfig,
  DatasetSummary,
  NexoraRoute,
  ProjectRecord,
  RawDataset,
  ToastNotice,
  UploadIssue,
  UploadResponse,
  UserProfile,
} from './types/nexora';
import { profileDataset } from './utils/nexoraEngine';
import {
  APP_APPEARANCE_STORAGE_KEY,
  applyAppAppearanceToDocument,
  DEFAULT_APP_APPEARANCE,
  DEFAULT_DASHBOARD_THEME,
} from './utils/themes';
import { AskNexoraView } from './views/AskNexoraView';
import { MyDashboardsView } from './views/MyDashboardsView';
import { NexoraDashboardView } from './views/NexoraDashboardView';
import { NexoraSettingsView } from './views/NexoraSettingsView';
import { OverviewView } from './views/OverviewView';
import { ProfileView } from './views/ProfileView';
import { ProjectsView } from './views/ProjectsView';
import { UploadView } from './views/UploadView';

const PAGE_TITLES: Record<NexoraRoute, string> = {
  overview: 'Overview',
  projects: 'My Projects',
  datasets: 'Datasets',
  dashboards: 'My Dashboards',
  ask: 'AI Analyst',
  profile: 'My Profile',
  settings: 'Settings',
};

const DEFAULT_PREFS: AppPreferences = {
  sidebarCollapsed: false,
  density: 'comfortable',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [datasetSummaries, setDatasetSummaries] = useState<DatasetSummary[]>([]);
  const [loadedDatasets, setLoadedDatasets] = useState<Record<string, RawDataset>>({});
  const [dashboards, setDashboards] = useState<DashboardRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);

  const [ignoredFiles, setIgnoredFiles] = useState<{ file: string; reason: string }[]>([]);
  const [issues, setIssues] = useState<UploadIssue[]>([]);

  const [route, setRoute] = useState<NexoraRoute>('overview');
  const [activeDashboardId, setActiveDashboardId] = useState<string | null>(null);
  const [dashboardProjectFilter, setDashboardProjectFilter] = useState<number | 'all'>('all');
  const [askDatasetId, setAskDatasetId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [appearance, setAppearance] = useState<AppAppearanceConfig>(() => {
    try {
      const saved = window.localStorage.getItem(APP_APPEARANCE_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_APP_APPEARANCE, ...(JSON.parse(saved) as Partial<AppAppearanceConfig>) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_APP_APPEARANCE;
  });

  // Apply app appearance theme variables & listen for system theme changes
  useEffect(() => {
    applyAppAppearanceToDocument(appearance);
    try {
      window.localStorage.setItem(APP_APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
    } catch {
      // ignore storage errors
    }
    if (appearance.mode !== 'system' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppAppearanceToDocument(appearance);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [appearance]);

  const pushToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProjects([]);
        setDatasetSummaries([]);
        setLoadedDatasets({});
        setDashboards([]);
        setConversations([]);
        setActiveDashboardId(null);
      }
    });
    return () => unsub();
  }, []);

  // Hydrate private PostgreSQL workspace on login
  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    setWorkspaceLoading(true);
    Promise.all([
      authFetch('/api/me').then((r) => r.json()),
      authFetch('/api/projects').then((r) => r.json()),
      authFetch('/api/datasets').then((r) => r.json()),
      authFetch('/api/dashboards').then((r) => r.json()),
      authFetch('/api/conversations').then((r) => r.json()),
    ])
      .then(([meRes, projRes, dsRes, dbRes, convRes]) => {
        if (!active) return;
        if (meRes.profile) {
          setProfile(meRes.profile);
          const savedAppearance = meRes.profile.appPreferences?.appearance;
          if (savedAppearance) {
            const merged = { ...DEFAULT_APP_APPEARANCE, ...savedAppearance };
            setAppearance(merged);
            try {
              window.localStorage.setItem(APP_APPEARANCE_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // ignore storage errors
            }
          }
        }
        if (Array.isArray(projRes.projects)) setProjects(projRes.projects);
        if (Array.isArray(dsRes.datasets)) setDatasetSummaries(dsRes.datasets);
        if (Array.isArray(dbRes.dashboards)) setDashboards(dbRes.dashboards);
        if (Array.isArray(convRes.conversations)) setConversations(convRes.conversations);
      })
      .catch(() => {
        if (active) pushToast('Could not load saved workspace data.', 'error');
      })
      .finally(() => {
        if (active) setWorkspaceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser, pushToast]);

  const loadFullDataset = useCallback(
    async (idOrDbId: string | number): Promise<RawDataset | null> => {
      const existingByKey =
        typeof idOrDbId === 'string' ? loadedDatasets[idOrDbId] : undefined;
      if (existingByKey) return existingByKey;
      const existingByDbId =
        typeof idOrDbId === 'number'
          ? Object.values(loadedDatasets).find((d) => d.dbId === idOrDbId)
          : undefined;
      if (existingByDbId) return existingByDbId;

      try {
        const res = await authFetch(`/api/datasets/${idOrDbId}`);
        if (!res.ok) return null;
        const data = await res.json();
        const ds = data.dataset as RawDataset;
        setLoadedDatasets((prev) => ({ ...prev, [ds.id]: ds }));
        return ds;
      } catch {
        return null;
      }
    },
    [loadedDatasets],
  );

  // Lazy load dataset rows when opening a dashboard
  const activeDashboard = useMemo(
    () => dashboards.find((d) => d.id === activeDashboardId) ?? null,
    [dashboards, activeDashboardId],
  );

  useEffect(() => {
    if (!activeDashboard) return;
    if (loadedDatasets[activeDashboard.datasetId]) return;
    if (activeDashboard.datasetDbId) {
      void loadFullDataset(activeDashboard.datasetDbId);
    }
  }, [activeDashboard, loadedDatasets, loadFullDataset]);

  const activeDashboardDataset = activeDashboard
    ? loadedDatasets[activeDashboard.datasetId] ?? null
    : null;

  const defaultDashboardTheme = profile?.savedDashboardTheme ?? DEFAULT_DASHBOARD_THEME;
  const appPreferences = profile?.appPreferences ?? DEFAULT_PREFS;

  // Profile & preferences handlers
  const handleSaveProfile = useCallback(
    async (patch: { displayName: string; avatarUrl: string; jobTitle: string; company: string }) => {
      const res = await authFetch('/api/me', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not save profile.', 'error');
        return;
      }
      setProfile(data.profile);
      pushToast('Profile updated.', 'success');
    },
    [pushToast],
  );

  const handleSaveDefaultDashboardTheme = useCallback(
    async (next: DashboardThemeConfig) => {
      const res = await authFetch('/api/me', {
        method: 'PUT',
        body: JSON.stringify({ savedDashboardTheme: next }),
      });
      const data = await res.json();
      if (res.ok && data.profile) {
        setProfile(data.profile);
        pushToast('Saved as your default dashboard theme.', 'success');
      } else {
        pushToast(data.error || 'Could not save theme preference.', 'error');
      }
    },
    [pushToast],
  );

  const handleUpdateAppPreferences = useCallback(
    async (next: AppPreferences) => {
      const mergedPrefs: AppPreferences = {
        ...next,
        appearance: next.appearance ?? appearance,
      };
      setProfile((prev) => (prev ? { ...prev, appPreferences: mergedPrefs } : prev));
      await authFetch('/api/me', {
        method: 'PUT',
        body: JSON.stringify({ appPreferences: mergedPrefs }),
      }).catch(() => {});
    },
    [appearance],
  );

  const handleChangeAppearance = useCallback(
    (next: AppAppearanceConfig) => {
      setAppearance(next);
      try {
        window.localStorage.setItem(APP_APPEARANCE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      const nextPrefs: AppPreferences = {
        ...appPreferences,
        appearance: next,
      };
      setProfile((prev) => (prev ? { ...prev, appPreferences: nextPrefs } : prev));
      if (firebaseUser) {
        void authFetch('/api/me', {
          method: 'PUT',
          body: JSON.stringify({ appPreferences: nextPrefs }),
        }).catch(() => {});
      }
    },
    [appPreferences, firebaseUser],
  );

  const handleChangeAppearanceMode = useCallback(
    (mode: AppThemeMode) => {
      handleChangeAppearance({ ...appearance, mode });
    },
    [appearance, handleChangeAppearance],
  );

  // Projects handlers
  const handleCreateProject = useCallback(
    async (name: string, description: string) => {
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      });
      const data = await res.json();
      if (res.ok && data.project) {
        setProjects((prev) => [data.project, ...prev]);
        pushToast(`Project "${name}" created.`, 'success');
      } else {
        pushToast(data.error || 'Could not create project.', 'error');
      }
    },
    [pushToast],
  );

  const handleUpdateProject = useCallback(
    async (id: number, name: string, description: string) => {
      const res = await authFetch(`/api/projects/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, description }),
      });
      const data = await res.json();
      if (res.ok && data.project) {
        setProjects((prev) => prev.map((p) => (p.id === id ? data.project : p)));
        pushToast('Project updated.', 'success');
      }
    },
    [pushToast],
  );

  const handleDeleteProject = useCallback(
    async (id: number) => {
      const res = await authFetch(`/api/projects/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        setDatasetSummaries((prev) =>
          prev.map((d) => (d.projectId === id ? { ...d, projectId: null } : d)),
        );
        setDashboards((prev) =>
          prev.map((d) => (d.projectId === id ? { ...d, projectId: null } : d)),
        );
        pushToast('Project deleted.', 'info');
      }
    },
    [pushToast],
  );

  // Datasets handlers
  const handleDatasetsAdded = useCallback((result: UploadResponse) => {
    const newLoaded: Record<string, RawDataset> = {};
    const newSummaries: DatasetSummary[] = [];
    for (const ds of result.datasets) {
      newLoaded[ds.id] = ds;
      newSummaries.push({
        dbId: ds.dbId ?? 0,
        id: ds.id,
        projectId: ds.projectId ?? null,
        name: ds.name,
        fileName: ds.fileName,
        relativePath: ds.relativePath,
        fileType: ds.fileType,
        sheetName: ds.sheetName,
        archiveName: ds.archiveName,
        rowCount: ds.rowCount,
        columnCount: ds.columnCount,
        columns: ds.columns,
        sizeBytes: ds.sizeBytes,
        isCleanedCopy: ds.isCleanedCopy,
        parentDatasetKey: ds.parentDatasetKey,
        sourceDatasets: ds.sourceDatasets,
        uploadedAt: ds.uploadedAt,
      });
    }
    setLoadedDatasets((prev) => ({ ...prev, ...newLoaded }));
    setDatasetSummaries((prev) => [...newSummaries, ...prev]);
    setIgnoredFiles(result.ignoredFiles);
    setIssues(result.issues);
  }, []);

  const handleSaveDerivedDataset = useCallback(
    async (
      dataset: RawDataset,
      options?: { projectId?: number | null; isCleanedCopy?: boolean; parentDatasetKey?: string },
    ): Promise<RawDataset | null> => {
      const res = await authFetch('/api/datasets/save', {
        method: 'POST',
        body: JSON.stringify({
          dataset,
          projectId: options?.projectId ?? null,
          isCleanedCopy: options?.isCleanedCopy ?? false,
          parentDatasetKey: options?.parentDatasetKey ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not save dataset copy.', 'error');
        return null;
      }
      const savedDs: RawDataset = {
        ...dataset,
        dbId: data.dataset.dbId,
        projectId: data.dataset.projectId,
        isCleanedCopy: options?.isCleanedCopy ?? false,
      };
      setLoadedDatasets((prev) => ({ ...prev, [savedDs.id]: savedDs }));
      setDatasetSummaries((prev) => [
        {
          dbId: savedDs.dbId!,
          id: savedDs.id,
          projectId: savedDs.projectId ?? null,
          name: savedDs.name,
          fileName: savedDs.fileName,
          relativePath: savedDs.relativePath,
          fileType: savedDs.fileType,
          rowCount: savedDs.rowCount,
          columnCount: savedDs.columnCount,
          columns: savedDs.columns,
          sizeBytes: savedDs.sizeBytes,
          isCleanedCopy: savedDs.isCleanedCopy,
          uploadedAt: savedDs.uploadedAt,
        },
        ...prev,
      ]);
      return savedDs;
    },
    [pushToast],
  );

  const handleAssignDatasetProject = useCallback(
    async (dbId: number, projectId: number | null) => {
      const res = await authFetch(`/api/datasets/${dbId}/project`, {
        method: 'PUT',
        body: JSON.stringify({ projectId }),
      });
      if (res.ok) {
        setDatasetSummaries((prev) =>
          prev.map((d) => (d.dbId === dbId ? { ...d, projectId } : d)),
        );
        pushToast('Dataset project updated.', 'success');
      }
    },
    [pushToast],
  );

  const handleDeleteDataset = useCallback(
    async (dbId: number, clientKey: string) => {
      const res = await authFetch(`/api/datasets/${dbId}`, { method: 'DELETE' });
      if (res.ok) {
        setDatasetSummaries((prev) => prev.filter((d) => d.dbId !== dbId));
        setDashboards((prev) => prev.filter((d) => d.datasetDbId !== dbId));
        setLoadedDatasets((prev) => {
          const next = { ...prev };
          delete next[clientKey];
          return next;
        });
        pushToast('Dataset deleted.', 'info');
      }
    },
    [pushToast],
  );

  // Dashboards handlers
  const handleGenerateDashboard = useCallback(
    async (
      dataset: RawDataset,
      appliedCleaning: string[],
      originalDatasetId?: string,
      projectId?: number | null,
    ) => {
      const prof = profileDataset(dataset);
      const res = await authFetch('/api/dashboards', {
        method: 'POST',
        body: JSON.stringify({
          datasetDbId: dataset.dbId,
          projectId: projectId ?? dataset.projectId ?? null,
          originalDatasetId: originalDatasetId ?? dataset.id,
          title: dataset.name,
          domain: prof.domain,
          cleaningApplied: appliedCleaning,
          isCleanedCopy: appliedCleaning.length > 0,
          themeConfig: defaultDashboardTheme,
          customCharts: [],
          rowCount: dataset.rowCount,
          columnCount: dataset.columnCount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.dashboard) {
        pushToast(data.error || 'Could not save dashboard.', 'error');
        return;
      }
      const record: DashboardRecord = {
        ...data.dashboard,
        datasetId: dataset.id,
      };
      setDashboards((prev) => [record, ...prev]);
      setActiveDashboardId(record.id);
      setRoute('dashboards');
      pushToast(`Generated ${prof.domain} dashboard for "${dataset.name}".`, 'success');
    },
    [defaultDashboardTheme, pushToast],
  );

  const handleRenameDashboard = useCallback(
    async (id: string, title: string) => {
      const res = await authFetch(`/api/dashboards/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ title }),
      });
      if (res.ok) {
        setDashboards((prev) => prev.map((d) => (d.id === id ? { ...d, title } : d)));
        pushToast('Dashboard renamed.', 'success');
      }
    },
    [pushToast],
  );

  const handleDuplicateDashboard = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/dashboards/${id}/duplicate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboards((prev) => [data.dashboard, ...prev]);
        pushToast('Dashboard duplicated.', 'success');
      }
    },
    [pushToast],
  );

  const handleDeleteDashboard = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/dashboards/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDashboards((prev) => prev.filter((d) => d.id !== id));
        setActiveDashboardId((curr) => (curr === id ? null : curr));
        pushToast('Dashboard deleted.', 'info');
      }
    },
    [pushToast],
  );

  const handleUpdateDashboardTheme = useCallback(
    async (dashboardId: string, next: DashboardThemeConfig) => {
      setDashboards((prev) =>
        prev.map((d) => (d.id === dashboardId ? { ...d, themeConfig: next } : d)),
      );
      await authFetch(`/api/dashboards/${dashboardId}`, {
        method: 'PUT',
        body: JSON.stringify({ themeConfig: next }),
      }).catch(() => {});
    },
    [],
  );

  const handleUpdateDashboardCharts = useCallback(
    async (dashboardId: string, charts: CustomChartConfig[]) => {
      setDashboards((prev) =>
        prev.map((d) => (d.id === dashboardId ? { ...d, customCharts: charts } : d)),
      );
      await authFetch(`/api/dashboards/${dashboardId}`, {
        method: 'PUT',
        body: JSON.stringify({ customCharts: charts }),
      }).catch(() => {});
    },
    [],
  );

  // Conversations handlers
  const handleCreateConversation = useCallback(
    async (
      title: string,
      datasetDbId: number | null,
      dashboardDbId: number | null,
    ): Promise<ConversationRecord | null> => {
      const res = await authFetch('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ title, datasetDbId, dashboardDbId }),
      });
      const data = await res.json();
      if (res.ok && data.conversation) {
        setConversations((prev) => [data.conversation, ...prev]);
        return data.conversation;
      }
      return null;
    },
    [],
  );

  const handleDeleteConversation = useCallback(async (id: number) => {
    const res = await authFetch(`/api/conversations/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== id));
    }
  }, []);

  // Add AI-suggested chart directly to a matching dashboard (creating one if needed)
  const handleAddSuggestedChart = useCallback(
    async (datasetId: string, chart: CustomChartConfig) => {
      const existing = dashboards.find((d) => d.datasetId === datasetId);
      if (existing) {
        const nextCharts = [...(existing.customCharts ?? []), chart];
        await handleUpdateDashboardCharts(existing.id, nextCharts);
        setActiveDashboardId(existing.id);
        setRoute('dashboards');
        pushToast(`Added "${chart.title}" to ${existing.title}.`, 'success');
      } else {
        const ds = await loadFullDataset(datasetId);
        if (!ds) return;
        const prof = profileDataset(ds);
        const res = await authFetch('/api/dashboards', {
          method: 'POST',
          body: JSON.stringify({
            datasetDbId: ds.dbId,
            projectId: ds.projectId ?? null,
            originalDatasetId: ds.id,
            title: ds.name,
            domain: prof.domain,
            cleaningApplied: [],
            isCleanedCopy: false,
            themeConfig: defaultDashboardTheme,
            customCharts: [chart],
            rowCount: ds.rowCount,
            columnCount: ds.columnCount,
          }),
        });
        const data = await res.json();
        if (res.ok && data.dashboard) {
          const rec: DashboardRecord = { ...data.dashboard, datasetId: ds.id };
          setDashboards((prev) => [rec, ...prev]);
          setActiveDashboardId(rec.id);
          setRoute('dashboards');
          pushToast(`Created dashboard with "${chart.title}".`, 'success');
        }
      }
    },
    [dashboards, defaultDashboardTheme, handleUpdateDashboardCharts, loadFullDataset, pushToast],
  );

  const handleNavigate = useCallback((nextRoute: NexoraRoute) => {
    if (nextRoute === 'dashboards') {
      setActiveDashboardId(null);
      setDashboardProjectFilter('all');
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  const pageTitle =
    route === 'dashboards' && activeDashboard
      ? activeDashboard.title
      : PAGE_TITLES[route];

  return (
    <>
      <NexoraShell
        activeRoute={route}
        pageTitle={pageTitle}
        dashboardCount={dashboards.length}
        datasetCount={datasetSummaries.length}
        collapsed={appPreferences.sidebarCollapsed}
        density={appPreferences.density}
        profile={profile}
        appearanceMode={appearance.mode}
        onChangeAppearanceMode={handleChangeAppearanceMode}
        onToggleCollapse={() =>
          void handleUpdateAppPreferences({
            ...appPreferences,
            sidebarCollapsed: !appPreferences.sidebarCollapsed,
          })
        }
        onNavigate={handleNavigate}
        onSignOut={() => void logOut()}
      >
        {workspaceLoading ? (
          <div className="py-24 flex flex-col items-center gap-3 text-sm text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            Loading your private Nexora workspace…
          </div>
        ) : (
          <>
            {route === 'overview' && (
              <OverviewView
                profile={profile}
                projects={projects}
                datasets={datasetSummaries}
                dashboards={dashboards}
                onNavigate={handleNavigate}
                onOpenDashboard={(id) => {
                  setActiveDashboardId(id);
                  setRoute('dashboards');
                }}
              />
            )}

            {route === 'projects' && (
              <ProjectsView
                projects={projects}
                datasets={datasetSummaries}
                dashboards={dashboards}
                onCreateProject={handleCreateProject}
                onUpdateProject={handleUpdateProject}
                onDeleteProject={handleDeleteProject}
                onOpenProjectDashboards={(pid) => {
                  setDashboardProjectFilter(pid);
                  setActiveDashboardId(null);
                  setRoute('dashboards');
                }}
              />
            )}

            {route === 'datasets' && (
              <UploadView
                datasetSummaries={datasetSummaries}
                loadedDatasets={loadedDatasets}
                projects={projects}
                ignoredFiles={ignoredFiles}
                issues={issues}
                loadFullDataset={loadFullDataset}
                onDatasetsAdded={handleDatasetsAdded}
                onSaveDerivedDataset={handleSaveDerivedDataset}
                onAssignProject={handleAssignDatasetProject}
                onDeleteDataset={handleDeleteDataset}
                onGenerateDashboard={handleGenerateDashboard}
                onToast={pushToast}
              />
            )}

            {route === 'dashboards' && activeDashboard ? (
              activeDashboardDataset ? (
                <NexoraDashboardView
                  key={activeDashboard.id}
                  dataset={activeDashboardDataset}
                  dashboardTitle={activeDashboard.title}
                  cleaningApplied={activeDashboard.cleaningApplied}
                  dashboardTheme={activeDashboard.themeConfig ?? null}
                  defaultDashboardTheme={defaultDashboardTheme}
                  customCharts={activeDashboard.customCharts ?? []}
                  density={appPreferences.density}
                  onUpdateTheme={(next) => handleUpdateDashboardTheme(activeDashboard.id, next)}
                  onSaveDefaultTheme={handleSaveDefaultDashboardTheme}
                  onUpdateCustomCharts={(charts) =>
                    handleUpdateDashboardCharts(activeDashboard.id, charts)
                  }
                  onBackToList={() => setActiveDashboardId(null)}
                  onAskNexora={(dsId) => {
                    setAskDatasetId(dsId);
                    setRoute('ask');
                  }}
                  onToast={pushToast}
                />
              ) : (
                <div className="py-24 flex flex-col items-center gap-3 text-sm text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  Loading dashboard dataset…
                </div>
              )
            ) : route === 'dashboards' ? (
              <MyDashboardsView
                dashboards={dashboards}
                projects={projects}
                initialProjectFilter={dashboardProjectFilter}
                onOpenDashboard={(id) => {
                  setActiveDashboardId(id);
                  setRoute('dashboards');
                }}
                onRenameDashboard={handleRenameDashboard}
                onDuplicateDashboard={handleDuplicateDashboard}
                onDeleteDashboard={handleDeleteDashboard}
                onNavigate={handleNavigate}
              />
            ) : null}

            {route === 'ask' && (
              <AskNexoraView
                datasets={datasetSummaries}
                dashboards={dashboards}
                conversations={conversations}
                initialDatasetId={askDatasetId}
                loadFullDataset={loadFullDataset}
                onCreateConversation={handleCreateConversation}
                onDeleteConversation={handleDeleteConversation}
                onAddSuggestedChartToDashboard={handleAddSuggestedChart}
                onNavigate={handleNavigate}
                onToast={pushToast}
              />
            )}

            {route === 'profile' && profile && (
              <ProfileView
                profile={profile}
                appearance={appearance}
                projectCount={projects.length}
                datasetCount={datasetSummaries.length}
                dashboardCount={dashboards.length}
                conversationCount={conversations.length}
                onSaveProfile={handleSaveProfile}
                onChangeAppearance={handleChangeAppearance}
                onSignOut={() => void logOut()}
                onToast={pushToast}
              />
            )}

            {route === 'settings' && (
              <NexoraSettingsView
                appearance={appearance}
                defaultDashboardTheme={defaultDashboardTheme}
                appPreferences={appPreferences}
                onChangeAppearance={handleChangeAppearance}
                onUpdateDefaultTheme={handleSaveDefaultDashboardTheme}
                onUpdateAppPreferences={handleUpdateAppPreferences}
              />
            )}
          </>
        )}
      </NexoraShell>

      <ToastBar toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
