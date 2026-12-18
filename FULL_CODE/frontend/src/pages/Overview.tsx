import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useInventoryData } from "../hooks/useInventoryData";
import {
  HealthBreakdown,
  PriorityChart,
  TrendChart,
} from "../components/Charts";
import {
  PageIntro,
  PageSkeleton,
  Panel,
  SyntheticNote,
  ProductId,
} from "../components/Common";
import { InventoryTable } from "../components/InventoryTable";
import { CategoryTable, byCategory } from "../components/CategoryTable";
import {
  FindingTag,
  PriorityBadge,
  StatusBadge,
  ChangeTag,
} from "../components/Badges";
import { EmptyState, LoadError } from "./EmptyState";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatShortDate,
} from "../utils/format";
import { RESOLUTION_LABELS, STATUS_LABELS } from "../utils/labels";
import { usePersistentState } from "../hooks/usePersistentState";
import type { Item } from "../types";

export function Overview() {
  const { summary, items, runs, settings, loading, error, openItem } =
    useInventoryData();
  const navigate = useNavigate();
  // Compact fits the whole overview on one wide screen (store office monitor, projector).
  const [density, setDensity] = usePersistentState<"comfortable" | "compact">(
    "overview.density",
    "comfortable",
  );
  const compact = density === "compact";
  const categories = useMemo(() => byCategory(items), [items]);
  const activity = useMemo(
    () =>
      items
        .filter((i) => i.alert && i.alert.status !== "open")
        .sort((a, b) => b.alert!.updated_at.localeCompare(a.alert!.updated_at))
        .slice(0, 5),
    [items],
  );

  if (loading) return <PageSkeleton />;
  if (error && !summary) return <LoadError message={error} />;
  if (!summary?.has_data) return <EmptyState />;

  const currency = settings?.currency ?? "INR";
  const run = summary.run!;
  const queue = items
    .filter((i) => i.alert && i.alert.status !== "resolved")
    .slice(0, compact ? 4 : 6);
  const flagged = items.filter((i) => i.score > 0);
  const unresolvedHigh = summary.open_high_priority;
  const prev = summary.previous_run;
  const since = prev ? ` since ${formatShortDate(prev.snapshot_date)}` : "";
  const changeNote =
    summary.recurring_products || summary.new_this_snapshot
      ? `${summary.new_this_snapshot} newly flagged and ${summary.recurring_products} recurring${since}.`
      : "";
  // Products whose record, transactions and count agree. From the stored findings, not an estimate.
  const healthy = summary.findings.find((f) => f.key === "healthy")?.count ?? 0;
  const accuracy = summary.total_products
    ? (healthy / summary.total_products) * 100
    : 0;

  const verifyQueue = (
    <Panel
      title="Verify first"
      description={
        compact
          ? undefined
          : changeNote
            ? `Highest priority score first. ${changeNote}`
            : "Unresolved alerts, highest priority score first"
      }
      bodyClassName=""
      className="h-full"
      actions={
        <Link
          to="/alerts"
          className="link inline-flex min-h-[32px] items-center text-sm"
        >
          All {summary.requiring_verification} alerts
        </Link>
      }
    >
      <VerifyQueue queue={queue} compact={compact} openItem={openItem} />
    </Panel>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageIntro
        actions={
          <>
            <div
              role="radiogroup"
              aria-label="Layout density"
              className="seg hidden lg:inline-flex"
            >
              {(["comfortable", "compact"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={density === d}
                  onClick={() => setDensity(d)}
                  className="seg-item"
                >
                  {d === "comfortable" ? "Comfortable" : "Compact"}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/inventory?import=1")}
            >
              Import new count
            </button>
          </>
        }
      >
        Count of{" "}
        <span className="font-medium text-ink">
          {formatDate(run.snapshot_date)}
        </span>
        , from{" "}
        <span className="font-medium text-ink">
          {run.source_filename.replace(" (synthetic demo)", "")}
        </span>
        .
        {prev && (
          <>
            {" "}
            Changes are against the count of {formatDate(prev.snapshot_date)}.
          </>
        )}
      </PageIntro>
      <SyntheticNote filename={run.source_filename} />

      {/* KPI strip: one region, five related numbers */}
      <section
        aria-label="Key figures"
        className="on-dark grid grid-cols-2 overflow-hidden rounded-md bg-ledger text-white shadow-pop sm:grid-cols-3 xl:grid-cols-5"
      >
        <Kpi
          label="Products analysed"
          value={formatNumber(summary.total_products)}
          note={`${run.rows_rejected} rows rejected on import`}
        />
        <Kpi
          label="Record accuracy"
          value={`${accuracy.toFixed(0)}%`}
          note={`${healthy} of ${summary.total_products} products: record, transactions and count agree`}
        />
        <Kpi
          label="Need verification"
          value={formatNumber(summary.requiring_verification)}
          note={`${Math.round((summary.requiring_verification / summary.total_products) * 100)}% of products, unresolved`}
          delta={
            prev
              ? change(
                  run.flagged_products,
                  prev.flagged_products,
                  (n) => `${formatNumber(n)} flagged`,
                  since,
                )
              : undefined
          }
        />
        <Kpi
          label="High priority"
          value={formatNumber(summary.high_priority)}
          note={
            unresolvedHigh
              ? `${unresolvedHigh} still unresolved, ${run.phantom_suspects} suspected phantom`
              : "All resolved"
          }
          emphasis={unresolvedHigh > 0}
          delta={
            prev
              ? change(
                  run.high,
                  prev.high,
                  (n) => `${formatNumber(n)} high`,
                  since,
                )
              : undefined
          }
          onClick={() => navigate("/alerts?priority=High")}
        />
        <Kpi
          label="Stock at risk (estimate)"
          value={formatMoney(summary.value_at_risk, currency)}
          note={`${formatNumber(run.discrepancy_units)} units on record not located`}
          delta={
            prev
              ? change(
                  run.value_at_risk,
                  prev.value_at_risk,
                  (n) => formatMoney(n, currency),
                  since,
                )
              : undefined
          }
        />
      </section>

      <div className="grid items-stretch gap-4 sm:gap-5 lg:grid-cols-12">
        <div className={compact ? "lg:col-span-5" : "lg:col-span-7"}>
          {verifyQueue}
        </div>
        <div
          className={`space-y-4 sm:space-y-5 ${compact ? "lg:col-span-7" : "lg:col-span-5"}`}
        >
          <Panel
            title="Discrepancy trend"
            description={
              compact ? undefined : `Last ${runs.length} weekly counts`
            }
          >
            <TrendChart runs={runs} currency={currency} compact={compact} />
          </Panel>
          <Panel
            title="Priority distribution"
            description={compact ? undefined : "Flagged products by priority"}
          >
            <PriorityChart priorities={summary.priorities} compact={compact} />
          </Panel>
        </div>
      </div>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-12">
        <Panel
          title="Inventory health"
          description="Every product, by finding"
          className="lg:col-span-4"
        >
          <HealthBreakdown summary={summary} compact={compact} />
        </Panel>
        <Panel
          title="By category"
          description="Where the flagged stock sits"
          className="lg:col-span-5"
          bodyClassName=""
        >
          <CategoryTable
            rows={categories}
            currency={currency}
            compact={compact}
          />
        </Panel>
        <Panel
          title="Recent alert activity"
          description="Latest investigations and resolutions"
          className="lg:col-span-3"
          bodyClassName=""
        >
          <RecentActivity items={activity} openItem={openItem} />
        </Panel>
      </div>

      {!compact && (
        <Panel
          title="Flagged products"
          description={`${flagged.length} of ${items.length} products need attention`}
          bodyClassName=""
          actions={
            <Link to="/inventory" className="btn-secondary min-h-[36px]">
              View all {items.length} products
            </Link>
          }
        >
          <InventoryTable
            items={flagged}
            caption="Flagged products, highest priority first"
            pageSize={10}
          />
        </Panel>
      )}
    </div>
  );
}

function VerifyQueue({
  queue,
  compact,
  openItem,
}: {
  queue: Item[];
  compact: boolean;
  openItem: (id: number) => void;
}) {
  if (queue.length === 0)
    return (
      <p className="px-5 py-8 text-ink-soft">
        Every alert in this snapshot is resolved.
      </p>
    );
  return (
    <ol className="divide-y divide-line">
      {queue.map((i, idx) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => openItem(i.id)}
            className={`group grid w-full grid-cols-[28px_1fr] gap-x-3 gap-y-1 px-4 text-left transition-colors duration-150 hover:bg-paper/50 sm:grid-cols-[28px_1fr_auto] sm:px-5 ${compact ? "py-2" : "py-3"} ${
              i.priority === "High" ? "shadow-[inset_3px_0_0_#B4312A]" : ""
            }`}
          >
            <span className="num pt-0.5 text-sm text-ink-faint" aria-hidden>
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{i.product_name}</span>
                <ProductId id={i.product_id} />
                <ChangeTag item={i} />
              </span>
              <span className="mt-0.5 block">
                <FindingTag finding={i.finding} />
              </span>
              {!compact && (
                <span className="mt-1 block text-sm text-ink-soft">
                  {i.recommended_action}
                </span>
              )}
            </span>
            <span className="col-start-2 flex items-center gap-3 sm:col-start-auto sm:flex-col sm:items-end">
              <PriorityBadge priority={i.priority} score={i.score} />
              <StatusBadge status={i.alert!.status} />
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function RecentActivity({
  items,
  openItem,
}: {
  items: Item[];
  openItem: (id: number) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-ink-soft sm:px-5">
        No alert has been investigated or resolved in this count yet. Open an
        alert to start.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => openItem(i.id)}
            className="block w-full px-4 py-2.5 text-left transition-colors duration-150 hover:bg-paper/50 sm:px-5"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{i.product_name}</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                aria-hidden
              />
            </span>
            <span className="block text-sm text-ink-soft">
              {i.alert!.status === "resolved" && i.alert!.resolution
                ? RESOLUTION_LABELS[i.alert!.resolution]
                : STATUS_LABELS[i.alert!.status]}
            </span>
            <span className="num block text-sm text-ink-faint">
              {formatDateTime(i.alert!.updated_at)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Delta {
  text: string;
  /** For every figure here, more is worse. */
  direction: "up" | "down" | "same";
}

/** "Up 7 flagged since 23 Nov": the change from the previous snapshot. */
function change(
  now: number,
  before: number,
  unit: (n: number) => string,
  since: string,
): Delta {
  const diff = Math.round((now - before) * 100) / 100;
  if (diff === 0) return { text: `No change${since}`, direction: "same" };
  return {
    text: `${diff > 0 ? "Up" : "Down"} ${unit(Math.abs(diff))}${since}`,
    direction: diff > 0 ? "up" : "down",
  };
}

function Kpi({
  label,
  value,
  note,
  emphasis,
  delta,
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  emphasis?: boolean;
  delta?: Delta;
  onClick?: () => void;
}) {
  // On the dark band: up (worse) in signal orange, down (better) in a light green.
  const tone =
    delta?.direction === "up"
      ? "text-signal"
      : delta?.direction === "down"
        ? "text-[#9FD9AE]"
        : "text-ledger-300";
  // Hairlines between cells come from the grid gap showing the panel's border colour.
  const cls =
    "flex flex-col items-start justify-start border-b border-r border-white/10 px-4 py-5 text-left sm:px-5 -mb-px -mr-px last:col-span-2 xl:last:col-span-1";
  const body = (
    <>
      <span className="text-sm font-medium text-ledger-300">{label}</span>
      <span
        className={`num mt-2 block font-display text-[2.5rem] font-medium leading-none tracking-[-0.03em] ${emphasis ? "text-signal" : "text-white"}`}
      >
        {value}
      </span>
      <span className="mt-2 block text-sm text-ledger-300">{note}</span>
      {delta && (
        <span
          className={`num mt-1.5 inline-flex items-center gap-1 text-sm font-medium ${tone}`}
        >
          <span aria-hidden>
            {delta.direction === "up"
              ? "↑"
              : delta.direction === "down"
                ? "↓"
                : "→"}
          </span>
          {delta.text}
        </span>
      )}
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${cls} transition-colors duration-150 hover:bg-white/[0.06]`}
    >
      {body}
      <span className="mt-auto pt-2 text-sm font-medium text-white underline decoration-signal decoration-2 underline-offset-4">
        View high alerts
      </span>
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
