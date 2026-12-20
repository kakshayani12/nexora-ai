interface PayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

interface NexoraTooltipProps {
  active?: boolean;
  label?: string;
  payload?: PayloadEntry[];
  valueFormatter?: (value: number, name: string) => string;
}

export function NexoraTooltip({
  active,
  label,
  payload,
  valueFormatter,
}: NexoraTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      className="rounded-lg border shadow-lg px-3.5 py-2.5 text-xs"
      style={{
        backgroundColor: 'var(--app-card)',
        borderColor: 'var(--app-border)',
        color: 'var(--app-text)',
      }}
    >
      {label !== undefined && label !== '' && (
        <div
          className="font-medium pb-1.5 mb-1.5 border-b"
          style={{ borderColor: 'var(--app-border)' }}
        >
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const name = entry.name ?? 'Value';
          const num = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          const display = valueFormatter
            ? valueFormatter(num, name)
            : Number.isFinite(num)
              ? num.toLocaleString(undefined, { maximumFractionDigits: 2 })
              : String(entry.value ?? '');

          return (
            <div key={`${name}-${idx}`} className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--app-text-muted)' }}>
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color ?? 'var(--nx-accent)' }}
                  aria-hidden="true"
                />
                {name}
              </span>
              <span className="font-mono tabular-nums font-semibold">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
