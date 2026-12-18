import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Network } from "lucide-react";
import { PageIntro, Panel } from "../components/Common";
import {
  AnalyticsError,
  AnalyticsFilters,
  AnalyticsKpis,
  AnalyticsLoading,
  useAnalytics,
} from "../components/R1Analytics";
import { useAuth } from "../hooks/useAuth";
import { api } from "../services/api";
import type { ChainIntelligenceReport, ChainStoreRisk } from "../types";
import { formatMoney, formatNumber } from "../utils/format";

function tileTone(store: ChainStoreRisk) {
  if (!store.flagged_shelves) return "border-line bg-paper text-ink-faint";
  if (store.repeat_share_pct >= 50)
    return "border-critical-line bg-critical-tint text-critical";
  if (store.repeat_share_pct >= 25)
    return "border-amber-line bg-amber-tint text-amber";
  return "border-line bg-ok-tint text-ok";
}

function StoreHeatmap({ report }: { report: ChainIntelligenceReport }) {
  return (
    <Panel
      title="Store recurrence map"
      description="Select a store to inspect its morning list. Colour reflects repeat share, not confirmed losses."
    >
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-faint">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-ok-tint border border-line" />{" "}
          Under 25%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-tint border border-amber-line" />{" "}
          25–49.9%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-critical-tint border border-critical-line" />{" "}
          50% or more
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-paper border border-line" /> No
          candidates
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {report.stores.map((store) => (
          <Link
            key={store.store_id}
            to={`/shelf-checks?store=${store.store_id}&date=${report.end}`}
            className={`rounded border px-3 py-3 transition hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${tileTone(store)}`}
          >
            <p className="text-sm font-medium text-ink">{store.store_name}</p>
            <p className="text-sm text-ink-faint">
              {store.city} · {store.format}
            </p>
            <p className="num mt-2 text-xl font-semibold">
              {store.flagged_shelves ? `${store.repeat_share_pct}%` : "—"}
            </p>
            <p className="text-sm text-ink-soft">
              {store.repeat_shelves} of {store.flagged_shelves} repeated
            </p>
          </Link>
        ))}
      </div>
    </Panel>
  );
}

function CategoryTable({ report }: { report: ChainIntelligenceReport }) {
  return (
    <Panel
      title="Category recurrence"
      description="Unique flagged store–SKU pairs; repeat means flagged on at least two distinct days."
    >
      {report.categories.length === 0 ? (
        <p className="text-ink-soft">
          No suspected phantom or misplaced candidates in this window.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[420px]">
            <thead>
              <tr>
                <th>Category</th>
                <th className="text-right">Shelves</th>
                <th className="text-right">Repeat</th>
                <th>Repeat share</th>
              </tr>
            </thead>
            <tbody>
              {report.categories.map((row) => (
                <tr key={row.category}>
                  <td className="font-medium">{row.category}</td>
                  <td className="num text-right">
                    {formatNumber(row.flagged_shelves)}
                  </td>
                  <td className="num text-right">
                    {formatNumber(row.repeat_shelves)}
                  </td>
                  <td>
                    <div className="flex min-w-24 items-center gap-2">
                      <div className="h-2 w-16 overflow-hidden rounded-sm bg-paper">
                        <div
                          style={{ width: `${row.repeat_share_pct}%` }}
                          className="h-2 bg-brand"
                        />
                      </div>
                      <span className="num">{row.repeat_share_pct}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function CrossStoreTable({ report }: { report: ChainIntelligenceReport }) {
  return (
    <Panel
      title="Multi-store SKU patterns"
      description="Top 20 products by affected store count. Investigate common replenishment or catalogue processes; these are not proven root causes."
      bodyClassName=""
    >
      {!report.cross_store.length ? (
        <p className="p-5 text-ink-soft">
          No SKU is flagged in two or more stores during this window.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[560px]">
            <thead>
              <tr>
                <th>SKU</th>
                <th className="text-right">Stores</th>
                <th className="text-right">Flag days</th>
                <th>Investigate</th>
              </tr>
            </thead>
            <tbody>
              {report.cross_store.map((row) => (
                <tr key={row.sku_id}>
                  <td>
                    <p className="font-medium">{row.sku_name}</p>
                    <p className="text-xs text-ink-faint">
                      {row.sku_id} · {row.category}
                    </p>
                  </td>
                  <td className="num text-right">{row.store_count}</td>
                  <td className="num text-right">{row.flag_days}</td>
                  <td>
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-brand">
                        Affected stores
                      </summary>
                      <div className="mt-2 flex flex-col gap-1">
                        {row.store_ids.map((id) => (
                          <Link
                            key={id}
                            to={`/shelf-checks?store=${id}&date=${row.store_dates[id]}`}
                            className="link text-sm"
                          >
                            {report.stores.find(
                              (store) => store.store_id === id,
                            )?.store_name || id}
                          </Link>
                        ))}
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function ChainIntelligence() {
  const { user, checking } = useAuth();
  const allowed = !checking && user?.role !== "store_manager";
  const [end, setEnd] = useState("");
  const [days, setDays] = useState(14);
  const [format, setFormat] = useState("");
  const load = useCallback(
    (signal: AbortSignal) => api.r1Intelligence(end, days, format, signal),
    [end, days, format, user?.id],
  );
  const { data, error, loading, refresh } = useAnalytics(load, allowed);
  if (checking) return <AnalyticsLoading />;
  if (!allowed)
    return (
      <Panel title="Area manager access required">
        <p className="text-ink-soft">
          Your store manager role is limited to your own store.
        </p>
        <Link to="/recovery" className="btn-primary mt-4">
          View recovery tracker
        </Link>
      </Panel>
    );
  const cross = data?.cross_store[0];
  return (
    <div className="space-y-5">
      <PageIntro>
        Identify recurring shelf anomalies and cross-store SKU patterns from the
        official ranked lists, before assigning investigations.
      </PageIntro>
      <p className="border-l-2 border-amber bg-amber-tint px-3 py-2 text-sm text-ink">
        Synthetic R1 replay. Flags are model suspicions, not theft or confirmed
        stock loss.
      </p>
      <AnalyticsFilters
        period={data}
        end={end}
        onEnd={setEnd}
        days={days}
        onDays={setDays}
        options={[7, 14, 30]}
        refresh={refresh}
      >
        <label className="min-w-40">
          <span className="label">Store format</span>
          <select
            className="field w-full"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="">All formats</option>
            <option>Hyper</option>
            <option>Market</option>
            <option>Express</option>
          </select>
        </label>
      </AnalyticsFilters>
      {loading ? (
        <AnalyticsLoading />
      ) : error ? (
        <AnalyticsError
          message={error}
          refresh={refresh}
          next="/chain-intelligence"
        />
      ) : (
        data && (
          <>
            <AnalyticsKpis
              figures={[
                {
                  label: "Stores covered",
                  value: formatNumber(data.store_count),
                  note: `${formatNumber(data.covered_store_days)} store-days with ranked lists`,
                },
                {
                  label: "Repeated shelves",
                  value: formatNumber(data.repeat_shelves),
                  note: `Of ${formatNumber(data.flagged_shelves)} unique flagged shelves`,
                },
                {
                  label: "Cross-store SKUs",
                  value: formatNumber(data.cross_store_skus),
                  note: "Flagged in two or more stores",
                },
                {
                  label: "Daily margin at risk",
                  value: formatMoney(data.margin_at_risk_per_day_inr),
                  note: "Confidence-weighted estimate, selected morning",
                  tone: "text-amber",
                },
              ]}
            />
            {cross && (
              <Panel title="Priority investigation">
                <div className="flex gap-3 items-start">
                  <Network
                    className="h-5 w-5 shrink-0 text-brand mt-1"
                    aria-hidden
                  />
                  <div>
                    <p className="font-medium">
                      {cross.sku_name} was flagged in {cross.store_count} stores
                    </p>
                    <p className="mt-1 text-ink-soft">
                      Check shared product master, inventory feeds and
                      replenishment process before assuming a common cause.{" "}
                      {cross.repeat_shelves} store–SKU pairs were flagged
                      repeatedly.
                    </p>
                    <a
                      href="#cross-store-patterns"
                      className="link mt-2 inline-flex items-center gap-1 text-sm"
                    >
                      Review affected stores{" "}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </div>
                </div>
              </Panel>
            )}
            <StoreHeatmap report={data} />
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <CategoryTable report={data} />
              <section id="cross-store-patterns" className="min-w-0">
                <CrossStoreTable report={data} />
              </section>
            </div>
            <p className="text-sm text-ink-faint">
              {formatNumber(data.delisted_slots_excluded)} predicted delisted
              slots are excluded from phantom/misplaced counts. Repeat share is
              among flagged shelves, not all inventory. No confirmed outcome or
              hidden test label is used.
            </p>
          </>
        )
      )}
    </div>
  );
}
