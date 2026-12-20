import * as XLSX from 'xlsx';
import type { DataRow, DatasetProfile, RawDataset } from '../types/nexora';

function escapeCsv(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(fileName: string, columns: string[], rows: DataRow[]): void {
  const lines = [
    columns.map(escapeCsv).join(','),
    ...rows.map((r) => columns.map((c) => escapeCsv(r[c])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportDashboardToExcel(
  dataset: RawDataset,
  profile: DatasetProfile,
  filteredRows: DataRow[],
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary Statistics
  const summaryData = profile.columns.map((col) => ({
    Column: col.name,
    Type: col.type,
    'Non-Null': col.nonNullCount,
    Missing: col.missingCount,
    'Missing %': Number(col.missingPct.toFixed(1)),
    Unique: col.uniqueCount,
    Sum: col.sum !== undefined ? Number(col.sum.toFixed(2)) : '',
    Mean: col.mean !== undefined ? Number(col.mean.toFixed(2)) : '',
    Median: col.median !== undefined ? Number(col.median.toFixed(2)) : '',
    Min: col.min !== undefined ? col.min : col.minDate ?? '',
    Max: col.max !== undefined ? col.max : col.maxDate ?? '',
    Outliers: col.outlierCount ?? '',
  }));
  const summarySheet = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Profile Summary');

  // Sheet 2: Filtered Data
  const dataSheet = XLSX.utils.json_to_sheet(filteredRows);
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Filtered Data');

  const safeName = dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  XLSX.writeFile(wb, `${safeName}_nexora_report.xlsx`);
}

export function printDashboardPdf(): void {
  window.print();
}
