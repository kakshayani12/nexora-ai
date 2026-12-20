import type {
  CleaningSuggestion,
  ColumnProfile,
  ColumnSemanticType,
  CorrelationPair,
  DataRow,
  DatasetDomain,
  DatasetProfile,
  PrioritisedInsight,
  RawDataset,
  RelationshipSuggestion,
} from '../types/nexora';

export function isValidDateString(val: string): boolean {
  const s = val.trim();
  if (s.length < 6 || s.length > 32) return false;
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) return !Number.isNaN(Date.parse(s));
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(s)) return !Number.isNaN(Date.parse(s));
  if (/^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}$/.test(s)) return !Number.isNaN(Date.parse(s));
  if (/^\d{4}[-/]\d{2}$/.test(s)) return true;
  if (/^[A-Za-z]{3}\s+\d{4}$/.test(s)) return true;
  return false;
}

export function normalizeDateKey(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function getMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function getQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function pearsonR(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return 0;
  return num / Math.sqrt(denX * denY);
}

function classifyColumnType(
  colName: string,
  values: (string | number | boolean | null)[],
): ColumnSemanticType {
  const nonNull = values.filter((v) => v !== null && String(v).trim() !== '');
  if (nonNull.length === 0) return 'text';

  const lower = colName.toLowerCase();
  const uniqueSet = new Set(nonNull.map((v) => String(v).trim().toLowerCase()));
  const uniqueRatio = uniqueSet.size / nonNull.length;

  // Boolean check
  const boolValues = new Set(['true', 'false', 'yes', 'no', '0', '1']);
  if (
    nonNull.every((v) => typeof v === 'boolean' || boolValues.has(String(v).toLowerCase().trim())) &&
    uniqueSet.size <= 2 &&
    !/(id|year|count|qty|quantity|amount|price|cost|score)/.test(lower)
  ) {
    return 'boolean';
  }

  // Date check
  const dateMatches = nonNull.filter((v) => typeof v === 'string' && isValidDateString(v)).length;
  if (
    dateMatches >= nonNull.length * 0.75 ||
    (/(date|month|period|timestamp|created|updated|time)/.test(lower) && dateMatches >= nonNull.length * 0.4)
  ) {
    return 'date';
  }

  // Numeric check
  const numericCount = nonNull.filter((v) => typeof v === 'number' && Number.isFinite(v)).length;
  if (numericCount >= nonNull.length * 0.8) {
    // Check if likely identifier
    if (/(^id$|_id$|\bid\b|uuid|order_no|invoice_no|zip|postal|phone|code)/.test(lower) && uniqueRatio > 0.7) {
      return 'id';
    }
    if (/(revenue|sales|amount|price|cost|expense|profit|income|budget|actual|spend|ltv|value|salary|fee|payment|subtotal|total|mrr|arr|cpc|cpa|aov|discount_usd|cash)/.test(lower)) {
      return 'currency';
    }
    if (/(pct|percent|rate|margin|ctr|cvr|churn|retention|ratio|roi|roas|share|growth|variance_pct)/.test(lower)) {
      return 'percentage';
    }
    return 'number';
  }

  // ID strings
  if (/(^id$|_id$|\bid\b|sku|uuid|code|email|phone|order_number|invoice)/.test(lower) && uniqueRatio > 0.65) {
    return 'id';
  }

  // Categorical vs free text
  const avgLen =
    nonNull.slice(0, 100).reduce<number>((acc, v) => acc + String(v).length, 0) /
    Math.min(nonNull.length, 100);

  if ((uniqueSet.size <= 40 || uniqueRatio <= 0.35) && avgLen < 42) {
    return 'category';
  }
  return 'text';
}

function detectDomain(
  columns: ColumnProfile[],
): { domain: DatasetDomain; confidence: 'high' | 'medium' | 'adaptive'; reason: string } {
  const joined = columns.map((c) => c.name.toLowerCase()).join(' ');
  const scores: Record<Exclude<DatasetDomain, 'General'>, { score: number; hits: string[] }> = {
    Sales: { score: 0, hits: [] },
    Marketing: { score: 0, hits: [] },
    Customer: { score: 0, hits: [] },
    Inventory: { score: 0, hits: [] },
    Finance: { score: 0, hits: [] },
  };

  const rules: { domain: Exclude<DatasetDomain, 'General'>; keywords: string[] }[] = [
    {
      domain: 'Sales',
      keywords: ['sales', 'revenue', 'order', 'product', 'quantity', 'qty', 'profit', 'discount', 'region', 'rep', 'subtotal', 'unit_price', 'deal', 'booking', 'aov'],
    },
    {
      domain: 'Marketing',
      keywords: ['campaign', 'channel', 'spend', 'ad_spend', 'impression', 'click', 'conversion', 'ctr', 'cpc', 'cpa', 'roas', 'lead', 'sql', 'funnel', 'attribution', 'source'],
    },
    {
      domain: 'Customer',
      keywords: ['customer', 'churn', 'retention', 'ltv', 'tenure', 'nps', 'satisfaction', 'csat', 'signup', 'cohort', 'subscription', 'tier', 'active_users', 'account'],
    },
    {
      domain: 'Inventory',
      keywords: ['sku', 'inventory', 'stock', 'warehouse', 'reorder', 'supplier', 'on_hand', 'lead_time', 'safety_stock', 'unit_cost', 'bin', 'shipment', 'backorder'],
    },
    {
      domain: 'Finance',
      keywords: ['budget', 'actual', 'variance', 'expense', 'opex', 'capex', 'ebitda', 'ledger', 'gl_account', 'cashflow', 'cash_flow', 'fiscal', 'department', 'net_income', 'gross_margin', 'balance'],
    },
  ];

  for (const rule of rules) {
    for (const kw of rule.keywords) {
      if (joined.includes(kw)) {
        scores[rule.domain].score += 1;
        scores[rule.domain].hits.push(kw);
      }
    }
  }

  let best: Exclude<DatasetDomain, 'General'> = 'Sales';
  let bestScore = 0;
  for (const d of Object.keys(scores) as Exclude<DatasetDomain, 'General'>[]) {
    if (scores[d].score > bestScore) {
      bestScore = scores[d].score;
      best = d;
    }
  }

  if (bestScore >= 3) {
    return {
      domain: best,
      confidence: 'high',
      reason: `Matched ${best.toLowerCase()} indicators (${scores[best].hits.slice(0, 4).join(', ')}).`,
    };
  }
  if (bestScore >= 2) {
    return {
      domain: best,
      confidence: 'medium',
      reason: `Detected ${best.toLowerCase()} columns (${scores[best].hits.slice(0, 3).join(', ')}).`,
    };
  }
  return {
    domain: 'General',
    confidence: 'adaptive',
    reason: 'Built dynamically from detected numeric, date, and categorical columns.',
  };
}

function pickColumn(cols: string[], patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const found = cols.find((c) => pattern.test(c.toLowerCase()));
    if (found) return found;
  }
  return null;
}

export function profileDataset(dataset: RawDataset): DatasetProfile {
  const { rows, columns } = dataset;
  const rowCount = rows.length;
  const columnCount = columns.length;

  // Duplicate row detection
  const seenRowKeys = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const key = columns.map((c) => String(row[c] ?? '')).join('\x1f');
    if (seenRowKeys.has(key)) duplicateRowCount += 1;
    else seenRowKeys.add(key);
  }

  let totalMissingCells = 0;
  const columnProfiles: ColumnProfile[] = [];
  const cleaningSuggestions: CleaningSuggestion[] = [];

  for (const col of columns) {
    const values = rows.map((r) => r[col] ?? null);
    const nonNull = values.filter((v) => v !== null && String(v).trim() !== '');
    const missingCount = rowCount - nonNull.length;
    totalMissingCells += missingCount;

    const type = classifyColumnType(col, values);
    const uniqueSet = new Set(nonNull.map((v) => String(v).trim()));
    const sampleValues = Array.from(uniqueSet).slice(0, 4);

    const profile: ColumnProfile = {
      name: col,
      type,
      nonNullCount: nonNull.length,
      missingCount,
      missingPct: rowCount > 0 ? (missingCount / rowCount) * 100 : 0,
      uniqueCount: uniqueSet.size,
      sampleValues,
    };

    if (type === 'number' || type === 'currency' || type === 'percentage') {
      const nums = nonNull
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
        .sort((a, b) => a - b);

      if (nums.length > 0) {
        const sum = nums.reduce((a, b) => a + b, 0);
        const mean = sum / nums.length;
        const median = getMedian(nums);
        const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
        const stdDev = Math.sqrt(variance);
        const q1 = getQuantile(nums, 0.25);
        const q3 = getQuantile(nums, 0.75);
        const iqr = q3 - q1;
        const lowerFence = q1 - 1.5 * iqr;
        const upperFence = q3 + 1.5 * iqr;
        const outlierCount =
          iqr > 0 ? nums.filter((n) => n < lowerFence || n > upperFence).length : 0;

        profile.sum = sum;
        profile.mean = mean;
        profile.median = median;
        profile.min = nums[0];
        profile.max = nums[nums.length - 1];
        profile.stdDev = stdDev;
        profile.q1 = q1;
        profile.q3 = q3;
        profile.outlierCount = outlierCount;

        if (missingCount > 0) {
          cleaningSuggestions.push({
            id: `impute-${col}`,
            kind: 'impute_median',
            column: col,
            title: `Fill missing "${col}" with median`,
            description: `Replace ${missingCount.toLocaleString()} empty cell${missingCount === 1 ? '' : 's'} with median value ${median.toFixed(2)}.`,
            affectedCount: missingCount,
          });
        }

        if (outlierCount > 0 && iqr > 0) {
          cleaningSuggestions.push({
            id: `cap-${col}`,
            kind: 'cap_outliers',
            column: col,
            title: `Cap extreme outliers in "${col}"`,
            description: `${outlierCount.toLocaleString()} value${outlierCount === 1 ? '' : 's'} sit outside the IQR range (${lowerFence.toFixed(1)} to ${upperFence.toFixed(1)}).`,
            affectedCount: outlierCount,
          });
        }
      }
    }

    if (type === 'date') {
      const normalized = nonNull
        .map((v) => normalizeDateKey(v))
        .filter((d): d is string => d !== null)
        .sort();
      if (normalized.length > 0) {
        profile.minDate = normalized[0];
        profile.maxDate = normalized[normalized.length - 1];
      }
    }

    if (type === 'category' || type === 'text' || type === 'boolean') {
      const freq = new Map<string, number>();
      const caseGroups = new Map<string, Set<string>>();

      for (const v of nonNull) {
        const raw = String(v);
        const trimmed = raw.trim();
        freq.set(trimmed, (freq.get(trimmed) ?? 0) + 1);

        const normKey = trimmed.toLowerCase();
        if (!caseGroups.has(normKey)) caseGroups.set(normKey, new Set());
        caseGroups.get(normKey)?.add(raw);
      }

      const inconsistent = Array.from(caseGroups.entries())
        .filter(([, variants]) => variants.size > 1)
        .map(([normalized, variants]) => ({
          normalized,
          variants: Array.from(variants).slice(0, 4),
        }));

      if (inconsistent.length > 0) {
        profile.inconsistentCaseGroups = inconsistent;
        const affectedRows = nonNull.filter((v) => {
          const s = String(v);
          return s !== s.trim() || inconsistent.some((g) => g.normalized === s.trim().toLowerCase());
        }).length;
        cleaningSuggestions.push({
          id: `case-${col}`,
          kind: 'trim_case',
          column: col,
          title: `Standardize "${col}" casing & whitespace`,
          description: `Found ${inconsistent.length} inconsistent value group${inconsistent.length === 1 ? '' : 's'} (e.g. ${inconsistent[0].variants.join(' vs ')}).`,
          affectedCount: affectedRows,
        });
      }

      profile.topValues = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([value, count]) => ({
          value,
          count,
          pct: nonNull.length > 0 ? (count / nonNull.length) * 100 : 0,
        }));
    }

    columnProfiles.push(profile);
  }

  if (duplicateRowCount > 0) {
    cleaningSuggestions.unshift({
      id: 'remove-dups',
      kind: 'remove_duplicates',
      title: 'Remove exact duplicate rows',
      description: `Detected ${duplicateRowCount.toLocaleString()} duplicate row${duplicateRowCount === 1 ? '' : 's'} across all columns.`,
      affectedCount: duplicateRowCount,
    });
  }

  const currencyColumns = columnProfiles.filter((c) => c.type === 'currency').map((c) => c.name);
  const percentageColumns = columnProfiles.filter((c) => c.type === 'percentage').map((c) => c.name);
  const numericColumns = columnProfiles
    .filter((c) => c.type === 'number' || c.type === 'currency' || c.type === 'percentage')
    .map((c) => c.name);
  const dateColumns = columnProfiles.filter((c) => c.type === 'date').map((c) => c.name);
  const categoryColumns = columnProfiles
    .filter((c) => (c.type === 'category' || c.type === 'boolean') && c.uniqueCount >= 2 && c.uniqueCount <= 40)
    .sort((a, b) => a.uniqueCount - b.uniqueCount)
    .map((c) => c.name);
  const geoColumns = categoryColumns.filter((name) =>
    /(country|nation|state|province|city|region|territory|market|location|branch|store|geo|zone)/i.test(
      name,
    ),
  );

  // Pairwise Pearson correlations on numeric columns
  const correlations: CorrelationPair[] = [];
  const corrCandidates = numericColumns.slice(0, 8);
  for (let i = 0; i < corrCandidates.length; i += 1) {
    for (let j = i + 1; j < corrCandidates.length; j += 1) {
      const colA = corrCandidates[i];
      const colB = corrCandidates[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const vx = row[colA];
        const vy = row[colB];
        if (typeof vx === 'number' && typeof vy === 'number' && Number.isFinite(vx) && Number.isFinite(vy)) {
          xs.push(vx);
          ys.push(vy);
        }
      }
      const r = pearsonR(xs, ys);
      if (Math.abs(r) >= 0.45) {
        const strength: CorrelationPair['strength'] =
          r >= 0.7
            ? 'strong positive'
            : r > 0
              ? 'moderate positive'
              : r <= -0.7
                ? 'strong negative'
                : 'moderate negative';
        correlations.push({ colA, colB, r: Number(r.toFixed(2)), strength });
      }
    }
  }
  correlations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const domainInfo = detectDomain(columnProfiles);

  // Pick key semantic columns tailored for analytics
  const primaryMetricColumn =
    pickColumn(numericColumns, [/revenue/, /sales/, /amount/, /total/, /actual/, /spend/, /stock_value/, /value/, /ltv/]) ??
    currencyColumns[0] ??
    numericColumns[0] ??
    null;

  const costOrExpenseColumn = pickColumn(numericColumns, [/cost/, /expense/, /opex/, /budget/, /spend/]);
  const profitOrMarginColumn = pickColumn(numericColumns, [/profit/, /net_income/, /ebitda/, /margin/, /variance/]);
  const quantityColumn = pickColumn(numericColumns, [/quantity/, /qty/, /units/, /on_hand/, /stock/, /orders/, /conversions/, /clicks/]);

  const secondaryMetricColumn =
    numericColumns.find((c) => c !== primaryMetricColumn && c !== costOrExpenseColumn) ??
    profitOrMarginColumn ??
    quantityColumn ??
    numericColumns.find((c) => c !== primaryMetricColumn) ??
    null;

  const primaryDateColumn = dateColumns[0] ?? null;
  const primaryCategoryColumn =
    pickColumn(categoryColumns, [/region/, /category/, /product/, /channel/, /segment/, /department/, /warehouse/, /tier/, /country/]) ??
    categoryColumns[0] ??
    null;

  const totalCells = Math.max(rowCount * columnCount, 1);
  const completenessPct = ((totalCells - totalMissingCells) / totalCells) * 100;

  return {
    domain: domainInfo.domain,
    domainConfidence: domainInfo.confidence,
    domainReason: domainInfo.reason,
    rowCount,
    columnCount,
    duplicateRowCount,
    totalMissingCells,
    completenessPct,
    columns: columnProfiles,
    numericColumns,
    currencyColumns,
    percentageColumns,
    dateColumns,
    categoryColumns,
    geoColumns,
    primaryDateColumn,
    primaryMetricColumn,
    secondaryMetricColumn,
    costOrExpenseColumn,
    profitOrMarginColumn,
    quantityColumn,
    primaryCategoryColumn,
    correlations: correlations.slice(0, 6),
    cleaningSuggestions,
  };
}

export function applyCleaningPlan(
  original: RawDataset,
  profile: DatasetProfile,
  selectedIds: string[],
): { cleaned: RawDataset; appliedLabels: string[] } {
  const chosen = profile.cleaningSuggestions.filter((s) => selectedIds.includes(s.id));
  if (chosen.length === 0) {
    return { cleaned: original, appliedLabels: [] };
  }

  let nextRows: DataRow[] = original.rows.map((r) => ({ ...r }));
  const appliedLabels: string[] = [];

  for (const step of chosen) {
    if (step.kind === 'remove_duplicates') {
      const seen = new Set<string>();
      nextRows = nextRows.filter((row) => {
        const key = original.columns.map((c) => String(row[c] ?? '')).join('\x1f');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      appliedLabels.push(step.title);
    }

    if (step.kind === 'trim_case' && step.column) {
      const col = step.column;
      // Pick the most frequent casing per normalized key
      const countsByNorm = new Map<string, Map<string, number>>();
      for (const r of nextRows) {
        const raw = r[col];
        if (typeof raw !== 'string') continue;
        const trimmed = raw.trim();
        const norm = trimmed.toLowerCase();
        if (!countsByNorm.has(norm)) countsByNorm.set(norm, new Map());
        const map = countsByNorm.get(norm)!;
        map.set(trimmed, (map.get(trimmed) ?? 0) + 1);
      }
      const canonical = new Map<string, string>();
      countsByNorm.forEach((variants, norm) => {
        let best = '';
        let max = -1;
        variants.forEach((cnt, label) => {
          if (cnt > max) {
            max = cnt;
            best = label;
          }
        });
        canonical.set(norm, best);
      });
      nextRows = nextRows.map((r) => {
        const raw = r[col];
        if (typeof raw !== 'string') return r;
        const norm = raw.trim().toLowerCase();
        return { ...r, [col]: canonical.get(norm) ?? raw.trim() };
      });
      appliedLabels.push(step.title);
    }

    if (step.kind === 'impute_median' && step.column) {
      const col = step.column;
      const colMeta = profile.columns.find((c) => c.name === col);
      const median = colMeta?.median;
      if (median !== undefined) {
        nextRows = nextRows.map((r) =>
          r[col] === null || r[col] === undefined || String(r[col]).trim() === ''
            ? { ...r, [col]: Number(median.toFixed(2)) }
            : r,
        );
        appliedLabels.push(step.title);
      }
    }

    if (step.kind === 'cap_outliers' && step.column) {
      const col = step.column;
      const colMeta = profile.columns.find((c) => c.name === col);
      if (colMeta?.q1 !== undefined && colMeta?.q3 !== undefined) {
        const iqr = colMeta.q3 - colMeta.q1;
        if (iqr > 0) {
          const low = colMeta.q1 - 1.5 * iqr;
          const high = colMeta.q3 + 1.5 * iqr;
          nextRows = nextRows.map((r) => {
            const val = r[col];
            if (typeof val !== 'number') return r;
            if (val < low) return { ...r, [col]: Number(low.toFixed(2)) };
            if (val > high) return { ...r, [col]: Number(high.toFixed(2)) };
            return r;
          });
          appliedLabels.push(step.title);
        }
      }
    }
  }

  return {
    cleaned: {
      ...original,
      id: `${original.id}-cleaned-${Date.now()}`,
      name: `${original.name} (Cleaned)`,
      rowCount: nextRows.length,
      rows: nextRows,
      uploadedAt: new Date().toISOString(),
    },
    appliedLabels,
  };
}

function normColKey(col: string): string {
  return col.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function detectRelationships(datasets: RawDataset[]): RelationshipSuggestion[] {
  if (datasets.length < 2) return [];
  const suggestions: RelationshipSuggestion[] = [];

  for (let i = 0; i < datasets.length; i += 1) {
    for (let j = i + 1; j < datasets.length; j += 1) {
      const left = datasets[i];
      const right = datasets[j];

      for (const lCol of left.columns) {
        const lNorm = normColKey(lCol);
        if (lNorm.length < 2) continue;
        // Skip generic date/amount/value columns unless explicitly ID/key
        if (/(amount|price|cost|total|revenue|sales|profit|qty|quantity|date|month|note|description)/.test(lNorm)) {
          continue;
        }

        const rCol = right.columns.find((rc) => normColKey(rc) === lNorm);
        if (!rCol) continue;

        const leftVals = left.rows.map((r) => r[lCol]).filter((v) => v !== null && String(v).trim() !== '').map((v) => String(v).trim().toLowerCase());
        const rightVals = right.rows.map((r) => r[rCol]).filter((v) => v !== null && String(v).trim() !== '').map((v) => String(v).trim().toLowerCase());

        const leftSet = new Set(leftVals);
        const rightSet = new Set(rightVals);
        if (leftSet.size === 0 || rightSet.size === 0) continue;

        let matchCount = 0;
        leftSet.forEach((val) => {
          if (rightSet.has(val)) matchCount += 1;
        });

        const minSize = Math.min(leftSet.size, rightSet.size);
        const overlapPct = (matchCount / Math.max(minSize, 1)) * 100;
        if (matchCount === 0 || overlapPct < 20) continue;

        const leftUnique = leftSet.size / Math.max(leftVals.length, 1) > 0.95;
        const rightUnique = rightSet.size / Math.max(rightVals.length, 1) > 0.95;

        const cardinality: RelationshipSuggestion['cardinality'] =
          leftUnique && rightUnique
            ? 'One-to-One'
            : !leftUnique && rightUnique
              ? 'Many-to-One'
              : leftUnique && !rightUnique
                ? 'One-to-Many'
                : 'Shared Dimension';

        suggestions.push({
          id: `rel-${left.id}-${right.id}-${lNorm}`,
          leftDatasetId: left.id,
          leftDatasetName: left.name,
          leftColumn: lCol,
          rightDatasetId: right.id,
          rightDatasetName: right.name,
          rightColumn: rCol,
          matchCount,
          overlapPct: Number(overlapPct.toFixed(1)),
          cardinality,
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.overlapPct - a.overlapPct).slice(0, 12);
}

export function mergeDatasets(
  left: RawDataset,
  right: RawDataset,
  leftKey: string,
  rightKey: string,
): RawDataset {
  const rightIndex = new Map<string, DataRow>();
  for (const rRow of right.rows) {
    const key = String(rRow[rightKey] ?? '').trim().toLowerCase();
    if (key && !rightIndex.has(key)) {
      rightIndex.set(key, rRow);
    }
  }

  const rightColsToAdd = right.columns.filter((c) => c !== rightKey);
  const renamedMap = new Map<string, string>();
  const leftSet = new Set(left.columns);
  for (const rc of rightColsToAdd) {
    renamedMap.set(rc, leftSet.has(rc) ? `${right.name.split(' ')[0]}_${rc}` : rc);
  }

  const mergedColumns = [...left.columns, ...rightColsToAdd.map((c) => renamedMap.get(c)!)];
  const mergedRows: DataRow[] = left.rows.map((lRow) => {
    const key = String(lRow[leftKey] ?? '').trim().toLowerCase();
    const match = rightIndex.get(key);
    const out: DataRow = { ...lRow };
    for (const rc of rightColsToAdd) {
      const target = renamedMap.get(rc)!;
      out[target] = match ? (match[rc] ?? null) : null;
    }
    return out;
  });

  return {
    id: `merged-${Date.now()}`,
    name: `${left.name} + ${right.name}`,
    fileName: `${left.name}_joined.csv`,
    relativePath: `${left.name} + ${right.name}`,
    fileType: 'merged',
    rowCount: mergedRows.length,
    columnCount: mergedColumns.length,
    columns: mergedColumns,
    rows: mergedRows,
    uploadedAt: new Date().toISOString(),
    sizeBytes: left.sizeBytes + right.sizeBytes,
    sourceDatasets: [
      { id: left.id, name: left.name, joinKey: leftKey },
      { id: right.id, name: right.name, joinKey: rightKey },
    ],
  };
}

export function formatMetricValue(
  value: number,
  type: ColumnSemanticType = 'number',
): string {
  if (!Number.isFinite(value)) return '0';
  if (type === 'currency') {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    return `${sign}$${abs.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  if (type === 'percentage') {
    return `${value.toFixed(1)}%`;
  }
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export interface DashboardFilterState {
  dateFrom: string;
  dateTo: string;
  categoryFilters: Record<string, string>;
  crossFilter: { column: string; value: string } | null;
}

export function filterRows(
  rows: DataRow[],
  dateColumn: string | null,
  filters: DashboardFilterState,
): DataRow[] {
  return rows.filter((row) => {
    if (dateColumn && (filters.dateFrom || filters.dateTo)) {
      const dk = normalizeDateKey(row[dateColumn]);
      if (dk) {
        if (filters.dateFrom && dk < filters.dateFrom) return false;
        if (filters.dateTo && dk > filters.dateTo) return false;
      }
    }

    for (const [col, selectedVal] of Object.entries(filters.categoryFilters)) {
      if (selectedVal && selectedVal !== '__ALL__') {
        if (String(row[col] ?? '').trim() !== selectedVal) return false;
      }
    }

    if (filters.crossFilter) {
      if (String(row[filters.crossFilter.column] ?? '').trim() !== filters.crossFilter.value) {
        return false;
      }
    }

    return true;
  });
}

export function sumColumn(rows: DataRow[], col: string | null): number {
  if (!col) return 0;
  let total = 0;
  for (const r of rows) {
    const v = r[col];
    if (typeof v === 'number' && Number.isFinite(v)) total += v;
  }
  return total;
}

export function avgColumn(rows: DataRow[], col: string | null): number {
  if (!col) return 0;
  let total = 0;
  let count = 0;
  for (const r of rows) {
    const v = r[col];
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += v;
      count += 1;
    }
  }
  return count > 0 ? total / count : 0;
}

export function groupByCategory(
  rows: DataRow[],
  categoryCol: string,
  metricCol: string | null,
  agg: 'sum' | 'avg' | 'count' = 'sum',
  limit = 12,
): { name: string; value: number; count: number }[] {
  const buckets = new Map<string, { sum: number; count: number }>();
  for (const r of rows) {
    const key = String(r[categoryCol] ?? 'Unspecified').trim() || 'Unspecified';
    if (!buckets.has(key)) buckets.set(key, { sum: 0, count: 0 });
    const b = buckets.get(key)!;
    b.count += 1;
    if (metricCol && typeof r[metricCol] === 'number' && Number.isFinite(r[metricCol] as number)) {
      b.sum += r[metricCol] as number;
    }
  }

  return Array.from(buckets.entries())
    .map(([name, b]) => ({
      name,
      value:
        agg === 'count'
          ? b.count
          : agg === 'avg'
            ? b.count > 0
              ? Number((b.sum / b.count).toFixed(2))
              : 0
            : Number(b.sum.toFixed(2)),
      count: b.count,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function buildTimeSeries(
  rows: DataRow[],
  dateCol: string,
  primaryMetric: string | null,
  secondaryMetric: string | null,
): { label: string; primary: number; secondary: number; count: number }[] {
  const dates = rows
    .map((r) => normalizeDateKey(r[dateCol]))
    .filter((d): d is string => d !== null)
    .sort();

  if (dates.length === 0) return [];

  const first = dates[0];
  const last = dates[dates.length - 1];
  const spanDays =
    (new Date(last).getTime() - new Date(first).getTime()) / (1000 * 60 * 60 * 24);
  const bucketByMonth = spanDays > 60;

  const map = new Map<string, { primary: number; secondary: number; count: number }>();
  for (const r of rows) {
    const dk = normalizeDateKey(r[dateCol]);
    if (!dk) continue;
    const key = bucketByMonth ? dk.slice(0, 7) : dk;
    if (!map.has(key)) map.set(key, { primary: 0, secondary: 0, count: 0 });
    const bucket = map.get(key)!;
    bucket.count += 1;
    if (primaryMetric && typeof r[primaryMetric] === 'number') {
      bucket.primary += r[primaryMetric] as number;
    }
    if (secondaryMetric && typeof r[secondaryMetric] === 'number') {
      bucket.secondary += r[secondaryMetric] as number;
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, v]) => ({
      label,
      primary: Number(v.primary.toFixed(2)),
      secondary: Number(v.secondary.toFixed(2)),
      count: v.count,
    }));
}

export function buildHistogram(
  rows: DataRow[],
  metricCol: string,
  binCount = 8,
): { range: string; count: number }[] {
  const nums = rows
    .map((r) => r[metricCol])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);

  if (nums.length < 2) return [];
  const min = nums[0];
  const max = nums[nums.length - 1];
  if (min === max) return [{ range: `${min.toFixed(0)}`, count: nums.length }];

  const step = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, idx) => ({
    start: min + idx * step,
    end: min + (idx + 1) * step,
    count: 0,
  }));

  for (const n of nums) {
    let idx = Math.floor((n - min) / step);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }

  const fmt = (v: number) =>
    Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0);

  return bins.map((b) => ({
    range: `${fmt(b.start)}–${fmt(b.end)}`,
    count: b.count,
  }));
}

export function generateObservedFindings(
  rows: DataRow[],
  profile: DatasetProfile,
): string[] {
  const findings: string[] = [];
  if (rows.length === 0) {
    return ['No rows match the active filters.'];
  }

  const metric = profile.primaryMetricColumn;
  const metricMeta = profile.columns.find((c) => c.name === metric);

  if (metric && metricMeta) {
    const total = sumColumn(rows, metric);
    const avg = avgColumn(rows, metric);
    findings.push(
      `Total ${metric} across ${rows.length.toLocaleString()} filtered rows is ${formatMetricValue(total, metricMeta.type)} (average ${formatMetricValue(avg, metricMeta.type)} per row).`,
    );
  }

  if (profile.primaryCategoryColumn && metric && metricMeta) {
    const grouped = groupByCategory(rows, profile.primaryCategoryColumn, metric, 'sum', 50);
    if (grouped.length >= 2) {
      const top = grouped[0];
      const bottom = grouped[grouped.length - 1];
      const total = grouped.reduce((a, b) => a + b.value, 0);
      const topShare = total > 0 ? ((top.value / total) * 100).toFixed(1) : '0';
      findings.push(
        `Top ${profile.primaryCategoryColumn}: "${top.name}" at ${formatMetricValue(top.value, metricMeta.type)} (${topShare}% of total). Lowest: "${bottom.name}" at ${formatMetricValue(bottom.value, metricMeta.type)}.`,
      );
    }
  }

  if (profile.primaryDateColumn && metric && metricMeta) {
    const series = buildTimeSeries(rows, profile.primaryDateColumn, metric, null);
    if (series.length >= 2) {
      const first = series[0];
      const last = series[series.length - 1];
      const changePct =
        first.primary !== 0 ? ((last.primary - first.primary) / Math.abs(first.primary)) * 100 : 0;
      const peak = [...series].sort((a, b) => b.primary - a.primary)[0];
      findings.push(
        `${metric} moved ${changePct >= 0 ? 'up' : 'down'} ${Math.abs(changePct).toFixed(1)}% from ${first.label} (${formatMetricValue(first.primary, metricMeta.type)}) to ${last.label} (${formatMetricValue(last.primary, metricMeta.type)}), peaking in ${peak.label}.`,
      );
    }
  }

  if (profile.correlations.length > 0) {
    const topCorr = profile.correlations[0];
    findings.push(
      `Observed ${topCorr.strength} correlation (r = ${topCorr.r}) between "${topCorr.colA}" and "${topCorr.colB}".`,
    );
  }

  if (profile.duplicateRowCount > 0 || profile.totalMissingCells > 0) {
    findings.push(
      `Data quality check: ${profile.totalMissingCells.toLocaleString()} missing cells and ${profile.duplicateRowCount.toLocaleString()} duplicate rows detected in the full dataset.`,
    );
  }

  return findings;
}

export function buildScatterData(
  rows: DataRow[],
  xCol: string,
  yCol: string,
  labelCol: string | null,
  limit = 160,
): { x: number; y: number; label: string }[] {
  const pts: { x: number; y: number; label: string }[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const x = r[xCol];
    const y = r[yCol];
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      pts.push({
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        label: labelCol ? String(r[labelCol] ?? `Row ${i + 1}`) : `Row ${i + 1}`,
      });
    }
  }
  return pts.slice(0, limit);
}

export interface BoxPlotGroup {
  name: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  count: number;
}

export function buildBoxPlotData(
  rows: DataRow[],
  categoryCol: string,
  metricCol: string,
  limit = 6,
): BoxPlotGroup[] {
  const buckets = new Map<string, number[]>();
  for (const r of rows) {
    const v = r[metricCol];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const key = String(r[categoryCol] ?? 'Other').trim() || 'Other';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(v);
  }

  return Array.from(buckets.entries())
    .filter(([, arr]) => arr.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, limit)
    .map(([name, arr]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return {
        name,
        min: sorted[0],
        q1: getQuantile(sorted, 0.25),
        median: getMedian(sorted),
        q3: getQuantile(sorted, 0.75),
        max: sorted[sorted.length - 1],
        count: sorted.length,
      };
    });
}

export interface HeatmapMatrix {
  xLabels: string[];
  yLabels: string[];
  cells: { x: string; y: string; value: number }[];
  maxVal: number;
}

export function buildHeatmapData(
  rows: DataRow[],
  rowDim: string,
  colDim: string,
  metricCol: string | null,
): HeatmapMatrix {
  const xTotals = new Map<string, number>();
  const yTotals = new Map<string, number>();
  const cellMap = new Map<string, number>();

  for (const r of rows) {
    const y = String(r[rowDim] ?? 'Other').trim() || 'Other';
    const x = String(r[colDim] ?? 'Other').trim() || 'Other';
    const rawVal = metricCol && typeof r[metricCol] === 'number' ? (r[metricCol] as number) : 1;
    xTotals.set(x, (xTotals.get(x) ?? 0) + rawVal);
    yTotals.set(y, (yTotals.get(y) ?? 0) + rawVal);
    const k = `${y}\x1f${x}`;
    cellMap.set(k, (cellMap.get(k) ?? 0) + rawVal);
  }

  const xLabels = Array.from(xTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);
  const yLabels = Array.from(yTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);

  let maxVal = 0;
  const cells: { x: string; y: string; value: number }[] = [];
  for (const y of yLabels) {
    for (const x of xLabels) {
      const val = Number((cellMap.get(`${y}\x1f${x}`) ?? 0).toFixed(2));
      if (val > maxVal) maxVal = val;
      cells.push({ x, y, value: val });
    }
  }

  return { xLabels, yLabels, cells, maxVal };
}

export function buildWaterfallData(
  items: { name: string; value: number }[],
): { name: string; offset: number; value: number; rawValue: number; isTotal?: boolean }[] {
  const limited = items.slice(0, 6);
  let running = 0;
  const steps: { name: string; offset: number; value: number; rawValue: number; isTotal?: boolean }[] = limited.map((item) => {
    const start = running;
    running += item.value;
    return {
      name: item.name,
      offset: item.value >= 0 ? start : running,
      value: Math.abs(Number(item.value.toFixed(2))),
      rawValue: Number(item.value.toFixed(2)),
    };
  });
  if (steps.length > 0) {
    steps.push({
      name: 'Total',
      offset: 0,
      value: Math.abs(Number(running.toFixed(2))),
      rawValue: Number(running.toFixed(2)),
      isTotal: true,
    });
  }
  return steps;
}

export function generatePrioritisedInsights(
  rows: DataRow[],
  profile: DatasetProfile,
): PrioritisedInsight[] {
  const insights: PrioritisedInsight[] = [];
  if (rows.length === 0) return insights;

  const metric = profile.primaryMetricColumn;
  const metricMeta = profile.columns.find((c) => c.name === metric);

  // 1. Trend movement (Observed)
  if (profile.primaryDateColumn && metric && metricMeta) {
    const series = buildTimeSeries(rows, profile.primaryDateColumn, metric, null);
    if (series.length >= 2) {
      const first = series[0];
      const last = series[series.length - 1];
      const changePct =
        first.primary !== 0 ? ((last.primary - first.primary) / Math.abs(first.primary)) * 100 : 0;
      const peak = [...series].sort((a, b) => b.primary - a.primary)[0];
      const isUp = changePct >= 0;
      insights.push({
        id: 'trend-main',
        kind: isUp ? 'positive' : 'negative',
        category: 'Observed Finding',
        title: `${metric} ${isUp ? 'rose' : 'declined'} ${Math.abs(changePct).toFixed(1)}% across the period`,
        detail: `Moved from ${formatMetricValue(first.primary, metricMeta.type)} (${first.label}) to ${formatMetricValue(last.primary, metricMeta.type)} (${last.label}). Peak recorded in ${peak.label} at ${formatMetricValue(peak.primary, metricMeta.type)}.`,
        linkedMetric: `${metric} Over Time`,
        priority: Math.abs(changePct) >= 15 ? 'high' : 'medium',
      });
    }
  }

  // 2. Category concentration / leader vs laggard (Observed)
  if (profile.primaryCategoryColumn && metric && metricMeta) {
    const grouped = groupByCategory(rows, profile.primaryCategoryColumn, metric, 'sum', 30);
    if (grouped.length >= 2) {
      const total = grouped.reduce((a, b) => a + b.value, 0);
      const top = grouped[0];
      const bottom = grouped[grouped.length - 1];
      const share = total > 0 ? (top.value / total) * 100 : 0;
      insights.push({
        id: 'cat-leader',
        kind: share > 45 ? 'unusual' : 'positive',
        category: 'Observed Finding',
        title: `"${top.name}" accounts for ${share.toFixed(1)}% of ${metric}`,
        detail: `Leading ${profile.primaryCategoryColumn} generated ${formatMetricValue(top.value, metricMeta.type)}, compared with ${formatMetricValue(bottom.value, metricMeta.type)} for "${bottom.name}".`,
        linkedMetric: `${metric} by ${profile.primaryCategoryColumn}`,
        priority: share > 45 ? 'high' : 'medium',
      });

      if (grouped.length >= 3) {
        insights.push({
          id: 'opp-gap',
          kind: 'opportunity',
          category: 'Recommended Check',
          title: `Investigate gap between top and lower ${profile.primaryCategoryColumn} groups`,
          detail: `Compare pricing, volume, or mix between "${top.name}" and "${bottom.name}" to verify whether gains can transfer across segments.`,
          linkedMetric: `Top vs Lowest ${profile.primaryCategoryColumn}`,
          priority: 'medium',
        });
      }
    }
  }

  // 3. Outlier / unusual values check (Observed)
  const outlierCols = profile.columns.filter((c) => (c.outlierCount ?? 0) > 0);
  if (outlierCols.length > 0) {
    const topOut = outlierCols.sort((a, b) => (b.outlierCount ?? 0) - (a.outlierCount ?? 0))[0];
    insights.push({
      id: 'outliers',
      kind: 'unusual',
      category: 'Observed Finding',
      title: `${topOut.outlierCount} unusual value${topOut.outlierCount === 1 ? '' : 's'} spotted in "${topOut.name}"`,
      detail: `These entries sit outside the typical interquartile range (${topOut.q1?.toFixed(1)} to ${topOut.q3?.toFixed(1)}) and may skew averages.`,
      linkedMetric: `Distribution of ${topOut.name}`,
      priority: 'medium',
    });
  }

  // 4. Strong correlation — explicitly avoid causal claim!
  if (profile.correlations.length > 0) {
    const topCorr = profile.correlations[0];
    insights.push({
      id: 'corr-check',
      kind: 'opportunity',
      category: 'Recommended Check',
      title: `"${topCorr.colA}" and "${topCorr.colB}" move together (r = ${topCorr.r})`,
      detail: `Observed ${topCorr.strength} correlation in this dataset. Correlation alone does not prove cause—check underlying drivers before acting.`,
      linkedMetric: `${topCorr.colA} vs ${topCorr.colB}`,
      priority: Math.abs(topCorr.r) >= 0.75 ? 'high' : 'low',
    });
  }

  // 5. Completeness / duplicates note
  if (profile.totalMissingCells > 0 || profile.duplicateRowCount > 0) {
    insights.push({
      id: 'quality-note',
      kind: 'negative',
      category: 'Recommended Check',
      title: `Review data completeness (${profile.completenessPct.toFixed(1)}%)`,
      detail: `Found ${profile.totalMissingCells.toLocaleString()} empty cell${profile.totalMissingCells === 1 ? '' : 's'} and ${profile.duplicateRowCount.toLocaleString()} exact duplicate row${profile.duplicateRowCount === 1 ? '' : 's'} in the source file.`,
      linkedMetric: 'Data Quality Check',
      priority: profile.completenessPct < 92 ? 'high' : 'low',
    });
  }

  const rank: Record<PrioritisedInsight['priority'], number> = { high: 0, medium: 1, low: 2 };
  return insights.sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 6);
}

export function buildAskContext(
  dataset: RawDataset,
  profile: DatasetProfile,
  rows: DataRow[],
  question: string,
  activeFiltersSummary: string,
  conversationHistory: { role: 'user' | 'assistant'; text: string }[] = [],
) {
  const calculations: { label: string; value: string }[] = [
    { label: 'Rows Analysed', value: rows.length.toLocaleString() },
    { label: 'Columns', value: String(dataset.columnCount) },
    { label: 'Completeness', value: `${profile.completenessPct.toFixed(1)}%` },
  ];

  for (const col of profile.numericColumns.slice(0, 6)) {
    const meta = profile.columns.find((c) => c.name === col);
    if (!meta) continue;
    const total = sumColumn(rows, col);
    const avg = avgColumn(rows, col);
    calculations.push({
      label: `Total ${col}`,
      value: formatMetricValue(total, meta.type),
    });
    calculations.push({
      label: `Average ${col}`,
      value: formatMetricValue(avg, meta.type),
    });
  }

  const metric = profile.primaryMetricColumn;
  const dimensionBreakdowns = profile.categoryColumns.slice(0, 4).map((dim) => ({
    dimension: dim,
    metric: metric ?? 'row_count',
    rows: groupByCategory(rows, dim, metric, metric ? 'sum' : 'count', 8).map((g) => ({
      key: g.name,
      value: g.value,
    })),
  }));

  const timeSeries =
    profile.primaryDateColumn && metric
      ? buildTimeSeries(rows, profile.primaryDateColumn, metric, null)
          .slice(-18)
          .map((t) => ({ period: t.label, metric, value: t.primary }))
      : [];

  const dataQualityNotes: string[] = [];
  if (profile.totalMissingCells > 0) {
    dataQualityNotes.push(`${profile.totalMissingCells} missing cells across dataset.`);
  }
  if (profile.duplicateRowCount > 0) {
    dataQualityNotes.push(`${profile.duplicateRowCount} duplicate rows detected.`);
  }
  for (const col of profile.columns) {
    if (col.outlierCount && col.outlierCount > 0) {
      dataQualityNotes.push(`${col.name} has ${col.outlierCount} IQR outliers.`);
    }
  }

  return {
    datasetName: dataset.name,
    domain: profile.domain,
    rowCount: rows.length,
    columnCount: dataset.columnCount,
    columns: profile.columns.map((c) => ({ name: c.name, type: c.type })),
    activeFiltersSummary,
    calculations,
    dimensionBreakdowns,
    timeSeries,
    correlations: profile.correlations.map((c) => ({
      pair: `${c.colA} vs ${c.colB}`,
      r: c.r,
    })),
    dataQualityNotes,
    conversationHistory,
    question,
  };
}
