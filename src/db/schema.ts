import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  jobTitle: text('job_title').notNull().default(''),
  company: text('company').notNull().default(''),
  savedDashboardThemeJson: text('saved_dashboard_theme_json'),
  appPreferencesJson: text('app_preferences_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const datasets = pgTable('datasets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  clientKey: text('client_key').notNull().unique(),
  name: text('name').notNull(),
  fileName: text('file_name').notNull(),
  relativePath: text('relative_path').notNull(),
  fileType: text('file_type').notNull(),
  sheetName: text('sheet_name'),
  archiveName: text('archive_name'),
  rowCount: integer('row_count').notNull().default(0),
  columnCount: integer('column_count').notNull().default(0),
  columnsJson: text('columns_json').notNull(),
  rowsJson: text('rows_json').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  isCleanedCopy: boolean('is_cleaned_copy').notNull().default(false),
  parentDatasetKey: text('parent_dataset_key'),
  sourceDatasetsJson: text('source_datasets_json'),
  uploadedAt: timestamp('uploaded_at').defaultNow().notNull(),
});

export const dashboards = pgTable('dashboards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  originalDatasetKey: text('original_dataset_key').notNull(),
  title: text('title').notNull(),
  domain: text('domain').notNull().default('General'),
  cleaningAppliedJson: text('cleaning_applied_json').notNull().default('[]'),
  isCleanedCopy: boolean('is_cleaned_copy').notNull().default(false),
  themeConfigJson: text('theme_config_json'),
  customChartsJson: text('custom_charts_json').notNull().default('[]'),
  rowCount: integer('row_count').notNull().default(0),
  columnCount: integer('column_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  datasetId: integer('dataset_id').references(() => datasets.id, {
    onDelete: 'set null',
  }),
  dashboardId: integer('dashboard_id').references(() => dashboards.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull().default('New Analysis'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  structuredJson: text('structured_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  datasets: many(datasets),
  dashboards: many(dashboards),
  conversations: many(conversations),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, { fields: [projects.userId], references: [users.id] }),
  datasets: many(datasets),
  dashboards: many(dashboards),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  owner: one(users, { fields: [datasets.userId], references: [users.id] }),
  project: one(projects, { fields: [datasets.projectId], references: [projects.id] }),
  dashboards: many(dashboards),
}));

export const dashboardsRelations = relations(dashboards, ({ one }) => ({
  owner: one(users, { fields: [dashboards.userId], references: [users.id] }),
  project: one(projects, { fields: [dashboards.projectId], references: [projects.id] }),
  dataset: one(datasets, { fields: [dashboards.datasetId], references: [datasets.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  owner: one(users, { fields: [conversations.userId], references: [users.id] }),
  dataset: one(datasets, { fields: [conversations.datasetId], references: [datasets.id] }),
  dashboard: one(dashboards, { fields: [conversations.dashboardId], references: [dashboards.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  owner: one(users, { fields: [messages.userId], references: [users.id] }),
}));
