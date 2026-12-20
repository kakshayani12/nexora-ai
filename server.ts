import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { processUploadedFiles } from './server/fileProcessor.ts';
import { runAskNexora, type NexoraQueryContext } from './server/askNexora.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  appendMessage,
  assignDatasetProject,
  createConversation,
  createDashboard,
  createProject,
  deleteConversation,
  deleteDashboard,
  deleteDataset,
  deleteProject,
  duplicateDashboard,
  getDatasetByClientKey,
  getDatasetById,
  getOrCreateUser,
  listConversationsForUser,
  listDashboardsForUser,
  listDatasetsForUser,
  listMessagesForConversation,
  listProjectsForUser,
  renameConversation,
  saveDataset,
  updateDashboard,
  updateProject,
  updateUserProfile,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '20mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 10,
  },
});

function parseId(raw: unknown): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = (req.user!.name as string | undefined) ?? undefined;
  const picture = (req.user!.picture as string | undefined) ?? undefined;
  return getOrCreateUser(uid, email, name, picture);
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'nexora-analytics' });
});

// ---------- Profile & Preferences ----------

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    res.json({
      profile: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        jobTitle: user.jobTitle,
        company: user.company,
        savedDashboardTheme: user.savedDashboardThemeJson
          ? JSON.parse(user.savedDashboardThemeJson)
          : null,
        appPreferences: user.appPreferencesJson
          ? JSON.parse(user.appPreferencesJson)
          : null,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load profile.' });
  }
});

app.put('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = (req.body ?? {}) as Record<string, unknown>;

    const updated = await updateUserProfile(user.uid, {
      displayName: typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : undefined,
      avatarUrl: typeof body.avatarUrl === 'string' ? body.avatarUrl.trim().slice(0, 2000) : undefined,
      jobTitle: typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 80) : undefined,
      company: typeof body.company === 'string' ? body.company.trim().slice(0, 100) : undefined,
      savedDashboardThemeJson:
        body.savedDashboardTheme !== undefined
          ? body.savedDashboardTheme === null
            ? null
            : JSON.stringify(body.savedDashboardTheme)
          : undefined,
      appPreferencesJson:
        body.appPreferences !== undefined
          ? body.appPreferences === null
            ? null
            : JSON.stringify(body.appPreferences)
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    res.json({
      profile: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        avatarUrl: updated.avatarUrl,
        jobTitle: updated.jobTitle,
        company: updated.company,
        savedDashboardTheme: updated.savedDashboardThemeJson
          ? JSON.parse(updated.savedDashboardThemeJson)
          : null,
        appPreferences: updated.appPreferencesJson
          ? JSON.parse(updated.appPreferencesJson)
          : null,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update profile.' });
  }
});

// ---------- Projects ----------

app.get('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listProjectsForUser(user.id);
    res.json({ projects: items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load projects.' });
  }
});

app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
    if (!name) {
      res.status(400).json({ error: 'Please enter a project name.' });
      return;
    }
    const created = await createProject(user.id, name, description);
    res.status(201).json({ project: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create project.' });
  }
});

app.put('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
    if (!name) {
      res.status(400).json({ error: 'Please enter a project name.' });
      return;
    }
    const updated = await updateProject(user.id, id, name, description);
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ project: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update project.' });
  }
});

app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const ok = await deleteProject(user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete project.' });
  }
});

// ---------- Datasets ----------

app.get('/api/datasets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listDatasetsForUser(user.id);
    res.json({
      datasets: items.map((d) => ({
        dbId: d.id,
        id: d.clientKey,
        projectId: d.projectId,
        name: d.name,
        fileName: d.fileName,
        relativePath: d.relativePath,
        fileType: d.fileType,
        sheetName: d.sheetName ?? undefined,
        archiveName: d.archiveName ?? undefined,
        rowCount: d.rowCount,
        columnCount: d.columnCount,
        columns: JSON.parse(d.columnsJson),
        sizeBytes: d.sizeBytes,
        isCleanedCopy: d.isCleanedCopy,
        parentDatasetKey: d.parentDatasetKey ?? undefined,
        sourceDatasets: d.sourceDatasetsJson ? JSON.parse(d.sourceDatasetsJson) : undefined,
        uploadedAt: d.uploadedAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load datasets.' });
  }
});

app.get('/api/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    const row = id
      ? await getDatasetById(user.id, id)
      : await getDatasetByClientKey(user.id, String(req.params.id));
    if (!row) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json({
      dataset: {
        dbId: row.id,
        id: row.clientKey,
        projectId: row.projectId,
        name: row.name,
        fileName: row.fileName,
        relativePath: row.relativePath,
        fileType: row.fileType,
        sheetName: row.sheetName ?? undefined,
        archiveName: row.archiveName ?? undefined,
        rowCount: row.rowCount,
        columnCount: row.columnCount,
        columns: JSON.parse(row.columnsJson),
        rows: JSON.parse(row.rowsJson),
        sizeBytes: row.sizeBytes,
        isCleanedCopy: row.isCleanedCopy,
        parentDatasetKey: row.parentDatasetKey ?? undefined,
        sourceDatasets: row.sourceDatasetsJson ? JSON.parse(row.sourceDatasetsJson) : undefined,
        uploadedAt: row.uploadedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load dataset.' });
  }
});

app.post('/api/datasets/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const d = req.body?.dataset;
    if (!d || typeof d.id !== 'string' || !Array.isArray(d.columns) || !Array.isArray(d.rows)) {
      res.status(400).json({ error: 'Invalid dataset payload.' });
      return;
    }
    const maxRows = 12000;
    const boundedRows = d.rows.slice(0, maxRows);
    const saved = await saveDataset(user.id, {
      clientKey: d.id.slice(0, 140),
      projectId: parseId(req.body?.projectId),
      name: String(d.name ?? 'Untitled Dataset').slice(0, 140),
      fileName: String(d.fileName ?? 'data.csv').slice(0, 180),
      relativePath: String(d.relativePath ?? d.fileName ?? 'data.csv').slice(0, 260),
      fileType: String(d.fileType ?? 'csv').slice(0, 20),
      sheetName: typeof d.sheetName === 'string' ? d.sheetName.slice(0, 100) : null,
      archiveName: typeof d.archiveName === 'string' ? d.archiveName.slice(0, 180) : null,
      rowCount: boundedRows.length,
      columnCount: d.columns.length,
      columnsJson: JSON.stringify(d.columns),
      rowsJson: JSON.stringify(boundedRows),
      sizeBytes: Number.isFinite(d.sizeBytes) ? Number(d.sizeBytes) : 0,
      isCleanedCopy: Boolean(req.body?.isCleanedCopy),
      parentDatasetKey:
        typeof req.body?.parentDatasetKey === 'string'
          ? req.body.parentDatasetKey.slice(0, 140)
          : null,
      sourceDatasetsJson: Array.isArray(d.sourceDatasets)
        ? JSON.stringify(d.sourceDatasets)
        : null,
    });
    res.status(201).json({
      dataset: {
        dbId: saved.id,
        id: saved.clientKey,
        projectId: saved.projectId,
        rowCount: saved.rowCount,
        columnCount: saved.columnCount,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save dataset.' });
  }
});

app.put('/api/datasets/:id/project', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid dataset ID.' });
      return;
    }
    const projectId = req.body?.projectId === null ? null : parseId(req.body?.projectId);
    const updated = await assignDatasetProject(user.id, id, projectId);
    if (!updated) {
      res.status(404).json({ error: 'Dataset or project not found.' });
      return;
    }
    res.json({ updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to assign project.' });
  }
});

app.delete('/api/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid dataset ID.' });
      return;
    }
    const ok = await deleteDataset(user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete dataset.' });
  }
});

// ---------- File Upload (CSV / Excel / ZIP) ----------

app.post('/api/upload', requireAuth, (req: AuthRequest, res) => {
  upload.array('files', 10)(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg =
        uploadErr instanceof Error ? uploadErr.message : 'File upload rejected.';
      res.status(400).json({ error: msg });
      return;
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    if (uploadedFiles.length === 0) {
      res.status(400).json({ error: 'Please select at least one CSV, Excel, or ZIP file.' });
      return;
    }

    try {
      const user = await resolveUser(req);
      const projectId = parseId(req.body?.projectId);
      const rawHeaderFlag = String(req.body?.hasHeader ?? 'auto');
      const hasHeader: 'auto' | 'yes' | 'no' =
        rawHeaderFlag === 'yes' || rawHeaderFlag === 'no' ? rawHeaderFlag : 'auto';

      const result = await processUploadedFiles(
        uploadedFiles.map((f) => ({
          originalname: f.originalname,
          buffer: f.buffer,
          size: f.size,
        })),
        { hasHeader },
      );

      // Persist valid uploaded datasets privately for this user
      const persistedDatasets = [];
      const extraIssues = [...result.issues];
      const maxSavedRows = 20000;
      for (const ds of result.datasets) {
        const uniqueKey = `${user.id}-${ds.id}-${Math.random().toString(36).slice(2, 7)}`;
        const boundedRows = ds.rows.slice(0, maxSavedRows);
        if (ds.rows.length > maxSavedRows) {
          extraIssues.push({
            file: ds.relativePath,
            reason: `Stored the first ${maxSavedRows.toLocaleString()} of ${ds.rows.length.toLocaleString()} rows in your workspace.`,
            severity: 'warning',
          });
        }
        const saved = await saveDataset(user.id, {
          clientKey: uniqueKey,
          projectId,
          name: ds.name,
          fileName: ds.fileName,
          relativePath: ds.relativePath,
          fileType: ds.fileType,
          sheetName: ds.sheetName ?? null,
          archiveName: ds.archiveName ?? null,
          rowCount: boundedRows.length,
          columnCount: ds.columns.length,
          columnsJson: JSON.stringify(ds.columns),
          rowsJson: JSON.stringify(boundedRows),
          sizeBytes: ds.sizeBytes,
        });
        persistedDatasets.push({
          ...ds,
          id: saved.clientKey,
          dbId: saved.id,
          projectId: saved.projectId,
          rowCount: saved.rowCount,
          rows: boundedRows,
        });
      }

      res.json({
        datasets: persistedDatasets,
        ignoredFiles: result.ignoredFiles,
        issues: extraIssues,
        relationships: [],
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to process uploaded files.';
      res.status(500).json({ error: msg });
    }
  });
});

// ---------- Dashboards ----------

app.get('/api/dashboards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listDashboardsForUser(user.id);
    res.json({
      dashboards: items.map((d) => ({
        id: String(d.id),
        dbId: d.id,
        projectId: d.projectId,
        datasetDbId: d.datasetId,
        datasetId: d.datasetClientKey,
        originalDatasetId: d.originalDatasetKey,
        title: d.title,
        domain: d.domain,
        cleaningApplied: JSON.parse(d.cleaningAppliedJson),
        isCleanedCopy: d.isCleanedCopy,
        themeConfig: d.themeConfigJson ? JSON.parse(d.themeConfigJson) : null,
        customCharts: JSON.parse(d.customChartsJson),
        rowCount: d.rowCount,
        columnCount: d.columnCount,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load dashboards.' });
  }
});

app.post('/api/dashboards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body ?? {};
    const datasetId = parseId(body.datasetDbId);
    if (!datasetId) {
      res.status(400).json({ error: 'A saved dataset is required to create a dashboard.' });
      return;
    }
    const created = await createDashboard(user.id, {
      projectId: parseId(body.projectId),
      datasetId,
      originalDatasetKey: String(body.originalDatasetId ?? '').slice(0, 140),
      title: String(body.title ?? 'Untitled Dashboard').trim().slice(0, 120),
      domain: String(body.domain ?? 'General').slice(0, 40),
      cleaningAppliedJson: JSON.stringify(Array.isArray(body.cleaningApplied) ? body.cleaningApplied : []),
      isCleanedCopy: Boolean(body.isCleanedCopy),
      themeConfigJson: body.themeConfig ? JSON.stringify(body.themeConfig) : null,
      customChartsJson: JSON.stringify(Array.isArray(body.customCharts) ? body.customCharts : []),
      rowCount: Number.isFinite(body.rowCount) ? Number(body.rowCount) : 0,
      columnCount: Number.isFinite(body.columnCount) ? Number(body.columnCount) : 0,
    });
    if (!created) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.status(201).json({
      dashboard: {
        id: String(created.id),
        dbId: created.id,
        projectId: created.projectId,
        datasetDbId: created.datasetId,
        originalDatasetId: created.originalDatasetKey,
        title: created.title,
        domain: created.domain,
        cleaningApplied: JSON.parse(created.cleaningAppliedJson),
        isCleanedCopy: created.isCleanedCopy,
        themeConfig: created.themeConfigJson ? JSON.parse(created.themeConfigJson) : null,
        customCharts: JSON.parse(created.customChartsJson),
        rowCount: created.rowCount,
        columnCount: created.columnCount,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save dashboard.' });
  }
});

app.put('/api/dashboards/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid dashboard ID.' });
      return;
    }
    const body = req.body ?? {};
    const updated = await updateDashboard(user.id, id, {
      title: typeof body.title === 'string' ? body.title.trim().slice(0, 120) : undefined,
      projectId: body.projectId !== undefined ? (body.projectId === null ? null : parseId(body.projectId)) : undefined,
      themeConfigJson:
        body.themeConfig !== undefined
          ? body.themeConfig === null
            ? null
            : JSON.stringify(body.themeConfig)
          : undefined,
      customChartsJson: Array.isArray(body.customCharts)
        ? JSON.stringify(body.customCharts)
        : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Dashboard not found.' });
      return;
    }
    res.json({
      dashboard: {
        id: String(updated.id),
        dbId: updated.id,
        title: updated.title,
        projectId: updated.projectId,
        themeConfig: updated.themeConfigJson ? JSON.parse(updated.themeConfigJson) : null,
        customCharts: JSON.parse(updated.customChartsJson),
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update dashboard.' });
  }
});

app.post('/api/dashboards/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid dashboard ID.' });
      return;
    }
    const copy = await duplicateDashboard(user.id, id);
    if (!copy) {
      res.status(404).json({ error: 'Dashboard not found.' });
      return;
    }
    const ds = await getDatasetById(user.id, copy.datasetId);
    res.status(201).json({
      dashboard: {
        id: String(copy.id),
        dbId: copy.id,
        projectId: copy.projectId,
        datasetDbId: copy.datasetId,
        datasetId: ds?.clientKey ?? '',
        originalDatasetId: copy.originalDatasetKey,
        title: copy.title,
        domain: copy.domain,
        cleaningApplied: JSON.parse(copy.cleaningAppliedJson),
        isCleanedCopy: copy.isCleanedCopy,
        themeConfig: copy.themeConfigJson ? JSON.parse(copy.themeConfigJson) : null,
        customCharts: JSON.parse(copy.customChartsJson),
        rowCount: copy.rowCount,
        columnCount: copy.columnCount,
        createdAt: copy.createdAt,
        updatedAt: copy.updatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to duplicate dashboard.' });
  }
});

app.delete('/api/dashboards/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid dashboard ID.' });
      return;
    }
    const ok = await deleteDashboard(user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Dashboard not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete dashboard.' });
  }
});

// ---------- AI Conversations ----------

app.get('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listConversationsForUser(user.id);
    res.json({ conversations: items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load conversations.' });
  }
});

app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const created = await createConversation(user.id, {
      title: String(req.body?.title ?? 'New Analysis').trim().slice(0, 100),
      datasetId: parseId(req.body?.datasetDbId),
      dashboardId: parseId(req.body?.dashboardDbId),
    });
    res.status(201).json({ conversation: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create conversation.' });
  }
});

app.put('/api/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    if (!id || !title) {
      res.status(400).json({ error: 'Valid conversation ID and title are required.' });
      return;
    }
    const updated = await renameConversation(user.id, id, title);
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to rename conversation.' });
  }
});

app.delete('/api/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const ok = await deleteConversation(user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete conversation.' });
  }
});

app.get('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const items = await listMessagesForConversation(user.id, id);
    if (items === null) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({
      messages: items.map((m) => ({
        id: String(m.id),
        role: m.role,
        text: m.content,
        structured: m.structuredJson ? JSON.parse(m.structuredJson) : undefined,
        timestamp: new Date(m.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load messages.' });
  }
});

// ---------- Ask Nexora (Gemini AI Analyst) ----------

app.post('/api/ask-nexora', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Partial<NexoraQueryContext> & { conversationId?: number };
    if (!body || typeof body.question !== 'string' || body.question.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a question to analyse.' });
      return;
    }

    if (body.question.length > 1000) {
      res.status(400).json({ error: 'Question must be under 1,000 characters.' });
      return;
    }

    const question = body.question.trim();
    const convId = parseId(body.conversationId);
    if (convId) {
      await appendMessage(user.id, convId, 'user', question, null);
    }

    const result = await runAskNexora({
      datasetName: String(body.datasetName ?? 'Uploaded Dataset').slice(0, 120),
      domain: String(body.domain ?? 'General').slice(0, 40),
      rowCount: Number.isFinite(body.rowCount) ? Number(body.rowCount) : 0,
      columnCount: Number.isFinite(body.columnCount) ? Number(body.columnCount) : 0,
      columns: Array.isArray(body.columns) ? body.columns.slice(0, 50) : [],
      activeFiltersSummary: String(body.activeFiltersSummary ?? 'None').slice(0, 400),
      calculations: Array.isArray(body.calculations) ? body.calculations.slice(0, 28) : [],
      dimensionBreakdowns: Array.isArray(body.dimensionBreakdowns)
        ? body.dimensionBreakdowns.slice(0, 6)
        : [],
      timeSeries: Array.isArray(body.timeSeries) ? body.timeSeries.slice(0, 36) : [],
      correlations: Array.isArray(body.correlations) ? body.correlations.slice(0, 10) : [],
      dataQualityNotes: Array.isArray(body.dataQualityNotes)
        ? body.dataQualityNotes.slice(0, 10)
        : [],
      conversationHistory: Array.isArray(body.conversationHistory)
        ? body.conversationHistory.slice(-10)
        : [],
      question,
    });

    if (convId) {
      await appendMessage(user.id, convId, 'assistant', result.answer, JSON.stringify(result));
    }

    res.json(result);
  } catch (err) {
    const status = (err as Error & { status?: number })?.status;
    const rawMsg = err instanceof Error ? err.message : 'Unable to answer right now.';

    if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
      res.status(403).json({
        error: 'Please check your Gemini API key in Settings > Secrets and retry.',
      });
      return;
    }
    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
      res.status(429).json({
        error: 'AI quota limit reached. Please wait a moment or check your key in Settings > Secrets.',
      });
      return;
    }
    res.status(status && status >= 400 && status < 600 ? status : 500).json({
      error: rawMsg,
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Nexora server listening on http://localhost:${port}`);
  });
}

startServer();
