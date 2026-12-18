import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useInventoryData } from "../hooks/useInventoryData";
import { usePersistentState } from "../hooks/usePersistentState";
import { useToast } from "../hooks/useToast";
import { ApiError, downloadFile } from "../services/api";
import { PageIntro, PageSkeleton, Panel } from "../components/Common";
import { TrendChart } from "../components/Charts";
import { CategoryTable, byCategory } from "../components/CategoryTable";
import { EmptyState, LoadError } from "./EmptyState";
import type { AlertStatus, Priority, Run } from "../types";
import { formatDate, formatMoney, formatNumber } from "../utils/format";
import { STATUS_LABELS } from "../utils/labels";

const PRIORITIES: Priority[] = ["High", "Medium", "Low"];
const STATUSES: AlertStatus[] = ["open", "investigating", "resolved"];

export function Reports() {
  const { items, runs, summary, settings, loading, error } = useInventoryData();
  const { notify } = useToast();
  const [priorities, setPriorities] = usePersistentState<Priority[]>("reports.priorities", ["High", "Medium", "Low"]);
  const [statuses, setStatuses] = usePersistentState<AlertStatus[]>("reports.statuses", ["open", "investigating", "resolved"]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const matching = useMemo(
    () => items.filter((i) => i.score > 0 && priorities.includes(i.priority) && i.alert && statuses.includes(i.alert.status)),
    [items, priorities, statuses],
  );
  const categories = useMemo(() => byCategory(items), [items]);

  if (loading) return <PageSkeleton />;
  if (error && !summary) return <LoadError message={error} />;
  if (!summary?.has_data) return <EmptyState />;

  const currency = settings?.currency ?? "INR";
  const first = runs[0]?.snapshot_date ?? "";
  const last = runs[runs.length - 1]?.snapshot_date ?? "";
  const start = from || first;
  const end = to || last;
  const rangeError = start > end ? "The start date must be on or before the end date." : null;
  const inRange = rangeError ? [] : runs.filter((r) => r.snapshot_date >= start && r.snapshot_date <= end);

  const togglePriority = (p: Priority) =>
    setPriorities((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  const toggleStatus = (s: AlertStatus) =>
    setStatuses((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  async function download(key: string, path: string, fallback: string) {
    if (busy) return;
    setBusy(key);
    try {
      const name = await downloadFile(path, fallback);
      notify("success", "Report exported", name);
    } catch (err) {
      notify("error", "Export failed", err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  }

  const qs = new URLSearchParams();
  priorities.forEach((p) => qs.append("priority", p));
  statuses.forEach((s) => qs.append("status", s));
  const rangeQs = new URLSearchParams();
  if (from) rangeQs.set("from", from);
  if (to) rangeQs.set("to", to);

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageIntro>
        Trends across every uploaded count, and CSV exports for the count of {formatDate(summary.run!.snapshot_date)}. Files
        open in Excel or Google Sheets; cells that look like formulas are escaped.
      </PageIntro>

      <Panel
        title="Snapshot history"
        description={`${runs.length} weekly ${runs.length === 1 ? "count" : "counts"} from ${formatDate(first)} to ${formatDate(last)}`}
        actions={
          <button
            type="button"
            className="btn-secondary min-h-[36px]"
            disabled={busy !== null || inRange.length === 0}
            onClick={() => download("runs", `/api/reports/runs.csv${rangeQs.size ? `?${rangeQs}` : ""}`, "stocksentry_snapshot_history.csv")}
          >
            <Download className="h-4 w-4" aria-hidden />
            {busy === "runs" ? "Exporting…" : `Export ${inRange.length} ${inRange.length === 1 ? "count" : "counts"}`}
          </button>
        }
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="range-from" className="label">From</label>
            <input id="range-from" type="date" className="field w-44" value={start} min={first} max={last} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="range-to" className="label">To</label>
            <input id="range-to" type="date" className="field w-44" value={end} min={first} max={last} onChange={(e) => setTo(e.target.value)} />
          </div>
          {(from || to) && (
            <button type="button" className="btn-ghost" onClick={() => { setFrom(""); setTo(""); }}>
              All dates
            </button>
          )}
        </div>
        {rangeError && <p role="alert" className="mt-2 text-sm text-critical">{rangeError}</p>}

        {inRange.length === 0 ? (
          <p className="mt-5 text-ink-soft">{rangeError ? "Fix the dates to see the trend." : "No counts fall in this date range."}</p>
        ) : (
          <>
            <RangeSummary runs={inRange} currency={currency} />
            <div className="mt-5">
              <TrendChart runs={inRange} currency={currency} />
            </div>
          </>
        )}
      </Panel>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-12">
        <Panel
          title="Discrepancy report"
          description="Flagged products with the reason for each alert and the recommended action"
          className="lg:col-span-7"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset>
              <legend className="label">Priority</legend>
              <div className="flex flex-wrap gap-2">
                {PRIORITIES.map((p) => (
                  <Check key={p} label={p} checked={priorities.includes(p)} onChange={() => togglePriority(p)} />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="label">Alert status</legend>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                  <Check key={s} label={STATUS_LABELS[s]} checked={statuses.includes(s)} onChange={() => toggleStatus(s)} />
                ))}
              </div>
            </fieldset>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="button"
              className="btn-primary"
              disabled={matching.length === 0 || busy !== null}
              onClick={() => download("disc", `/api/reports/discrepancies.csv?${qs.toString()}`, "stocksentry_discrepancies.csv")}
            >
              <Download className="h-4 w-4" aria-hidden />
              {busy === "disc" ? "Exporting…" : `Export ${matching.length} ${matching.length === 1 ? "product" : "products"}`}
            </button>
            <p className="min-w-0 flex-1 text-sm text-ink-soft">
              {matching.length === 0
                ? "No products match. Select at least one priority and one status."
                : "Columns: product, counts, finding, priority score, status, reason for alert, recommended action, note."}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="font-medium">Full product analysis</p>
              <p className="text-sm text-ink-soft">All {items.length} products, including those without a discrepancy.</p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy !== null}
              onClick={() => download("all", "/api/reports/discrepancies.csv?include_all=true", "stocksentry_all_products.csv")}
            >
              <Download className="h-4 w-4" aria-hidden />
              {busy === "all" ? "Exporting…" : "Export all products"}
            </button>
          </div>
        </Panel>

        <Panel title="By category" description="Current count, most stock at risk first" className="lg:col-span-5" bodyClassName="">
          <CategoryTable rows={categories} currency={currency} compact={false} />
        </Panel>
      </div>
    </div>
  );
}

/** First and last count of the range side by side, so the direction is clear without the chart. */
function RangeSummary({ runs, currency }: { runs: Run[]; currency: string }) {
  const a = runs[0];
  const b = runs[runs.length - 1];
  const figures: [string, string, string][] = [
    ["Counts in range", String(runs.length), `${formatDate(a.snapshot_date)} to ${formatDate(b.snapshot_date)}`],
    ["Flagged products", formatNumber(b.flagged_products), runs.length > 1 ? `was ${formatNumber(a.flagged_products)}` : "single count"],
    ["Suspected phantom", formatNumber(b.phantom_suspects), runs.length > 1 ? `was ${formatNumber(a.phantom_suspects)}` : "single count"],
    ["Stock at risk (estimate)", formatMoney(b.value_at_risk, currency), runs.length > 1 ? `was ${formatMoney(a.value_at_risk, currency)}` : "single count"],
  ];
  return (
    <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line lg:grid-cols-4">
      {figures.map(([label, value, note]) => (
        <div key={label} className="bg-surface px-4 py-3">
          <dt className="eyebrow">{label}</dt>
          <dd className="num mt-1 text-xl font-semibold">{value}</dd>
          <dd className="text-sm text-ink-faint">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label
      className={`flex min-h-[40px] cursor-pointer items-center gap-2 rounded border px-3 transition-colors duration-150 ${
        checked ? "border-brand bg-brand-tint" : "border-line-strong bg-white hover:bg-paper"
      }`}
    >
      <input type="checkbox" className="h-4 w-4 accent-brand" checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}
