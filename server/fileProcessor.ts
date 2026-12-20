import JSZip from 'jszip';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { DataRow, RawDataset, UploadIssue } from '../src/types/nexora';

const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 60 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 120;
const MAX_ROWS_PER_DATASET = 25000;

const SUPPORTED_EXTENSIONS = new Set(['.csv', '.xlsx', '.xls']);

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1) return '';
  return name.slice(idx).toLowerCase();
}

function getBaseName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

function toDisplayDatasetName(fileName: string, sheetName?: string): string {
  const cleaned = getBaseName(fileName)
    .replace(/\.(csv|xlsx|xls)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const base = cleaned || 'Dataset';
  if (sheetName && !/^sheet\s*1$/i.test(sheetName.trim())) {
    return `${base} — ${sheetName.trim()}`;
  }
  return base;
}

function isUnsafeArchivePath(entryName: string): boolean {
  if (entryName.includes('\0')) return true;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return true;
  if (/^[A-Za-z]:/.test(entryName)) return true;
  const normalized = entryName.replace(/\\/g, '/');
  const segments = normalized.split('/');
  return segments.some((seg) => seg === '..');
}

function isSystemNoiseFile(entryName: string): boolean {
  const normalized = entryName.replace(/\\/g, '/');
  const base = getBaseName(normalized);
  if (normalized.startsWith('__MACOSX/') || normalized.includes('/__MACOSX/')) {
    return true;
  }
  if (base === '.DS_Store' || base === 'Thumbs.db' || base.startsWith('~$')) {
    return true;
  }
  return false;
}

/**
 * Inspect ZIP Central Directory / Local File Headers for general-purpose bit 0 (encrypted).
 */
function hasEncryptedZipEntries(buffer: Buffer): boolean {
  // Check local file header signature PK\x03\x04
  let offset = 0;
  let checked = 0;
  while (offset + 30 <= buffer.length && checked < 500) {
    const sig = buffer.readUInt32LE(offset);
    if (sig === 0x04034b50) {
      const gpFlag = buffer.readUInt16LE(offset + 6);
      if ((gpFlag & 0x0001) !== 0) {
        return true;
      }
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const next = offset + 30 + nameLen + extraLen + compressedSize;
      if (next <= offset) break;
      offset = next;
      checked += 1;
    } else if (sig === 0x02014b50) {
      // Central directory header
      if (offset + 46 > buffer.length) break;
      const gpFlag = buffer.readUInt16LE(offset + 8);
      if ((gpFlag & 0x0001) !== 0) {
        return true;
      }
      const nameLen = buffer.readUInt16LE(offset + 28);
      const extraLen = buffer.readUInt16LE(offset + 30);
      const commentLen = buffer.readUInt16LE(offset + 32);
      const next = offset + 46 + nameLen + extraLen + commentLen;
      if (next <= offset) break;
      offset = next;
      checked += 1;
    } else {
      const nextLocal = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), offset + 1);
      const nextCd = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), offset + 1);
      if (nextLocal === -1 && nextCd === -1) break;
      if (nextLocal === -1) offset = nextCd;
      else if (nextCd === -1) offset = nextLocal;
      else offset = Math.min(nextLocal, nextCd);
    }
  }
  return false;
}

function normalizeHeaderNames(rawHeaders: unknown[]): string[] {
  const counts = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const cleaned = String(raw ?? '')
      .replace(/^\uFEFF/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const base = cleaned || `Column ${idx + 1}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  });
}

function coerceCellValue(raw: unknown): string | number | boolean | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') return raw;

  const str = String(raw).trim();
  if (str === '' || str.toLowerCase() === 'null' || str.toLowerCase() === 'n/a' || str === 'NaN') {
    return null;
  }

  // Keep leading-zero identifiers like "00123" as strings
  if (/^0\d+$/.test(str)) {
    return str;
  }

  // Plain numeric strings
  const cleanNum = str.replace(/,/g, '');
  if (/^-?\d+(\.\d+)?$/.test(cleanNum)) {
    const num = Number(cleanNum);
    if (Number.isFinite(num)) return num;
  }

  // Currency strings like "$1,234.50" or "€980"
  if (/^[$€£₹]\s*-?[\d,]+(\.\d+)?$/.test(str) || /^-?[$€£₹]\s*[\d,]+(\.\d+)?$/.test(str)) {
    const num = Number(str.replace(/[$€£₹,\s]/g, ''));
    if (Number.isFinite(num)) return num;
  }

  return str;
}

function detectDelimiter(sampleLines: string[]): string {
  const candidates = [',', ';', '\t'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === delim && !inQuotes) count += 1;
      }
      return count;
    });
    const avg = counts.reduce((a, b) => a + b, 0) / Math.max(counts.length, 1);
    const consistent = counts.every((c) => c === counts[0]);
    const score = avg > 0 ? avg + (consistent ? 2 : 0) : 0;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

function looksLikeHeaderRow(firstRow: string[], secondRow?: string[]): boolean {
  if (!secondRow || secondRow.length === 0) return false;
  const nonEmptyFirst = firstRow.filter((c) => c.trim() !== '');
  if (nonEmptyFirst.length === 0) return false;

  const isDataValue = (val: string) => {
    const s = val.trim();
    if (!s) return false;
    const cleanNum = s.replace(/[$€£₹,\s]/g, '');
    if (/^-?\d+(\.\d+)?%?$/.test(cleanNum)) return true;
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) return true;
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(s)) return true;
    return false;
  };

  // If most cells in row 1 look like pure numbers/dates, treat file as headerless
  const dataCountFirst = nonEmptyFirst.filter(isDataValue).length;
  if (dataCountFirst / nonEmptyFirst.length >= 0.6) {
    return false;
  }

  // If row 1 has any text labels while row 2 has numeric/date values, row 1 is likely headers
  const hasUniqueLabels =
    new Set(nonEmptyFirst.map((c) => c.trim().toLowerCase())).size === nonEmptyFirst.length;
  return hasUniqueLabels;
}

function parseCsvBuffer(
  buffer: Buffer,
  relativePath: string,
  archiveName?: string,
  hasHeaderOption?: 'auto' | 'yes' | 'no',
): { datasets: RawDataset[]; issues: UploadIssue[] } {
  const fileName = getBaseName(relativePath);
  if (buffer.length === 0) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'This CSV file is empty (0 bytes).', severity: 'error' }],
    };
  }

  // Quick binary check (detect invalid/non-text file renamed to .csv)
  const sampleBytes = buffer.subarray(0, Math.min(buffer.length, 4096));
  const nullBytes = sampleBytes.filter((b) => b === 0).length;
  if (nullBytes > sampleBytes.length * 0.05) {
    return {
      datasets: [],
      issues: [
        {
          file: relativePath,
          reason: 'This file appears to be binary or corrupted rather than plain-text CSV.',
          severity: 'error',
        },
      ],
    };
  }

  // Strip UTF-8 BOM if present and normalize content
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'This CSV file contains no readable rows.', severity: 'error' }],
    };
  }

  const firstLines = text.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 6);
  const detectedDelimiter = detectDelimiter(firstLines);

  const parsed = Papa.parse<string[]>(text, {
    delimiter: detectedDelimiter,
    delimitersToGuess: [',', ';', '\t', '|'],
    header: false,
    skipEmptyLines: 'greedy',
    quoteChar: '"',
    escapeChar: '"',
  });

  const issues: UploadIssue[] = [];
  const criticalErrors = parsed.errors.filter(
    (e) => e.type === 'Quotes' || e.type === 'Delimiter',
  );
  if (criticalErrors.length > 0 && parsed.data.length === 0) {
    return {
      datasets: [],
      issues: [
        {
          file: relativePath,
          reason: `CSV parsing failed: ${criticalErrors[0].message}`,
          severity: 'error',
        },
      ],
    };
  }

  const rawRows = parsed.data.filter(
    (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''),
  );

  if (rawRows.length === 0) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'No valid data rows were found in this CSV.', severity: 'error' }],
    };
  }

  const maxCols = Math.max(...rawRows.slice(0, 200).map((r) => r.length));
  if (maxCols === 0) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'No columns could be detected in this CSV.', severity: 'error' }],
    };
  }

  const useHeader =
    hasHeaderOption === 'yes'
      ? true
      : hasHeaderOption === 'no'
        ? false
        : rawRows.length >= 2 && looksLikeHeaderRow(rawRows[0], rawRows[1]);

  const paddedHeader = useHeader
    ? Array.from({ length: maxCols }, (_, i) => rawRows[0][i] ?? '')
    : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);

  const columns = normalizeHeaderNames(paddedHeader);
  const startIdx = useHeader ? 1 : 0;
  const totalDataRows = rawRows.length - startIdx;

  if (totalDataRows === 0) {
    return {
      datasets: [],
      issues: [
        {
          file: relativePath,
          reason: 'CSV only contained a header row with no data records.',
          severity: 'error',
        },
      ],
    };
  }

  const dataLines = rawRows.slice(startIdx, startIdx + MAX_ROWS_PER_DATASET);
  const truncated = totalDataRows > MAX_ROWS_PER_DATASET;

  const rows: DataRow[] = dataLines.map((line) => {
    const obj: DataRow = {};
    for (let i = 0; i < columns.length; i += 1) {
      obj[columns[i]] = coerceCellValue(line[i] ?? null);
    }
    return obj;
  });

  if (!useHeader && hasHeaderOption !== 'no') {
    issues.push({
      file: relativePath,
      reason: 'No header row detected — generated Column 1..N automatically. You can override this when uploading.',
      severity: 'warning',
    });
  }

  if (parsed.errors.length > 0 && criticalErrors.length > 0) {
    issues.push({
      file: relativePath,
      reason: `Parsed with ${criticalErrors.length} formatting notice${criticalErrors.length === 1 ? '' : 's'} (e.g. row ${Number(criticalErrors[0].row ?? 0) + 1}: ${criticalErrors[0].message}).`,
      severity: 'warning',
    });
  }

  if (truncated) {
    issues.push({
      file: relativePath,
      reason: `Loaded the first ${MAX_ROWS_PER_DATASET.toLocaleString()} of ${totalDataRows.toLocaleString()} rows to keep analysis responsive.`,
      severity: 'warning',
    });
  }

  return {
    datasets: [
      {
        id: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: toDisplayDatasetName(fileName),
        fileName,
        relativePath,
        fileType: 'csv',
        archiveName,
        rowCount: rows.length,
        columnCount: columns.length,
        columns,
        rows,
        uploadedAt: new Date().toISOString(),
        sizeBytes: buffer.length,
      },
    ],
    issues,
  };
}

function parseExcelBuffer(
  buffer: Buffer,
  relativePath: string,
  archiveName?: string,
): { datasets: RawDataset[]; issues: UploadIssue[] } {
  const fileName = getBaseName(relativePath);
  const ext = getExtension(fileName) === '.xls' ? 'xls' : 'xlsx';

  if (buffer.length === 0) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'This Excel file is empty (0 bytes).', severity: 'error' }],
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      WTF: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isPassword = /password|encrypt/i.test(msg);
    return {
      datasets: [],
      issues: [
        {
          file: relativePath,
          reason: isPassword
            ? 'This Excel workbook is password-protected and cannot be inspected.'
            : 'This Excel file appears corrupted or invalid. Re-save as .xlsx and retry.',
          severity: 'error',
        },
      ],
    };
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return {
      datasets: [],
      issues: [{ file: relativePath, reason: 'No worksheets were found in this Excel file.', severity: 'error' }],
    };
  }

  const datasets: RawDataset[] = [];
  const issues: UploadIssue[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    });

    const nonEmpty = matrix.filter(
      (r) => Array.isArray(r) && r.some((cell) => cell !== null && String(cell).trim() !== ''),
    );

    if (nonEmpty.length === 0) {
      issues.push({
        file: `${relativePath} [${sheetName}]`,
        reason: 'Empty worksheet skipped.',
        severity: 'warning',
      });
      continue;
    }

    if (nonEmpty.length < 2) {
      issues.push({
        file: `${relativePath} [${sheetName}]`,
        reason: 'Worksheet only contained a header row with no data records.',
        severity: 'warning',
      });
      continue;
    }

    const headerRow = nonEmpty[0];
    const maxCols = Math.max(
      headerRow.length,
      ...nonEmpty.slice(1, 50).map((r) => r.length),
    );
    const paddedHeader = Array.from({ length: maxCols }, (_, i) => headerRow[i] ?? '');
    const columns = normalizeHeaderNames(paddedHeader);

    const dataSlice = nonEmpty.slice(1, MAX_ROWS_PER_DATASET + 1);
    const truncated = nonEmpty.length - 1 > MAX_ROWS_PER_DATASET;
    if (truncated) {
      issues.push({
        file: `${relativePath} [${sheetName}]`,
        reason: `Loaded the first ${MAX_ROWS_PER_DATASET.toLocaleString()} rows to keep analysis responsive.`,
        severity: 'warning',
      });
    }

    const rows: DataRow[] = dataSlice.map((line) => {
      const obj: DataRow = {};
      for (let i = 0; i < columns.length; i += 1) {
        obj[columns[i]] = coerceCellValue(line[i] ?? null);
      }
      return obj;
    });

    datasets.push({
      id: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: toDisplayDatasetName(fileName, workbook.SheetNames.length > 1 ? sheetName : undefined),
      fileName,
      relativePath,
      fileType: ext,
      sheetName,
      archiveName,
      rowCount: rows.length,
      columnCount: columns.length,
      columns,
      rows,
      uploadedAt: new Date().toISOString(),
      sizeBytes: buffer.length,
    });
  }

  return { datasets, issues };
}

export async function processUploadedFiles(
  files: { originalname: string; buffer: Buffer; size: number }[],
  options?: { hasHeader?: 'auto' | 'yes' | 'no' },
): Promise<{
  datasets: RawDataset[];
  ignoredFiles: { file: string; reason: string }[];
  issues: UploadIssue[];
}> {
  const datasets: RawDataset[] = [];
  const ignoredFiles: { file: string; reason: string }[] = [];
  const issues: UploadIssue[] = [];

  for (const file of files) {
    const safeName = getBaseName(file.originalname || 'upload');
    const ext = getExtension(safeName);

    if (file.size === 0 || file.buffer.length === 0) {
      issues.push({
        file: safeName,
        reason: 'The uploaded file is empty (0 bytes).',
        severity: 'error',
      });
      continue;
    }

    if (file.size > MAX_SINGLE_FILE_BYTES) {
      issues.push({
        file: safeName,
        reason: 'File exceeds the 25 MB upload limit.',
        severity: 'error',
      });
      continue;
    }

    if (ext === '.csv') {
      const res = parseCsvBuffer(file.buffer, safeName, undefined, options?.hasHeader);
      datasets.push(...res.datasets);
      issues.push(...res.issues);
      continue;
    }

    if (ext === '.xlsx' || ext === '.xls') {
      const res = parseExcelBuffer(file.buffer, safeName);
      datasets.push(...res.datasets);
      issues.push(...res.issues);
      continue;
    }

    if (ext === '.zip') {
      if (hasEncryptedZipEntries(file.buffer)) {
        issues.push({
          file: safeName,
          reason:
            'This ZIP archive contains password-protected or encrypted files. Remove password protection and re-upload.',
          severity: 'error',
        });
        continue;
      }

      let zip: JSZip;
      try {
        zip = await JSZip.loadAsync(file.buffer, { checkCRC32: true });
      } catch {
        issues.push({
          file: safeName,
          reason: 'This ZIP archive appears corrupted, truncated, or invalid.',
          severity: 'error',
        });
        continue;
      }

      const entries = Object.values(zip.files);
      if (entries.length === 0) {
        issues.push({
          file: safeName,
          reason: 'This ZIP archive contains no files.',
          severity: 'error',
        });
        continue;
      }

      if (entries.length > MAX_ZIP_ENTRIES) {
        issues.push({
          file: safeName,
          reason: `Archive contains ${entries.length} entries, exceeding the safety limit of ${MAX_ZIP_ENTRIES}. Split it into smaller archives.`,
          severity: 'error',
        });
        continue;
      }

      let totalExtractedBytes = 0;

      for (const entry of entries) {
        if (entry.dir) continue;
        const entryName = entry.name.replace(/\\/g, '/');

        if (isUnsafeArchivePath(entryName)) {
          issues.push({
            file: entryName,
            reason: 'Blocked unsafe path inside archive.',
            severity: 'error',
          });
          continue;
        }

        if (isSystemNoiseFile(entryName)) {
          continue;
        }

        const innerExt = getExtension(entryName);
        if (!SUPPORTED_EXTENSIONS.has(innerExt)) {
          ignoredFiles.push({
            file: entryName,
            reason: innerExt
              ? `Unsupported format (${innerExt}). Only CSV and Excel files are analysed.`
              : 'No supported file extension (.csv, .xlsx, .xls).',
          });
          continue;
        }

        let extracted: Buffer;
        try {
          extracted = await entry.async('nodebuffer');
        } catch {
          issues.push({
            file: entryName,
            reason: 'Could not decompress this file inside the ZIP (possibly corrupted or encrypted).',
            severity: 'error',
          });
          continue;
        }

        if (extracted.length > MAX_SINGLE_FILE_BYTES) {
          issues.push({
            file: entryName,
            reason: 'Extracted file exceeds the 25 MB safety limit.',
            severity: 'error',
          });
          continue;
        }

        totalExtractedBytes += extracted.length;
        if (totalExtractedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
          issues.push({
            file: safeName,
            reason:
              'Total extracted archive size exceeded the 60 MB safety limit. Remaining files were skipped.',
            severity: 'error',
          });
          break;
        }

        if (innerExt === '.csv') {
          const res = parseCsvBuffer(extracted, entryName, safeName, options?.hasHeader);
          datasets.push(...res.datasets);
          issues.push(...res.issues);
        } else {
          const res = parseExcelBuffer(extracted, entryName, safeName);
          datasets.push(...res.datasets);
          issues.push(...res.issues);
        }
      }

      continue;
    }

    ignoredFiles.push({
      file: safeName,
      reason: ext
        ? `Unsupported file type (${ext}). Upload CSV, Excel (.xlsx/.xls), or ZIP archives.`
        : 'Unsupported file without an extension.',
    });
  }

  return { datasets, ignoredFiles, issues };
}
