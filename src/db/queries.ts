import { and, desc, eq, asc } from 'drizzle-orm';
import { db } from './index.ts';
import {
  conversations,
  dashboards,
  datasets,
  messages,
  projects,
  users,
} from './schema.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete that workspace action right now. Please try again.', {
    cause: error,
  });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  avatarUrl?: string,
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      if (existing[0].email !== email && email) {
        const updated = await db
          .update(users)
          .set({ email, updatedAt: new Date() })
          .where(eq(users.uid, uid))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: email || '',
        displayName: displayName || (email ? email.split('@')[0] : 'Analyst'),
        avatarUrl: avatarUrl || '',
        jobTitle: '',
        company: '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: email || '', updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: {
    displayName?: string;
    avatarUrl?: string;
    jobTitle?: string;
    company?: string;
    savedDashboardThemeJson?: string | null;
    appPreferencesJson?: string | null;
  },
) {
  try {
    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.displayName !== undefined) updates.displayName = patch.displayName;
    if (patch.avatarUrl !== undefined) updates.avatarUrl = patch.avatarUrl;
    if (patch.jobTitle !== undefined) updates.jobTitle = patch.jobTitle;
    if (patch.company !== undefined) updates.company = patch.company;
    if (patch.savedDashboardThemeJson !== undefined) {
      updates.savedDashboardThemeJson = patch.savedDashboardThemeJson;
    }
    if (patch.appPreferencesJson !== undefined) {
      updates.appPreferencesJson = patch.appPreferencesJson;
    }

    const result = await db
      .update(users)
      .set(updates)
      .where(eq(users.uid, uid))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    wrapDbError('updateUserProfile', error);
  }
}

// ---------- Projects ----------

export async function listProjectsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.updatedAt));
  } catch (error) {
    wrapDbError('listProjectsForUser', error);
  }
}

export async function createProject(userId: number, name: string, description: string) {
  try {
    const [row] = await db
      .insert(projects)
      .values({ userId, name, description })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createProject', error);
  }
}

export async function updateProject(
  userId: number,
  projectId: number,
  name: string,
  description: string,
) {
  try {
    const [row] = await db
      .update(projects)
      .set({ name, description, updatedAt: new Date() })
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateProject', error);
  }
}

export async function deleteProject(userId: number, projectId: number) {
  try {
    const deleted = await db
      .delete(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning({ id: projects.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteProject', error);
  }
}

// ---------- Datasets ----------

export async function listDatasetsForUser(userId: number) {
  try {
    return await db
      .select({
        id: datasets.id,
        clientKey: datasets.clientKey,
        projectId: datasets.projectId,
        name: datasets.name,
        fileName: datasets.fileName,
        relativePath: datasets.relativePath,
        fileType: datasets.fileType,
        sheetName: datasets.sheetName,
        archiveName: datasets.archiveName,
        rowCount: datasets.rowCount,
        columnCount: datasets.columnCount,
        columnsJson: datasets.columnsJson,
        sizeBytes: datasets.sizeBytes,
        isCleanedCopy: datasets.isCleanedCopy,
        parentDatasetKey: datasets.parentDatasetKey,
        sourceDatasetsJson: datasets.sourceDatasetsJson,
        uploadedAt: datasets.uploadedAt,
      })
      .from(datasets)
      .where(eq(datasets.userId, userId))
      .orderBy(desc(datasets.uploadedAt));
  } catch (error) {
    wrapDbError('listDatasetsForUser', error);
  }
}

export async function getDatasetById(userId: number, datasetId: number) {
  try {
    const [row] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getDatasetById', error);
  }
}

export async function getDatasetByClientKey(userId: number, clientKey: string) {
  try {
    const [row] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.clientKey, clientKey), eq(datasets.userId, userId)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getDatasetByClientKey', error);
  }
}

export async function saveDataset(
  userId: number,
  input: {
    clientKey: string;
    projectId: number | null;
    name: string;
    fileName: string;
    relativePath: string;
    fileType: string;
    sheetName?: string | null;
    archiveName?: string | null;
    rowCount: number;
    columnCount: number;
    columnsJson: string;
    rowsJson: string;
    sizeBytes: number;
    isCleanedCopy?: boolean;
    parentDatasetKey?: string | null;
    sourceDatasetsJson?: string | null;
  },
) {
  try {
    // Ensure referenced project belongs to user if provided
    let validProjectId: number | null = null;
    if (input.projectId !== null) {
      const [proj] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)))
        .limit(1);
      validProjectId = proj ? proj.id : null;
    }

    const [row] = await db
      .insert(datasets)
      .values({
        userId,
        projectId: validProjectId,
        clientKey: input.clientKey,
        name: input.name,
        fileName: input.fileName,
        relativePath: input.relativePath,
        fileType: input.fileType,
        sheetName: input.sheetName ?? null,
        archiveName: input.archiveName ?? null,
        rowCount: input.rowCount,
        columnCount: input.columnCount,
        columnsJson: input.columnsJson,
        rowsJson: input.rowsJson,
        sizeBytes: input.sizeBytes,
        isCleanedCopy: Boolean(input.isCleanedCopy),
        parentDatasetKey: input.parentDatasetKey ?? null,
        sourceDatasetsJson: input.sourceDatasetsJson ?? null,
      })
      .onConflictDoUpdate({
        target: datasets.clientKey,
        set: {
          name: input.name,
          projectId: validProjectId,
          rowsJson: input.rowsJson,
          columnsJson: input.columnsJson,
          rowCount: input.rowCount,
          columnCount: input.columnCount,
        },
        where: eq(datasets.userId, userId),
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('saveDataset', error);
  }
}

export async function assignDatasetProject(
  userId: number,
  datasetId: number,
  projectId: number | null,
) {
  try {
    let validProjectId: number | null = null;
    if (projectId !== null) {
      const [proj] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
        .limit(1);
      if (!proj) return null;
      validProjectId = proj.id;
    }
    const [row] = await db
      .update(datasets)
      .set({ projectId: validProjectId })
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .returning({ id: datasets.id, projectId: datasets.projectId });
    return row ?? null;
  } catch (error) {
    wrapDbError('assignDatasetProject', error);
  }
}

export async function deleteDataset(userId: number, datasetId: number) {
  try {
    const deleted = await db
      .delete(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .returning({ id: datasets.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteDataset', error);
  }
}

// ---------- Dashboards ----------

export async function listDashboardsForUser(userId: number) {
  try {
    return await db
      .select({
        id: dashboards.id,
        projectId: dashboards.projectId,
        datasetId: dashboards.datasetId,
        datasetClientKey: datasets.clientKey,
        originalDatasetKey: dashboards.originalDatasetKey,
        title: dashboards.title,
        domain: dashboards.domain,
        cleaningAppliedJson: dashboards.cleaningAppliedJson,
        isCleanedCopy: dashboards.isCleanedCopy,
        themeConfigJson: dashboards.themeConfigJson,
        customChartsJson: dashboards.customChartsJson,
        rowCount: dashboards.rowCount,
        columnCount: dashboards.columnCount,
        createdAt: dashboards.createdAt,
        updatedAt: dashboards.updatedAt,
      })
      .from(dashboards)
      .innerJoin(datasets, eq(dashboards.datasetId, datasets.id))
      .where(eq(dashboards.userId, userId))
      .orderBy(desc(dashboards.updatedAt));
  } catch (error) {
    wrapDbError('listDashboardsForUser', error);
  }
}

export async function createDashboard(
  userId: number,
  input: {
    projectId: number | null;
    datasetId: number;
    originalDatasetKey: string;
    title: string;
    domain: string;
    cleaningAppliedJson: string;
    isCleanedCopy: boolean;
    themeConfigJson?: string | null;
    customChartsJson?: string;
    rowCount: number;
    columnCount: number;
  },
) {
  try {
    const [ds] = await db
      .select({ id: datasets.id })
      .from(datasets)
      .where(and(eq(datasets.id, input.datasetId), eq(datasets.userId, userId)))
      .limit(1);
    if (!ds) return null;

    let validProjectId: number | null = null;
    if (input.projectId !== null) {
      const [proj] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)))
        .limit(1);
      validProjectId = proj ? proj.id : null;
    }

    const [row] = await db
      .insert(dashboards)
      .values({
        userId,
        projectId: validProjectId,
        datasetId: ds.id,
        originalDatasetKey: input.originalDatasetKey,
        title: input.title,
        domain: input.domain,
        cleaningAppliedJson: input.cleaningAppliedJson,
        isCleanedCopy: input.isCleanedCopy,
        themeConfigJson: input.themeConfigJson ?? null,
        customChartsJson: input.customChartsJson ?? '[]',
        rowCount: input.rowCount,
        columnCount: input.columnCount,
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createDashboard', error);
  }
}

export async function updateDashboard(
  userId: number,
  dashboardId: number,
  patch: {
    title?: string;
    projectId?: number | null;
    themeConfigJson?: string | null;
    customChartsJson?: string;
  },
) {
  try {
    const updates: Partial<typeof dashboards.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.themeConfigJson !== undefined) updates.themeConfigJson = patch.themeConfigJson;
    if (patch.customChartsJson !== undefined) updates.customChartsJson = patch.customChartsJson;
    if (patch.projectId !== undefined) {
      if (patch.projectId === null) {
        updates.projectId = null;
      } else {
        const [proj] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, patch.projectId), eq(projects.userId, userId)))
          .limit(1);
        updates.projectId = proj ? proj.id : null;
      }
    }

    const [row] = await db
      .update(dashboards)
      .set(updates)
      .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateDashboard', error);
  }
}

export async function duplicateDashboard(userId: number, dashboardId: number) {
  try {
    const [existing] = await db
      .select()
      .from(dashboards)
      .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, userId)))
      .limit(1);
    if (!existing) return null;

    const [copy] = await db
      .insert(dashboards)
      .values({
        userId,
        projectId: existing.projectId,
        datasetId: existing.datasetId,
        originalDatasetKey: existing.originalDatasetKey,
        title: `${existing.title} (Copy)`,
        domain: existing.domain,
        cleaningAppliedJson: existing.cleaningAppliedJson,
        isCleanedCopy: existing.isCleanedCopy,
        themeConfigJson: existing.themeConfigJson,
        customChartsJson: existing.customChartsJson,
        rowCount: existing.rowCount,
        columnCount: existing.columnCount,
      })
      .returning();
    return copy;
  } catch (error) {
    wrapDbError('duplicateDashboard', error);
  }
}

export async function deleteDashboard(userId: number, dashboardId: number) {
  try {
    const deleted = await db
      .delete(dashboards)
      .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, userId)))
      .returning({ id: dashboards.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteDashboard', error);
  }
}

// ---------- Conversations & Messages ----------

export async function listConversationsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.updatedAt));
  } catch (error) {
    wrapDbError('listConversationsForUser', error);
  }
}

export async function createConversation(
  userId: number,
  input: { title: string; datasetId: number | null; dashboardId: number | null },
) {
  try {
    let validDatasetId: number | null = null;
    if (input.datasetId !== null) {
      const [ds] = await db
        .select({ id: datasets.id })
        .from(datasets)
        .where(and(eq(datasets.id, input.datasetId), eq(datasets.userId, userId)))
        .limit(1);
      validDatasetId = ds ? ds.id : null;
    }

    let validDashboardId: number | null = null;
    if (input.dashboardId !== null) {
      const [dbRow] = await db
        .select({ id: dashboards.id })
        .from(dashboards)
        .where(and(eq(dashboards.id, input.dashboardId), eq(dashboards.userId, userId)))
        .limit(1);
      validDashboardId = dbRow ? dbRow.id : null;
    }

    const [row] = await db
      .insert(conversations)
      .values({
        userId,
        datasetId: validDatasetId,
        dashboardId: validDashboardId,
        title: input.title,
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createConversation', error);
  }
}

export async function renameConversation(userId: number, conversationId: number, title: string) {
  try {
    const [row] = await db
      .update(conversations)
      .set({ title, updatedAt: new Date() })
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('renameConversation', error);
  }
}

export async function deleteConversation(userId: number, conversationId: number) {
  try {
    const deleted = await db
      .delete(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .returning({ id: conversations.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteConversation', error);
  }
}

export async function listMessagesForConversation(userId: number, conversationId: number) {
  try {
    const [conv] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);
    if (!conv) return null;

    return await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), eq(messages.userId, userId)))
      .orderBy(asc(messages.createdAt), asc(messages.id));
  } catch (error) {
    wrapDbError('listMessagesForConversation', error);
  }
}

export async function appendMessage(
  userId: number,
  conversationId: number,
  role: 'user' | 'assistant' | 'error',
  content: string,
  structuredJson?: string | null,
) {
  try {
    const [conv] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);
    if (!conv) return null;

    const [row] = await db
      .insert(messages)
      .values({
        userId,
        conversationId,
        role,
        content,
        structuredJson: structuredJson ?? null,
      })
      .returning();

    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, conversationId));

    return row;
  } catch (error) {
    wrapDbError('appendMessage', error);
  }
}
