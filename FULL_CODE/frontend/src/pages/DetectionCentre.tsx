import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useInventoryData } from "../hooks/useInventoryData";
import { useToast } from "../hooks/useToast";
import { api, ApiError } from "../services/api";
import {
  PageIntro,
  PageSkeleton,
  Panel,
  ProductId,
} from "../components/Common";
import { FindingTag, PriorityBadge, StatusBadge } from "../components/Badges";
import { EmptyState, LoadError } from "./EmptyState";
import type { Finding, Item } from "../types";
import {
  formatDate,
  formatMoney,
  formatNumber,
  formatSigned,
} from "../utils/format";

// Findings grouped by what the store has to do about them.
const GROUPS: { key: string; label: string; findings: Finding[] }[] = [
  { key: "all", label: "All flagged", findings: [] },
  {
    key: "missing",
    label: "Stock not located",
    findings: ["phantom_stock_out", "unaccounted_stock"],
  },
  {
    key: "records",
    label: "Record problems",
    findings: ["record_error", "ledger_anomaly"],
  },
  {
    key: "shelf",
    label: "Shelf action",
    findings: ["replenish_shelf", "low_shelf", "true_stock_out"],
  },
];

// What each labelled synthetic scenario is designed to produce.
const SCENARIO_EXPECTATIONS: Record<string, Finding> = {
  "TS-01": "healthy",
  "TS-02": "phantom_stock_out",
  "TS-03": "replenish_shelf",
  "TS-04": "record_error",
  "TS-05": "unaccounted_stock",
  "TS-06": "true_stock_out",
  "TS-07": "low_shelf",
  "TS-08": "ledger_anomaly",
  "TS-09": "phantom_stock_out",
  "TS-10": "phantom_stock_out",
};

const RULES: { condition: string; finding: Finding }[] = [
  {
    condition: "Shelf and backroom both empty, system record above zero",
    finding: "phantom_stock_out",
  },
  {
    condition: "Record, transactions and count are all zero",
    finding: "true_stock_out",
  },
  {
    condition: "Count differs from the record but matches the transactions",
    finding: "record_error",
  },
  {
    condition: "Count below the record and the transactions do not explain it",
    finding: "unaccounted_stock",
  },
  {
    condition:
      "Transactions do not add up to the record and count (unexplained surplus, or more units out than in)",
    finding: "ledger_anomaly",
  },
  {
    condition: "Shelf empty, units waiting in the backroom",
    finding: "replenish_shelf",
  },
  {
    condition: "Shelf holds less than one day of sales, backroom has stock",
    finding: "low_shelf",
  },
  { condition: "None of the above", finding: "healthy" },
];

const FACTORS: [string, number, string][] = [
  [
    "Shelf availability",
    35,
    "Shelf empty while the record is positive (15 if under one day of cover)",
  ],
  ["Stock not located", 15, "Nothing found in the backroom either"],
  [
    "Discrepancy size",
    25,
    "Largest gap between record, transactions and count, relative to stock size",
  ],
  ["Sales velocity", 15, "Full points at 10 or more units sold per day"],
  [
    "Value at risk",
    10,
    "Full points at 5,000 or more of stock on record but not located",
  ],
];

export function DetectionCentre() {
  const { items, runs, summary, settings, loading, error, refresh, openItem } =
    useInventoryData();
  const { notify } = useToast();
  const { can } = useAuth();
  const [pending, setPending] = useState(false);
  const [group, setGroup] = useState("all");
  const flagged = useMemo(() => items.filter((i) => i.score > 0), [items]);

  if (loading) return <PageSkeleton />;
  if (error && !summary) return <LoadError message={error} />;
  if (!summary?.has_data) return <EmptyState />;

  const currency = settings?.currency ?? "INR";
  const scenarios = items
    .filter((i) => /^TS-\d+/.test(i.scenario))
    .map((i) => {
      const code = i.scenario.slice(0, 5);
      return { item: i, code, expected: SCENARIO_EXPECTATIONS[code] };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  const passed = scenarios.filter((s) => s.expected === s.item.finding).length;

  async function rerun() {
    if (pending) return;
    setPending(true);
    try {
      const res = await api.rerun();
      await refresh();
      notify("success", "Analysis complete", res.message);
    } catch (err) {
      notify(
        "error",
        "Analysis failed",
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageIntro
        actions={
          can("rerunAnalysis") ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={rerun}
              disabled={pending}
            >
              {pending ? "Re-running analysis…" : "Re-run analysis"}
            </button>
          ) : undefined
        }
      >
        Every discrepancy in the count of{" "}
        {formatDate(summary.run!.snapshot_date)}, with the three numbers behind
        it and the rule that flagged it. Each result traces back to the rules
        below and the numbers in the uploaded file.
      </PageIntro>

      <Panel
        title="Detected discrepancies"
        description={`${flagged.length} of ${items.length} products flagged, highest priority first`}
        bodyClassName=""
        actions={
          <div role="tablist" aria-label="Kind of discrepancy" className="seg">
            {GROUPS.map((g) => {
              const n = g.findings.length
                ? flagged.filter((i) => g.findings.includes(i.finding)).length
                : flagged.length;
              return (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={group === g.key}
                  onClick={() => setGroup(g.key)}
                  className="seg-item"
                >
                  {g.label}
                  <span className="num opacity-80">{n}</span>
                </button>
              );
            })}
          </div>
        }
      >
        <DiscrepancyList
          items={flagged.filter(
            (i) =>
              group === "all" ||
              GROUPS.find((g) => g.key === group)!.findings.includes(i.finding),
          )}
          currency={currency}
          openItem={openItem}
        />
      </Panel>

      <h2 className="pt-2 text-lg font-semibold">How a finding is reached</h2>
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
        <Panel
          title="1. Reconcile"
          description="What the store should hold if every transaction was posted"
        >
          <p className="rounded border border-line bg-paper/60 px-4 py-3 font-mono text-sm leading-relaxed">
            Expected stock = opening + received + valid returns − sold −
            transferred out − recorded adjustments
          </p>
          <p className="mt-3 text-ink-soft">
            Expected stock is compared with the{" "}
            <strong className="font-medium text-ink">system record</strong> and
            the <strong className="font-medium text-ink">physical count</strong>{" "}
            (shelf + backroom). An empty shelf alone is never treated as missing
            stock.
          </p>
          <p className="mt-2 text-sm text-ink-faint">
            Tolerance: differences of {settings?.tolerance_units ?? 0}{" "}
            {settings?.tolerance_units === 1 ? "unit" : "units"} or fewer are
            ignored. An administrator can change it in Settings.
          </p>
        </Panel>

        <Panel
          title="2. Classify"
          description="Checked in this order; the first match is the finding"
        >
          <ol className="list-decimal space-y-2 pl-5">
            {RULES.map((r) => (
              <li key={r.finding} className="pl-1">
                <span className="block text-ink-soft">{r.condition}</span>
                <FindingTag finding={r.finding} />
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title="3. Score"
          description="Five capped factors add up to a 0–100 ranking"
          className="lg:col-span-2"
          bodyClassName=""
        >
          <table className="w-full text-left">
            <thead className="border-b border-line bg-paper/60 text-sm text-ink-soft">
              <tr>
                <th className="px-4 py-2 font-medium sm:px-5">Factor</th>
                <th className="px-3 py-2 text-right font-medium">Max points</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">
                  Awarded when
                </th>
              </tr>
            </thead>
            <tbody>
              {FACTORS.map(([f, max, when]) => (
                <tr key={f} className="border-b border-line">
                  <td className="px-4 py-2 font-medium sm:px-5">
                    {f}
                    <span className="mt-0.5 block text-sm font-normal text-ink-soft sm:hidden">
                      {when}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">{max}</td>
                  <td className="hidden px-4 py-2 text-ink-soft sm:table-cell">
                    {when}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-sm text-ink-soft sm:px-5">
            High from {settings?.high_threshold ?? 70}, Medium from{" "}
            {settings?.medium_threshold ?? 40}, Low above 0. The score ranks
            what to count first; it is not a measured probability of loss.
          </p>
        </Panel>
      </div>

      {scenarios.length > 0 && (
        <Panel
          title="Labelled test scenarios"
          description={`${passed} of ${scenarios.length} synthetic scenarios produce the finding they were designed for`}
          bodyClassName=""
        >
          <ul className="divide-y divide-line">
            {scenarios.map(({ item, code, expected }) => {
              const ok = expected === item.finding;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openItem(item.id)}
                    className="grid w-full gap-x-4 gap-y-1 px-4 py-2.5 text-left hover:bg-paper/70 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{item.scenario}</span>
                      <span className="text-sm text-ink-soft">
                        {item.product_name} <ProductId id={item.product_id} />
                      </span>
                    </span>
                    <FindingTag finding={item.finding} />
                    <span
                      className={`flex items-center gap-1.5 text-sm font-medium ${ok ? "text-ok" : "text-critical"}`}
                    >
                      {ok ? (
                        <Check className="h-4 w-4" aria-hidden />
                      ) : (
                        <X className="h-4 w-4" aria-hidden />
                      )}
                      {ok ? "As designed" : "Unexpected"}
                      <span className="sr-only"> for {code}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <Panel
        title="Snapshot history"
        description="Every uploaded count, newest first"
        bodyClassName="overflow-x-auto"
      >
        <table className="w-full min-w-[640px] text-left">
          <thead className="border-b border-line bg-paper/60 text-sm text-ink-soft">
            <tr>
              <th className="px-4 py-2 font-medium sm:px-5">Count date</th>
              <th className="px-3 py-2 font-medium">File</th>
              <th className="px-3 py-2 text-right font-medium">
                Rows imported
              </th>
              <th className="px-3 py-2 text-right font-medium">Rejected</th>
              <th className="px-3 py-2 text-right font-medium">Flagged</th>
              <th className="px-3 py-2 text-right font-medium">
                Phantom suspects
              </th>
              <th className="px-4 py-2 text-right font-medium sm:px-5">
                Value at risk
              </th>
            </tr>
          </thead>
          <tbody>
            {[...runs].reverse().map((r, idx) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2 sm:px-5">
                  {formatDate(r.snapshot_date)}
                  {idx === 0 && (
                    <span className="ml-2 rounded-sm bg-brand-tint px-1.5 text-sm text-brand">
                      Current
                    </span>
                  )}
                </td>
                <td
                  className="max-w-[240px] truncate px-3 py-2 text-ink-soft"
                  title={r.source_filename}
                >
                  {r.source_filename}
                </td>
                <td className="px-3 py-2 text-right">
                  {formatNumber(r.total_products)}
                </td>
                <td
                  className={`px-3 py-2 text-right ${r.rows_rejected ? "text-critical" : ""}`}
                >
                  {r.rows_rejected}
                </td>
                <td className="px-3 py-2 text-right">{r.flagged_products}</td>
                <td className="px-3 py-2 text-right">{r.phantom_suspects}</td>
                <td className="px-4 py-2 text-right sm:px-5">
                  {formatMoney(r.value_at_risk, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

/** The finding-specific explanation (the first two reasons restate the numbers shown in the row). */
const why = (i: Item) =>
  i.reasons.length > 2 ? i.reasons.slice(2).join(" ") : i.reasons.join(" ");

function Gap({ value }: { value: number }) {
  return (
    <span
      className={
        value < 0
          ? "font-medium text-critical"
          : value > 0
            ? "text-amber"
            : "text-ink-faint"
      }
    >
      {formatSigned(value)}
    </span>
  );
}

function DiscrepancyList({
  items,
  currency,
  openItem,
}: {
  items: Item[];
  currency: string;
  openItem: (id: number) => void;
}) {
  if (items.length === 0)
    return (
      <p className="px-5 py-10 text-center text-ink-soft">
        No flagged products of this kind in this count.
      </p>
    );
  return (
    <>
      {/* Wide screens: one row per product, numbers in columns */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="data-table">
          <caption className="sr-only">
            Detected discrepancies with expected, recorded and counted stock
          </caption>
          <thead>
            <tr>
              <th scope="col" className="pl-5">
                Product and finding
              </th>
              <th scope="col" className="text-right">
                Expected
              </th>
              <th scope="col" className="text-right">
                System
              </th>
              <th scope="col" className="text-right">
                Counted
              </th>
              <th
                scope="col"
                className="text-right"
                title="System record minus expected stock"
              >
                Record vs expected
              </th>
              <th
                scope="col"
                className="text-right"
                title="Counted stock minus system record"
              >
                Count vs record
              </th>
              <th scope="col">Why it was flagged</th>
              <th scope="col" className="pr-5">
                Priority
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr
                key={i.id}
                className={`cursor-pointer ${i.priority === "High" && i.alert?.status !== "resolved" ? "shadow-[inset_3px_0_0_#B4312A]" : ""}`}
                onClick={() => openItem(i.id)}
              >
                <td className="max-w-[260px] pl-5 align-top">
                  <button
                    type="button"
                    className="text-left font-medium hover:text-brand hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      openItem(i.id);
                    }}
                  >
                    {i.product_name}
                  </button>
                  <span className="block">
                    <FindingTag finding={i.finding} />
                  </span>
                </td>
                <td className="num text-right align-top">
                  {formatNumber(i.expected_stock)}
                </td>
                <td className="num text-right align-top">
                  {formatNumber(i.recorded_stock)}
                </td>
                <td className="num text-right align-top">
                  {formatNumber(i.physical_stock)}
                  <span className="block text-sm text-ink-faint">
                    {i.shelf_count} + {i.backroom_count}
                  </span>
                </td>
                <td className="num text-right align-top">
                  <Gap value={i.record_gap} />
                </td>
                <td className="num text-right align-top">
                  <Gap value={i.physical_stock - i.recorded_stock} />
                </td>
                <td className="max-w-[360px] align-top text-sm text-ink-soft">
                  {why(i)}
                  {i.value_at_risk > 0 && (
                    <span className="mt-0.5 block text-ink-faint">
                      {formatMoney(i.value_at_risk, currency)} at risk
                      (estimate)
                    </span>
                  )}
                </td>
                <td className="pr-5 align-top">
                  <PriorityBadge priority={i.priority} score={i.score} />
                  <span className="mt-1 block">
                    <StatusBadge status={i.alert?.status ?? null} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow screens: one card per product */}
      <ul className="divide-y divide-line lg:hidden">
        {items.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => openItem(i.id)}
              className="block w-full px-4 py-3 text-left transition-colors duration-150 hover:bg-paper/50"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-medium">{i.product_name}</span>
                  <FindingTag finding={i.finding} />
                </span>
                <PriorityBadge priority={i.priority} score={i.score} />
              </span>
              <span className="num mt-2 grid grid-cols-3 gap-2 text-sm">
                <Figure
                  label="Expected"
                  value={formatNumber(i.expected_stock)}
                />
                <Figure label="System" value={formatNumber(i.recorded_stock)} />
                <Figure
                  label="Counted"
                  value={formatNumber(i.physical_stock)}
                />
              </span>
              <span className="mt-2 block text-sm text-ink-soft">{why(i)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-sm text-ink-faint sm:px-5">
        Expected = what the transactions say should be in store. System = the
        inventory record. Counted = shelf + backroom. A negative gap means fewer
        units than the record.
      </p>
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span>
      <span className="block text-ink-faint">{label}</span>
      <span className="block font-medium">{value}</span>
    </span>
  );
}
