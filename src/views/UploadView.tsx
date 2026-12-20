import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileArchive,
  FileSpreadsheet,
  GitMerge,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type {
  DatasetSummary,
  ProjectRecord,
  RawDataset,
  RelationshipSuggestion,
  UploadIssue,
  UploadResponse,
} from '../types/nexora';
import {
  applyCleaningPlan,
  detectRelationships,
  mergeDatasets,
  profileDataset,
} from '../utils/nexoraEngine';
import { TEST_FILE_TEMPLATES } from '../utils/sampleTemplates';

interface UploadViewProps {
  datasetSummaries: DatasetSummary[];
  loadedDatasets: Record<string, RawDataset>;
  projects: ProjectRecord[];
  ignoredFiles: { file: string; reason: string }[];
  issues: UploadIssue[];
  loadFullDataset: (idOrDbId: string | number) => Promise<RawDataset | null>;
  onDatasetsAdded: (result: UploadResponse) => void;
  onSaveDerivedDataset: (
    dataset: RawDataset,
    options?: { projectId?: number | null; isCleanedCopy?: boolean; parentDatasetKey?: string },
  ) => Promise<RawDataset | null>;
  onAssignProject: (dbId: number, projectId: number | null) => Promise<void>;
  onDeleteDataset: (dbId: number, clientKey: string) => Promise<void>;
  onGenerateDashboard: (
    dataset: RawDataset,
    appliedCleaning: string[],
    originalDatasetId?: string,
    projectId?: number | null,
  ) => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function UploadView({
  datasetSummaries,
  loadedDatasets,
  projects,
  ignoredFiles,
  issues,
  loadFullDataset,
  onDatasetsAdded,
  onSaveDerivedDataset,
  onAssignProject,
  onDeleteDataset,
  onGenerateDashboard,
  onToast,
}: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProjectId, setUploadProjectId] = useState<number | 'none'>('none');
  const [headerMode, setHeaderMode] = useState<'auto' | 'yes' | 'no'>('auto');
  const [selectedId, setSelectedId] = useState<string | null>(datasetSummaries[0]?.id ?? null);
  const [loadingSelected, setLoadingSelected] = useState(false);
  const [selectedCleaningIds, setSelectedCleaningIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!selectedId && datasetSummaries[0]) {
      setSelectedId(datasetSummaries[0].id);
    } else if (selectedId && !datasetSummaries.some((d) => d.id === selectedId)) {
      setSelectedId(datasetSummaries[0]?.id ?? null);
    }
  }, [datasetSummaries, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    if (loadedDatasets[selectedId]) return;
    const summary = datasetSummaries.find((s) => s.id === selectedId);
    if (!summary) return;
    setLoadingSelected(true);
    void loadFullDataset(summary.dbId).finally(() => setLoadingSelected(false));
  }, [selectedId, loadedDatasets, datasetSummaries, loadFullDataset]);

  const activeDataset = selectedId ? loadedDatasets[selectedId] ?? null : null;

  const activeProfile = useMemo(
    () => (activeDataset ? profileDataset(activeDataset) : null),
    [activeDataset],
  );

  const loadedList = useMemo(
    () =>
      datasetSummaries
        .map((s) => loadedDatasets[s.id])
        .filter((d): d is RawDataset => Boolean(d)),
    [datasetSummaries, loadedDatasets],
  );

  const relationships: RelationshipSuggestion[] = useMemo(
    () => detectRelationships(loadedList),
    [loadedList],
  );

  const uploadFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setUploadError(null);

    const allowedExts = ['.csv', '.xlsx', '.xls', '.zip'];
    const maxBytes = 25 * 1024 * 1024;
    if (fileList.length > 10) {
      const msg = 'You can upload up to 10 files at once.';
      setUploadError(msg);
      onToast(msg, 'error');
      return;
    }

    const validFiles: File[] = [];
    const clientRejected: string[] = [];
    for (const file of fileList) {
      const lower = file.name.toLowerCase();
      const hasValidExt = allowedExts.some((ext) => lower.endsWith(ext));
      if (!hasValidExt) {
        clientRejected.push(`${file.name}: unsupported format (use .csv, .xlsx, .xls, or .zip).`);
        continue;
      }
      if (file.size === 0) {
        clientRejected.push(`${file.name}: file is empty (0 bytes).`);
        continue;
      }
      if (file.size > maxBytes) {
        clientRejected.push(`${file.name}: exceeds the 25 MB limit.`);
        continue;
      }
      validFiles.push(file);
    }

    if (clientRejected.length > 0 && validFiles.length === 0) {
      const msg = clientRejected.join(' ');
      setUploadError(msg);
      onToast('No supported files could be uploaded.', 'error');
      return;
    }

    setUploading(true);
    setUploadPct(0);
    setUploadStatus(`Preparing ${validFiles.length} file${validFiles.length === 1 ? '' : 's'}…`);

    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Please sign in to upload files.');
      }
      const token = await user.getIdToken();

      const formData = new FormData();
      validFiles.forEach((f) => formData.append('files', f));
      formData.append('hasHeader', headerMode);
      if (uploadProjectId !== 'none') {
        formData.append('projectId', String(uploadProjectId));
      }

      const payload = await new Promise<UploadResponse & { error?: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/upload');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(95, Math.round((event.loaded / event.total) * 100));
            setUploadPct(pct);
            setUploadStatus(`Uploading… ${pct}%`);
          }
        };

        xhr.upload.onload = () => {
          setUploadPct(96);
          setUploadStatus('Parsing rows, detecting columns & saving to workspace…');
        };

        xhr.onerror = () => reject(new Error('Network error while uploading files.'));
        xhr.ontimeout = () => reject(new Error('Upload timed out. Please try a smaller file.'));
        xhr.timeout = 120000;

        xhr.onload = () => {
          let parsed: (UploadResponse & { error?: string }) | null = null;
          try {
            parsed = JSON.parse(xhr.responseText || '{}') as UploadResponse & { error?: string };
          } catch {
            parsed = null;
          }
          if (xhr.status >= 200 && xhr.status < 300 && parsed) {
            setUploadPct(100);
            resolve(parsed);
          } else {
            reject(
              new Error(
                parsed?.error || `Upload failed (HTTP ${xhr.status}). Please check your file and try again.`,
              ),
            );
          }
        };

        xhr.send(formData);
      });

      const mergedIssues: UploadIssue[] = [
        ...clientRejected.map((reason) => ({
          file: reason.split(':')[0] || 'file',
          reason: reason.split(':').slice(1).join(':').trim(),
          severity: 'error' as const,
        })),
        ...(payload.issues ?? []),
      ];

      onDatasetsAdded({
        datasets: payload.datasets,
        ignoredFiles: payload.ignoredFiles ?? [],
        issues: mergedIssues,
        relationships: payload.relationships ?? [],
      });

      if (payload.datasets.length > 0) {
        setSelectedId(payload.datasets[0].id);
        setSelectedCleaningIds([]);
        onToast(
          `Saved ${payload.datasets.length} dataset${payload.datasets.length === 1 ? '' : 's'} to your workspace.`,
          'success',
        );
      } else {
        const firstIssue = mergedIssues[0]?.reason;
        const msg = firstIssue
          ? `No valid datasets could be loaded: ${firstIssue}`
          : 'No valid datasets could be loaded from the selected file(s).';
        setUploadError(msg);
        onToast('No valid datasets could be loaded. Review the notes below.', 'error');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to upload files.';
      setUploadError(message);
      onToast(message, 'error');
    } finally {
      setUploading(false);
      setUploadPct(0);
      setUploadStatus('');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void uploadFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void uploadFiles(Array.from(e.target.files ?? []));
    e.target.value = '';
  };

  const handleLoadTestFile = (templateId: string) => {
    const tpl = TEST_FILE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const blob = new Blob([tpl.csv], { type: 'text/csv' });
    const file = new File([blob], tpl.fileName, { type: 'text/csv' });
    void uploadFiles([file]);
  };

  const handleMergeRelationship = async (rel: RelationshipSuggestion) => {
    const left = loadedDatasets[rel.leftDatasetId];
    const right = loadedDatasets[rel.rightDatasetId];
    if (!left || !right) return;
    const merged = mergeDatasets(left, right, rel.leftColumn, rel.rightColumn);
    const saved = await onSaveDerivedDataset(merged, {
      projectId: left.projectId ?? null,
    });
    if (saved) {
      setSelectedId(saved.id);
      onToast(`Combined "${left.name}" and "${right.name}".`, 'success');
    }
  };

  const handleApplyAndGenerate = async () => {
    if (!activeDataset || !activeProfile || generating) return;
    setGenerating(true);
    try {
      if (selectedCleaningIds.length > 0) {
        const { cleaned, appliedLabels } = applyCleaningPlan(
          activeDataset,
          activeProfile,
          selectedCleaningIds,
        );
        const savedClean = await onSaveDerivedDataset(cleaned, {
          projectId: activeDataset.projectId ?? null,
          isCleanedCopy: true,
          parentDatasetKey: activeDataset.id,
        });
        if (savedClean) {
          await onGenerateDashboard(
            savedClean,
            appliedLabels,
            activeDataset.id,
            savedClean.projectId ?? null,
          );
          setSelectedCleaningIds([]);
        }
      } else {
        await onGenerateDashboard(
          activeDataset,
          [],
          activeDataset.id,
          activeDataset.projectId ?? null,
        );
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Upload New Data
            </h2>
            <p className="text-xs text-slate-500">
              CSV, Excel (.xlsx, .xls), or ZIP archives with multiple files &amp; nested folders. Originals are always preserved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">CSV headers:</span>
              <select
                value={headerMode}
                onChange={(e) => setHeaderMode(e.target.value as 'auto' | 'yes' | 'no')}
                className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800"
              >
                <option value="auto">Auto-detect</option>
                <option value="yes">Has headers</option>
                <option value="no">No headers</option>
              </select>
            </div>
            {projects.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Assign to project:</span>
                <select
                  value={uploadProjectId === 'none' ? 'none' : String(uploadProjectId)}
                  onChange={(e) =>
                    setUploadProjectId(e.target.value === 'none' ? 'none' : Number(e.target.value))
                  }
                  className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800"
                >
                  <option value="none">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`rounded-xl border-2 border-dashed p-9 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 bg-slate-50/50 hover:border-blue-400'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".csv,.xlsx,.xls,.zip,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip"
            onChange={handleInputChange}
            className="sr-only"
          />
          {uploading ? (
            <div className="flex flex-col items-center gap-3 py-2 max-w-sm mx-auto">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <p className="text-sm font-medium text-slate-900">
                {uploadStatus || 'Processing your files…'}
              </p>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${Math.max(8, uploadPct)}%` }}
                />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {uploadPct}%
              </span>
            </div>
          ) : (
            <>
              <div className="mx-auto w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-3">
                <Upload className="w-5 h-5 text-blue-600" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Drop CSV, Excel, or ZIP files here — or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Up to 25 MB per file · Up to 10 files at once
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
          <span>Try optional sample CSVs:</span>
          {TEST_FILE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={uploading}
              onClick={() => handleLoadTestFile(tpl.id)}
              className="font-medium text-blue-600 hover:underline cursor-pointer disabled:opacity-50"
            >
              {tpl.name}
            </button>
          ))}
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {(issues.length > 0 || ignoredFiles.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            File Processing Notes
          </h3>
          {issues.map((issue, idx) => (
            <div
              key={`${issue.file}-${idx}`}
              className={`text-xs flex items-start gap-2 ${
                issue.severity === 'error' ? 'text-rose-700' : 'text-amber-700'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                <span className="font-mono font-medium">{issue.file}</span> — {issue.reason}
              </span>
            </div>
          ))}
          {ignoredFiles.map((ignored, idx) => (
            <div key={`${ignored.file}-${idx}`} className="text-xs text-slate-500">
              Ignored <span className="font-mono">{ignored.file}</span> — {ignored.reason}
            </div>
          ))}
        </div>
      )}

      {/* Saved Datasets Grid */}
      {datasetSummaries.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Your Saved Datasets ({datasetSummaries.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {datasetSummaries.map((ds) => {
              const selected = selectedId === ds.id;
              return (
                <div
                  key={ds.id}
                  onClick={() => {
                    setSelectedId(ds.id);
                    setSelectedCleaningIds([]);
                  }}
                  className={`p-5 rounded-xl border transition-colors cursor-pointer bg-white ${
                    selected
                      ? 'border-blue-500 ring-1 ring-inset ring-blue-500/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                      {ds.archiveName ? (
                        <FileArchive className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="font-mono uppercase">{ds.fileType}</span>
                      {ds.sheetName && <span className="truncate">· {ds.sheetName}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteDataset(ds.dbId, ds.id);
                      }}
                      aria-label={`Delete ${ds.name}`}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 font-display text-sm font-semibold text-slate-900 truncate">
                    {ds.name}
                  </div>
                  {ds.isCleanedCopy && (
                    <span className="inline-block mt-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      Cleaned copy
                    </span>
                  )}

                  {projects.length > 0 && (
                    <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={ds.projectId ? String(ds.projectId) : 'none'}
                        onChange={(e) =>
                          void onAssignProject(
                            ds.dbId,
                            e.target.value === 'none' ? null : Number(e.target.value),
                          )
                        }
                        className="h-7 px-2 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-600 w-full"
                      >
                        <option value="none">No project assigned</option>
                        {projects.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            Project: {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                    <span>{ds.rowCount.toLocaleString()} rows</span>
                    <span>{ds.columnCount} columns</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Multi-Dataset Relationship Suggestions */}
      {relationships.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-blue-600" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Suggested Relationships Between Datasets
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {relationships.map((rel) => (
              <div
                key={rel.id}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-sm text-slate-700">
                  <span className="font-semibold text-slate-900">{rel.leftDatasetName}</span> (
                  <span className="font-mono text-xs">{rel.leftColumn}</span>) →{' '}
                  <span className="font-semibold text-slate-900">{rel.rightDatasetName}</span> (
                  <span className="font-mono text-xs">{rel.rightColumn}</span>)
                  <div className="text-xs text-slate-500 mt-0.5">
                    {rel.cardinality} · {rel.matchCount.toLocaleString()} matching keys ({rel.overlapPct}% overlap)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMergeRelationship(rel)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Combine datasets
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Dataset Automatic Analysis & Cleaning */}
      {loadingSelected && (
        <div className="bg-white border border-slate-200 rounded-xl py-14 text-center text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600 mx-auto mb-2" />
          Loading dataset preview…
        </div>
      )}

      {!loadingSelected && activeDataset && activeProfile && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-blue-600">
                {activeProfile.domain} analysis detected
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                {activeDataset.name}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {activeProfile.domainReason} · {activeProfile.rowCount.toLocaleString()} rows · {activeProfile.completenessPct.toFixed(1)}% complete · {activeProfile.duplicateRowCount} duplicates
              </p>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={() => void handleApplyAndGenerate()}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {selectedCleaningIds.length > 0
                ? `Clean (${selectedCleaningIds.length}) & Generate Dashboard`
                : 'Generate Dashboard'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {activeProfile.cleaningSuggestions.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-slate-900">
                  Suggested Data Cleaning (optional — creates a cleaned copy)
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {activeProfile.cleaningSuggestions.map((item) => {
                    const checked = selectedCleaningIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className="flex items-start gap-3 p-3.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedCleaningIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : [...prev, item.id],
                            )
                          }
                          className="mt-0.5 w-4 h-4 rounded accent-blue-600"
                        />
                        <div className="text-xs">
                          <div className="font-semibold text-slate-900">{item.title}</div>
                          <div className="text-slate-500 mt-0.5">{item.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                No major formatting, duplicate, or missing-value issues detected.
              </div>
            )}

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">
                Column Summary
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Column</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Missing</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Unique</th>
                      <th className="py-2.5 px-3 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeProfile.columns.map((col) => (
                      <tr key={col.name}>
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-900">{col.name}</td>
                        <td className="py-2.5 px-3 font-mono text-blue-600">{col.type}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                            col.missingCount > 0 ? 'text-amber-600 font-medium' : 'text-slate-500'
                          }`}
                        >
                          {col.missingCount} ({col.missingPct.toFixed(0)}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono tabular-nums">
                          {col.mean !== undefined
                            ? `avg ${col.mean.toFixed(1)} · min ${col.min} · max ${col.max}`
                            : col.minDate
                              ? `${col.minDate} → ${col.maxDate}`
                              : col.sampleValues.slice(0, 2).join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">
                Preview (first 8 rows)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      {activeDataset.columns.map((c) => (
                        <th key={c} className="py-2.5 px-3 font-mono whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeDataset.rows.slice(0, 8).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {activeDataset.columns.map((c) => (
                          <td key={c} className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {row[c] === null || row[c] === undefined ? '—' : String(row[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
