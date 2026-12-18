import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Panel, Skeleton } from "./Common";
import type { IntelligencePeriod } from "../types";
import { formatDate } from "../utils/format";

export function useAnalytics<T>(
  load: (signal: AbortSignal) => Promise<T>,
  enabled = true,
) {
  const [revision, setRevision] = useState(0);
  // Tag each result with the current loader and revision: stale results are
  // never rendered after a filter or signed-in identity changes.
  const [result, setResult] = useState<{
    load: typeof load;
    revision: number;
    data: T | null;
    error: string | null;
  } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    if (enabled) {
      load(ctrl.signal)
        .then((data) => {
          if (!ctrl.signal.aborted)
            setResult({ load, revision, data, error: null });
        })
        .catch((err: unknown) => {
          if (!ctrl.signal.aborted)
            setResult({
              load,
              revision,
              data: null,
              error:
                err instanceof Error
                  ? err.message
                  : "Could not load the report.",
            });
        });
    }
    return () => ctrl.abort();
  }, [load, enabled, revision]);
  const current =
    enabled && result?.load === load && result.revision === revision
      ? result
      : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: enabled && !current,
    refresh: () => setRevision((n) => n + 1),
  };
}

export function AnalyticsFilters({
  period,
  end,
  onEnd,
  days,
  onDays,
  options,
  children,
  refresh,
}: {
  period: IntelligencePeriod | null;
  end: string;
  onEnd: (s: string) => void;
  days: number;
  onDays: (n: number) => void;
  options: number[];
  children?: ReactNode;
  refresh: () => void;
}) {
  return (
    <Panel
      title="Report filters"
      description={
        period
          ? `${formatDate(period.start)} – ${formatDate(period.end)}`
          : "Select the reporting window"
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 sm:flex-none">
          <span className="label">As of date</span>
          <input
            className="field w-full"
            type="date"
            value={end || period?.end || ""}
            min={period?.first_date}
            max={period?.last_date}
            onChange={(e) => onEnd(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Lookback</span>
          <select
            className="field"
            value={days}
            onChange={(e) => onDays(Number(e.target.value))}
          >
            {options.map((value) => (
              <option key={value} value={value}>
                {value} days
              </option>
            ))}
          </select>
        </label>
        {children}
        <button className="btn-secondary" type="button" onClick={refresh}>
          Refresh
        </button>
        <button className="btn-ghost" type="button" onClick={() => onEnd("")}>
          Latest date
        </button>
      </div>
    </Panel>
  );
}

export function AnalyticsKpis({
  figures,
}: {
  figures: { label: string; value: string; note: string; tone?: string }[];
}) {
  return (
    <section
      aria-label="Key figures"
      className="panel grid grid-cols-2 overflow-hidden xl:grid-cols-4"
    >
      {figures.map((figure) => (
        <div
          key={figure.label}
          className="flex flex-col border-b border-r border-line px-4 py-4 sm:px-5 -mb-px -mr-px"
        >
          <span className="eyebrow">{figure.label}</span>
          <span
            className={`num mt-1.5 text-2xl font-semibold tracking-[-0.02em] ${figure.tone || "text-ink"}`}
          >
            {figure.value}
          </span>
          <span className="mt-1 text-sm text-ink-faint">{figure.note}</span>
        </div>
      ))}
    </section>
  );
}

export function AnalyticsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading report" className="space-y-4">
      <Skeleton className="h-28" />
      <Skeleton className="h-64" />
    </div>
  );
}

export function AnalyticsError({
  message,
  refresh,
  next,
}: {
  message: string;
  refresh: () => void;
  next: string;
}) {
  return (
    <Panel title="Report unavailable">
      <p role="alert" className="text-ink-soft">
        {message}
      </p>
      <div className="mt-4 flex gap-2">
        {/sign in/i.test(message) ? (
          <Link to={`/signin?next=${next}`} className="btn-primary">
            Sign in
          </Link>
        ) : (
          <button className="btn-secondary" type="button" onClick={refresh}>
            Try again
          </button>
        )}
      </div>
    </Panel>
  );
}
