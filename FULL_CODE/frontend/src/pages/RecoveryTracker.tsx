import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, ArrowRight, Activity, Lock } from "lucide-react";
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
import type {
  RecoveryItem,
  RecoveryReport,
  R1Store,
  FollowUpStatus,
} from "../types";
import { formatDate, formatMoney, formatNumber } from "../utils/format";

const OUTCOME = {
  phantom: "Phantom stock-out",
  misplaced: "Misplaced stock",
  on_shelf: "Stock found",
  delisted: "Delisted",
};
const STATUS: Record<FollowUpStatus, { label: string; tone: string }> = {
  sale_observed: { label: "Sale observed", tone: "bg-ok-tint text-ok" },
  no_sale_observed: {
    label: "No sale in 7 days",
    tone: "bg-critical-tint text-critical",
  },
  monitoring: { label: "Monitoring", tone: "bg-amber-tint text-amber" },
  awaiting_data: {
    label: "Awaiting sales data",
    tone: "bg-paper text-ink-soft",
  },
  not_applicable: { label: "Not applicable", tone: "bg-paper text-ink-faint" },
};

function ActionSummary({ item }: { item: RecoveryItem }) {
  if (item.outcome === "phantom")
    return (
      <>
        <span>
          {item.action_recorded
            ? "Stock record corrected"
            : "Correction pending"}
        </span>
        {item.reorder_cases !== null && (
          <p className="text-xs text-ink-faint">
            Suggested reorder: {item.reorder_cases} cases
          </p>
        )}
      </>
    );
  if (item.outcome === "misplaced")
    return (
      <span>
        {item.action_recorded ? "Relocation recorded" : "Relocation pending"}
      </span>
    );
  return (
    <span>
      {item.action_recorded ? "Record adjusted" : "No corrective entry"}
    </span>
  );
}

function CheckTable({ report }: { report: RecoveryReport }) {
  const [filter, setFilter] = useState("all");
  const items = report.items.filter(
    (row) =>
      filter === "all" ||
      (filter === "reflagged" ? row.reflagged : row.status === filter),
  );
  return (
    <Panel
      title="Shelf follow-up"
      description="Latest check per distinct store–SKU. Observations use the next seven available calendar days, ending no later than the selected date."
      bodyClassName=""
      actions={
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-faint">Follow-up</span>
          <select
            aria-label="Filter follow-up"
            className="field"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All checks</option>
            <option value="sale_observed">Sale observed</option>
            <option value="monitoring">Monitoring</option>
            <option value="awaiting_data">Awaiting data</option>
            <option value="no_sale_observed">No sale in 7 days</option>
            <option value="reflagged">Reflagged</option>
          </select>
        </label>
      }
    >
      {items.length === 0 ? (
        <p className="p-5 text-ink-soft">
          No checks match this filter. Choose another filter or period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[850px]">
            <thead>
              <tr>
                <th>Product / store</th>
                <th>Check date</th>
                <th>Finding and action</th>
                <th>Sales follow-up</th>
                <th className="text-right">Daily margin opportunity</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.check_id}>
                  <td>
                    <p className="font-medium">{item.sku_name}</p>
                    <p className="text-xs text-ink-faint">
                      {item.sku_id} · {item.store_name}
                    </p>
                    <Link
                      to={`/shelf-checks?store=${item.store_id}&date=${item.business_date}`}
                      className="link text-xs"
                    >
                      View list
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">
                    {formatDate(item.business_date)}
                  </td>
                  <td>
                    <p className="font-medium">{OUTCOME[item.outcome]}</p>
                    <div className="text-sm text-ink-soft">
                      <ActionSummary item={item} />
                    </div>
                  </td>
                  <td>
                    <span
                      className={`inline-block rounded-sm px-2 py-1 text-xs font-medium ${STATUS[item.status].tone}`}
                    >
                      {STATUS[item.status].label}
                    </span>
                    {item.status !== "not_applicable" && (
                      <p className="mt-1 text-xs text-ink-faint">
                        {item.observed_days}/7 days · {item.observed_units}{" "}
                        units sold
                      </p>
                    )}
                    {item.first_sale_date && (
                      <p className="text-xs text-ink-faint">
                        First sale: {formatDate(item.first_sale_date)}
                      </p>
                    )}
                    {item.reflagged && (
                      <p className="text-xs font-medium text-critical">
                        Reflagged in replay
                      </p>
                    )}
                  </td>
                  <td className="num text-right">
                    {item.estimated_daily_margin_inr === null
                      ? "—"
                      : formatMoney(item.estimated_daily_margin_inr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.checked_shelves > report.details_limit && (
        <p className="p-3 text-sm text-ink-faint">
          Showing the latest {report.details_limit} distinct shelves; KPI totals
          include the whole period.
        </p>
      )}
    </Panel>
  );
}

export function RecoveryTracker() {
  const { user, checking } = useAuth();
  const [end, setEnd] = useState("");
  const [days, setDays] = useState(30);
  const [store, setStore] = useState("");
  const [stores, setStores] = useState<R1Store[]>([]);
  const [storesError, setStoresError] = useState<string | null>(null);
  const storeId = user?.role === "store_manager" ? user.store_id || "" : store;
  useEffect(() => {
    let active = true;
    setStores([]);
    setStore("");
    setStoresError(null);
    if (user)
      api.r1Stores().then(
        (value) => {
          if (active) setStores(value);
        },
        () => {
          if (active) setStoresError("Store filters could not be loaded.");
        },
      );
    return () => {
      active = false;
    };
  }, [user?.id]);
  const load = useCallback(
    (signal: AbortSignal) => api.r1Recovery(end, days, storeId, signal),
    [end, days, storeId, user?.id],
  );
  const { data, error, loading, refresh } = useAnalytics(
    load,
    !!user && !checking,
  );
  if (checking) return <AnalyticsLoading />;
  return (
    <div className="space-y-5">
      <PageIntro>
        Close the loop on shelf checks: record the finding, track the corrective
        entry, and review subsequent sales and repeat flags.
      </PageIntro>
      <p className="border-l-2 border-amber bg-amber-tint px-3 py-2 text-sm text-ink">
        Synthetic historical replay. Sales after a recorded check are
        observations, not proof that an intervention caused revenue recovery.
      </p>
      {!user ? (
        <Panel title="Sign in to track recovery">
          <div className="flex flex-col items-start gap-4">
            <Lock className="h-7 w-7 text-brand" aria-hidden />
            <p className="max-w-xl text-ink-soft">
              Manager check records are private. Sign in to see your own store’s
              results, or the chain if your role permits.
            </p>
            <Link to="/signin?next=/recovery" className="btn-primary">
              Sign in
            </Link>
          </div>
        </Panel>
      ) : (
        <>
          <AnalyticsFilters
            period={data}
            end={end}
            onEnd={setEnd}
            days={days}
            onDays={setDays}
            options={[7, 14, 30, 60, 90]}
            refresh={refresh}
          >
            <label className="min-w-[200px] max-w-full flex-1 sm:flex-none">
              <span className="label">Store</span>
              <select
                className="field w-full"
                value={storeId}
                disabled={user.role === "store_manager"}
                onChange={(e) => setStore(e.target.value)}
              >
                {user.role !== "store_manager" && (
                  <option value="">All stores</option>
                )}
                {user.role === "store_manager" &&
                  !stores.some((item) => item.store_id === storeId) && (
                    <option value={storeId}>{storeId}</option>
                  )}
                {stores.map((item) => (
                  <option key={item.store_id} value={item.store_id}>
                    {item.store_name}
                  </option>
                ))}
              </select>
            </label>
          </AnalyticsFilters>
          {storesError && (
            <p role="status" className="text-sm text-amber">
              {storesError}
            </p>
          )}
          {loading ? (
            <AnalyticsLoading />
          ) : error ? (
            <AnalyticsError
              message={error}
              refresh={refresh}
              next="/recovery"
            />
          ) : (
            data && (
              <>
                <AnalyticsKpis
                  figures={[
                    {
                      label: "Shelves checked",
                      value: formatNumber(data.checked_shelves),
                      note: `${formatNumber(data.check_records)} check records; latest per shelf`,
                    },
                    {
                      label: "Confirmed issues",
                      value: formatNumber(data.confirmed_issues),
                      note: `${formatNumber(data.actions_recorded)} corrective entries recorded`,
                    },
                    {
                      label: "Subsequent sale",
                      value: formatNumber(data.sale_observed),
                      note: `${formatNumber(data.pending_monitoring)} pending observation`,
                      tone: "text-ok",
                    },
                    {
                      label: "Daily margin opportunity",
                      value: formatMoney(data.estimated_daily_margin_inr),
                      note: "Estimate at time of flag; not recovered cash",
                      tone: "text-amber",
                    },
                  ]}
                />
                {data.checked_shelves === 0 ? (
                  <Panel title="No recorded shelf checks">
                    <div className="flex items-start gap-3">
                      <ClipboardCheck
                        className="h-6 w-6 shrink-0 text-brand"
                        aria-hidden
                      />
                      <div>
                        <p className="font-medium">
                          Start with the morning list.
                        </p>
                        <p className="mt-1 text-ink-soft">
                          Choose a historical date, inspect a flagged shelf and
                          record the shelf counts or finding. Return here to see
                          the actual record and available follow-up.
                        </p>
                        <Link
                          to={`/shelf-checks?${storeId ? `store=${storeId}&` : ""}date=${data.end}`}
                          className="btn-primary mt-4"
                        >
                          Open shelf checks{" "}
                          <ArrowRight className="h-4 w-4" aria-hidden />
                        </Link>
                      </div>
                    </div>
                  </Panel>
                ) : (
                  <>
                    <Panel title="Follow-up summary">
                      <div className="grid gap-4 sm:grid-cols-3">
                        <div>
                          <p className="eyebrow">
                            No sale in seven observed days
                          </p>
                          <p className="num mt-1 text-xl font-semibold text-critical">
                            {formatNumber(data.no_sale_observed)}
                          </p>
                          <p className="text-sm text-ink-faint">
                            Review restock progress
                          </p>
                        </div>
                        <div>
                          <p className="eyebrow">Reflagged during replay</p>
                          <p className="num mt-1 text-xl font-semibold">
                            {formatNumber(data.reflagged)}
                          </p>
                          <p className="text-sm text-ink-faint">
                            Not proof of intervention failure
                          </p>
                        </div>
                        <div>
                          <p className="eyebrow">Average days to check</p>
                          <p className="num mt-1 text-xl font-semibold">
                            {data.average_days_to_check === null
                              ? "—"
                              : data.average_days_to_check}
                          </p>
                          <p className="text-sm text-ink-faint">
                            Business date minus linked flag date
                          </p>
                        </div>
                      </div>
                    </Panel>
                    <CheckTable report={data} />
                  </>
                )}
                <Panel title="How to interpret follow-up">
                  <div className="flex gap-3">
                    <Activity
                      className="h-5 w-5 shrink-0 text-brand"
                      aria-hidden
                    />
                    <p className="text-sm text-ink-soft">
                      A sale is counted only after the check date and within
                      seven days, using the original supplied sales history
                      through the report date. A relocation or inventory
                      correction records the manager’s action, not completed
                      restocking. The latest check per shelf prevents duplicate
                      opportunities from repeated counts. This view does not
                      modify the submitted predictions.
                    </p>
                  </div>
                </Panel>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
