// The R1 morning list: up to 20 shelves per store per day that the detector says to check,
// with the reason, the shelf's recent sales against system stock, and the check form.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActionGate, PageIntro, Panel, Skeleton } from "../components/Common";
import { useAuth } from "../hooks/useAuth";
import { useDialogFocus } from "../hooks/useDialogFocus";
import { useToast } from "../hooks/useToast";
import { ApiError, api } from "../services/api";
import type {
  ChainRow,
  CheckOutcome,
  DailyList,
  R1Store,
  ShelfCheckRecord,
  ShelfCheckResult,
  ShelfFlag,
  ShelfSeries,
  ShelfType,
} from "../types";
import {
  formatDate,
  formatMoney,
  formatNumber,
  previousBusinessDay,
} from "../utils/format";

const TYPE_LABEL: Record<ShelfType, string> = {
  phantom: "Stock not on shelf",
  misplaced: "Stock elsewhere in store",
  delisted: "Likely delisted",
};
const TYPE_DOT: Record<ShelfType, string> = {
  phantom: "bg-critical",
  misplaced: "bg-amber-fill",
  delisted: "bg-ink-faint",
};
const OUTCOME_LABEL: Record<CheckOutcome, string> = {
  phantom: "Stock missing: record was too high",
  misplaced: "Found in the backroom or wrong place",
  on_shelf: "On the shelf after all",
  delisted: "Product no longer sold here",
};

function errorText(e: unknown) {
  return e instanceof ApiError || e instanceof Error
    ? e.message
    : "Something went wrong.";
}

export function ShelfChecks() {
  const { user, can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [stores, setStores] = useState<R1Store[] | null>(null);
  const [dateOptions, setDateOptions] = useState<{
    storeId: string;
    dates: string[];
  } | null>(null);
  const [list, setList] = useState<DailyList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<ShelfFlag | null>(null);
  const [checks, setChecks] = useState<ShelfCheckRecord[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const requestedStore = params.get("store");
  const storeId =
    stores?.find((s) => s.store_id === requestedStore)?.store_id ??
    stores?.[0]?.store_id ??
    "";
  const dates = dateOptions?.storeId === storeId ? dateOptions.dates : [];
  const mode = params.get("mode") === "fresh" ? "fresh" : "official";
  const day =
    params.get("date") && dates.includes(params.get("date")!)
      ? params.get("date")!
      : (dates[dates.length - 1] ?? "");
  const store = stores?.find((s) => s.store_id === storeId);
  const currentList =
    list?.store_id === storeId && list.date === day && list.mode === mode
      ? list
      : null;

  const setParam = useCallback(
    (key: string, value: string | null) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          if (value === null) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  useEffect(() => {
    let active = true;
    setStores(null);
    setOpen(null);
    setList(null);
    setChecks(null);
    api.r1Stores().then(
      (available) => active && setStores(available),
      (e) => {
        if (!active) return;
        setError(errorText(e));
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!storeId) return;
    let active = true;
    setDateOptions(null);
    setList(null);
    setError(null);
    setLoading(true);
    setOpen(null);
    api.r1Dates(storeId).then(
      (available) => active && setDateOptions({ storeId, dates: available }),
      (e) => {
        if (!active) return;
        setError(errorText(e));
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [storeId]);

  useEffect(() => {
    setOpen(null);
  }, [storeId, day, mode]);

  useEffect(() => {
    if (!storeId || !day) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    api
      .r1List(storeId, day, mode, ctrl.signal)
      .then(
        (value) => !ctrl.signal.aborted && setList(value),
        (e) => !ctrl.signal.aborted && setError(errorText(e)),
      )
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [storeId, day, mode, reloadKey]);

  useEffect(() => {
    setChecks(null);
    if (!user || !storeId) return;
    let active = true;
    api.r1Checks(storeId).then(
      (values) => active && setChecks(values),
      () => active && setChecks(null),
    );
    return () => {
      active = false;
    };
  }, [user, storeId, reloadKey]);

  const dayIndex = dates.indexOf(day);
  const close = useCallback(() => setOpen(null), []);
  const recorded = useCallback(() => setReloadKey((k) => k + 1), []);

  return (
    <div className="space-y-5">
      <PageIntro>
        Each morning the detector ranks up to 20 shelves per store where the
        system shows stock but sales have stopped. Check them in order, record
        what you find, and the stock record is corrected.
      </PageIntro>

      <Panel
        title="Morning list"
        description={
          store ? `${store.store_name}, ${store.city}` : "Choose a store"
        }
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 sm:flex-none">
            <span className="label">Store</span>
            <select
              className="field w-full"
              value={storeId}
              onChange={(e) => {
                // Capture the selected value before React restores the controlled field.
                const selectedStore = e.currentTarget.value;
                setOpen(null);
                const next = new URLSearchParams(params);
                next.set("store", selectedStore);
                next.delete("date");
                setParams(next, { replace: true });
              }}
              disabled={!stores || stores.length < 2}
            >
              {stores?.map((s) => (
                <option key={s.store_id} value={s.store_id}>
                  {s.store_name} ({s.format})
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="label" id="day-label">
              Day
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="btn-secondary h-10 w-10 px-0"
                aria-label="Previous day"
                disabled={dayIndex <= 0}
                onClick={() => setParam("date", dates[dayIndex - 1])}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <select
                aria-labelledby="day-label"
                className="field w-[160px]"
                value={day}
                onChange={(e) => setParam("date", e.target.value)}
                disabled={!dates.length}
              >
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {formatDate(d)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary h-10 w-10 px-0"
                aria-label="Next day"
                disabled={dayIndex < 0 || dayIndex >= dates.length - 1}
                onClick={() => setParam("date", dates[dayIndex + 1])}
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <div role="radiogroup" aria-label="Which list" className="seg">
            {(["official", "fresh"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                className="seg-item"
                onClick={() => setParam("mode", m === "official" ? null : m)}
              >
                {m === "official"
                  ? "Ranked list"
                  : "Skip shelves checked this week"}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {error ? (
        <Panel title="The list could not be loaded">
          <p className="text-ink-soft" role="alert">
            {error}
          </p>
          {!user && (
            <p className="mt-2 text-sm">
              <Link to="/signin?next=/shelf-checks" className="link">
                Sign in
              </Link>{" "}
              if this server does not allow public reading.
            </p>
          )}
        </Panel>
      ) : loading || !currentList ? (
        <div className="panel space-y-2 p-5" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : (
        <ListPanel list={currentList} onOpen={setOpen} />
      )}

      {user && user.role !== "store_manager" && day && (
        <ChainPanel
          day={day}
          current={storeId}
          onPick={(id) => setParam("store", id)}
        />
      )}

      {user ? (
        <RecentChecks checks={checks} />
      ) : (
        <Panel title="Recorded checks">
          <ActionGate action="recordCheck" />
        </Panel>
      )}

      {open && currentList && (
        <CheckDrawer
          flag={open}
          storeId={currentList.store_id}
          day={currentList.date}
          canRecord={can("recordCheck")}
          onClose={close}
          onRecorded={recorded}
        />
      )}
    </div>
  );
}

function ListPanel({
  list,
  onOpen,
}: {
  list: DailyList;
  onOpen: (f: ShelfFlag) => void;
}) {
  return (
    <Panel
      title={`${list.items.length} shelves to check on ${formatDate(list.date)}`}
      description={`${list.n_new_today} new today. ${formatMoney(list.margin_at_risk_per_day_inr)} margin a day at risk if these shelves really are empty.`}
      bodyClassName=""
    >
      {list.items.length === 0 ? (
        <p className="p-5 text-ink-soft">
          {list.mode === "fresh"
            ? "Every flagged shelf was checked in the last week. Switch to the ranked list to see them."
            : "The detector flagged no shelves in this store on this day."}
        </p>
      ) : (
        <ol className="divide-y divide-line">
          {list.items.map((f) => (
            <li key={f.flag_id}>
              <button
                type="button"
                onClick={() => onOpen(f)}
                className="grid w-full grid-cols-[2rem_1fr_1fr] gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors duration-150 hover:bg-paper/60 sm:grid-cols-[2rem_minmax(0,1fr)_9rem_8rem] sm:px-5"
              >
                <span className="num pt-0.5 text-sm text-ink-faint">
                  {String(f.rank).padStart(2, "0")}
                </span>
                <span className="col-span-2 min-w-0 sm:col-span-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{f.sku_name}</span>
                    {f.new_today && (
                      <span className="rounded-sm border border-line-strong px-1.5 text-xs text-ink-soft">
                        New
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-sm text-ink-soft">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-[1px] ${TYPE_DOT[f.predicted_type]}`}
                      aria-hidden
                    />
                    {TYPE_LABEL[f.predicted_type]}
                    <span className="text-ink-faint">· {f.category}</span>
                  </span>
                  <span className="mt-1 block text-sm text-ink-faint">
                    {f.reason}
                  </span>
                </span>
                <span className="col-start-2 text-sm sm:col-start-auto sm:text-right">
                  <span className="num block text-ink">
                    {formatNumber(f.system_on_hand)} on record
                  </span>
                  <span className="num block text-ink-faint">
                    {formatNumber(f.days_without_sale)} days no sale
                  </span>
                </span>
                <span className="text-sm sm:text-right">
                  <span className="num block text-ink">
                    {formatMoney(f.margin_at_risk_per_day_inr)}/day
                  </span>
                  <span className="num block text-ink-faint">
                    {Math.round(f.confidence * 100)}% confidence
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function ChainPanel({
  day,
  current,
  onPick,
}: {
  day: string;
  current: string;
  onPick: (id: string) => void;
}) {
  const [rows, setRows] = useState<ChainRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setRows(null);
    setError(null);
    api.r1Chain(day).then(setRows, (e) => setError(errorText(e)));
  }, [day]);
  const sorted = useMemo(
    () =>
      rows &&
      [...rows].sort(
        (a, b) => b.margin_at_risk_per_day_inr - a.margin_at_risk_per_day_inr,
      ),
    [rows],
  );
  return (
    <Panel
      title="All stores"
      description={`Flags on ${formatDate(day)}, most margin at risk first`}
      bodyClassName=""
    >
      {error ? (
        <p className="p-5 text-ink-soft">{error}</p>
      ) : !sorted ? (
        <div className="p-5">
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table w-full min-w-[560px]">
            <caption className="sr-only">Flags per store</caption>
            <thead>
              <tr>
                <th scope="col" className="text-left">
                  Store
                </th>
                <th scope="col" className="text-right">
                  Shelves
                </th>
                <th scope="col" className="text-right">
                  New today
                </th>
                <th scope="col" className="text-right">
                  Margin at risk a day
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr
                  key={r.store_id}
                  aria-current={r.store_id === current ? "true" : undefined}
                  className={r.store_id === current ? "bg-brand-tint/50" : ""}
                >
                  <td>
                    <button
                      type="button"
                      className="link text-left"
                      onClick={() => onPick(r.store_id)}
                    >
                      {r.store_name}
                    </button>
                    <span className="block text-sm text-ink-faint">
                      {r.format}, {r.city}
                    </span>
                  </td>
                  <td className="num text-right">{r.n_flags}</td>
                  <td className="num text-right">{r.n_new_today}</td>
                  <td className="num text-right">
                    {formatMoney(r.margin_at_risk_per_day_inr)}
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

function RecentChecks({ checks }: { checks: ShelfCheckRecord[] | null }) {
  return (
    <Panel
      title="Recorded checks"
      description="The latest checks for this store"
      bodyClassName=""
    >
      {!checks ? (
        <div className="p-5">
          <Skeleton className="h-16" />
        </div>
      ) : checks.length === 0 ? (
        <p className="p-5 text-ink-soft">
          No checks recorded for this store yet. Open a shelf in the list to
          record one.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table w-full min-w-[520px]">
            <caption className="sr-only">Recorded shelf checks</caption>
            <thead>
              <tr>
                <th scope="col" className="text-left">
                  Day
                </th>
                <th scope="col" className="text-left">
                  SKU
                </th>
                <th scope="col" className="text-left">
                  Found
                </th>
                <th scope="col" className="text-right">
                  Shelf + backroom
                </th>
              </tr>
            </thead>
            <tbody>
              {checks.slice(0, 15).map((c) => (
                <tr key={c.check_id}>
                  <td className="num">{formatDate(c.business_date)}</td>
                  <td className="sku">{c.sku_id}</td>
                  <td>{OUTCOME_LABEL[c.outcome] ?? c.outcome}</td>
                  <td className="num text-right">
                    {c.shelf_count === null
                      ? "Not counted"
                      : `${c.shelf_count} + ${c.backroom_count ?? 0}`}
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

function CheckDrawer({
  flag,
  storeId,
  day,
  canRecord,
  onClose,
  onRecorded,
}: {
  flag: ShelfFlag;
  storeId: string;
  day: string;
  canRecord: boolean;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, panelRef, closeRef, onClose);
  const [series, setSeries] = useState<ShelfSeries | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setSeries(null);
    setSeriesError(null);
    // A morning alert must only show evidence available before that business day.
    api
      .r1Series(storeId, flag.sku_id, previousBusinessDay(day), ctrl.signal)
      .then(
        (history) => !ctrl.signal.aborted && setSeries(history),
        (e) => !ctrl.signal.aborted && setSeriesError(errorText(e)),
      );
    return () => ctrl.abort();
  }, [storeId, flag.sku_id, day]);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#0b1430]/35"
      onClick={onClose}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="check-title"
        className="drawer-in flex h-[100dvh] w-full max-w-[560px] flex-col bg-surface shadow-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id="check-title" className="text-lg font-semibold">
              {flag.sku_name}
            </h2>
            <p className="mt-0.5 text-sm text-ink-faint">
              <span className="sku">{flag.sku_id}</span> / {flag.category} /
              rank {flag.rank} on {formatDate(day)}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="btn-ghost -mr-2 h-11 w-11 px-0"
            aria-label="Close shelf details"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <section aria-label="Why it was flagged">
            <p className="flex items-center gap-2 text-sm font-medium">
              <span
                className={`h-2 w-2 rounded-[1px] ${TYPE_DOT[flag.predicted_type]}`}
                aria-hidden
              />
              {TYPE_LABEL[flag.predicted_type]},{" "}
              {Math.round(flag.confidence * 100)}% confidence
            </p>
            <p className="mt-1 text-ink-soft">{flag.reason}.</p>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-ink-faint">On record</dt>
                <dd className="num text-md text-ink">
                  {formatNumber(flag.system_on_hand)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-faint">Usual sales</dt>
                <dd className="num text-md text-ink">
                  {formatNumber(flag.usual_daily_sales, 1)}/day
                </dd>
              </div>
              <div>
                <dt className="text-ink-faint">At risk</dt>
                <dd className="num text-md text-ink">
                  {formatMoney(flag.margin_at_risk_per_day_inr)}/day
                </dd>
              </div>
            </dl>
          </section>
          <ShelfChart
            series={series}
            error={seriesError}
            through={previousBusinessDay(day)}
          />
          {canRecord ? (
            <CheckForm
              flag={flag}
              storeId={storeId}
              day={day}
              onRecorded={onRecorded}
            />
          ) : (
            <ActionGate action="recordCheck" />
          )}
        </div>
      </aside>
    </div>
  );
}

function ShelfChart({
  series,
  error,
  through,
}: {
  series: ShelfSeries | null;
  error: string | null;
  through: string;
}) {
  if (error)
    return (
      <p className="text-sm text-ink-soft">
        The shelf history could not be loaded: {error}
      </p>
    );
  if (!series) return <Skeleton className="h-48" />;
  const pts = series.points;
  const lastSale = [...pts].reverse().find((p) => p.units_sold > 0);
  const deliveries = series.events.filter((e) => e.type === "delivery").length;
  const lastStock = [...pts]
    .reverse()
    .find((point) => point.on_hand_eod !== null)?.on_hand_eod;
  return (
    <section aria-label="Sales and system stock, last 60 days">
      <h3 className="text-sm font-medium">
        Sales and system stock, last 60 days
      </h3>
      <p className="mt-0.5 text-sm text-ink-faint">
        {lastSale
          ? `Last sale on ${formatDate(lastSale.date)}`
          : "No sales in this window"}
        . {deliveries} deliveries. Evidence through {formatDate(through)}{" "}
        (before opening). Last recorded stock:{" "}
        {lastStock != null ? formatNumber(lastStock) : "unknown"} units.
      </p>
      <div className="mt-2 h-48" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={pts}
            margin={{ top: 6, right: 4, left: -18, bottom: 0 }}
          >
            <CartesianGrid stroke="#E4DDD0" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => d.slice(5)}
              tick={{ fill: "#5A6074", fontSize: 13 }}
              minTickGap={28}
              axisLine={{ stroke: "#C2B8A6" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "#5A6074", fontSize: 13 }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip
              labelFormatter={(d) => formatDate(String(d))}
              cursor={{ fill: "rgba(6,43,138,.05)" }}
            />
            <Bar
              dataKey="units_sold"
              name="Units sold"
              fill="#2A3150"
              barSize={4}
              isAnimationActive={false}
            />
            <Line
              dataKey="on_hand_eod"
              name="System stock"
              type="stepAfter"
              stroke="#A1342A"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex gap-4 text-sm text-ink-faint">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-[#2A3150]" aria-hidden /> Units sold
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-critical" aria-hidden /> System stock
        </span>
      </p>
    </section>
  );
}

function CheckForm({
  flag,
  storeId,
  day,
  onRecorded,
}: {
  flag: ShelfFlag;
  storeId: string;
  day: string;
  onRecorded: () => void;
}) {
  const { notify } = useToast();
  const [how, setHow] = useState<"count" | "outcome">("count");
  const [shelf, setShelf] = useState("");
  const [backroom, setBackroom] = useState("");
  const [outcome, setOutcome] = useState<CheckOutcome | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ShelfCheckResult | null>(null);

  const count = (v: string) => (/^\d{1,6}$/.test(v.trim()) ? Number(v) : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const body = {
      store_id: storeId,
      sku_id: flag.sku_id,
      business_date: day,
      flag_id: flag.flag_id,
      note: note.trim() || undefined,
    };
    if (how === "count") {
      const s = count(shelf);
      const b = count(backroom);
      if (s === null || b === null)
        return setError(
          "Enter whole numbers for both the shelf and the backroom (0 if empty).",
        );
      Object.assign(body, { shelf_count: s, backroom_count: b });
    } else {
      if (!outcome) return setError("Choose what you found.");
      Object.assign(body, { outcome });
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api.r1RecordCheck(body);
      setResult(res);
      notify("success", "Check recorded", flag.sku_name);
      onRecorded();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <section
        className="rounded-md border border-line bg-white p-4"
        aria-live="polite"
      >
        <h3 className="font-medium">
          Recorded: {OUTCOME_LABEL[result.outcome]}
        </h3>
        {result.engine && (
          <p className="mt-1 text-sm text-ink-soft">
            {result.engine.recommended_action}
          </p>
        )}
        <ul className="mt-2 space-y-1 text-sm text-ink-soft">
          {result.on_hand_before !== null &&
            result.on_hand_after !== result.on_hand_before && (
              <li className="num">
                System stock corrected from {result.on_hand_before} to{" "}
                {result.on_hand_after} units.
              </li>
            )}
          {result.reorder_suggestion && (
            <li className="num">
              Reorder {result.reorder_suggestion.cases} case
              {result.reorder_suggestion.cases === 1 ? "" : "s"} (
              {result.reorder_suggestion.units} units).
            </li>
          )}
          {result.margin_recovered_per_day_inr !== null && (
            <li className="num">
              {formatMoney(result.margin_recovered_per_day_inr)} margin a day
              recovered once the shelf is filled.
            </li>
          )}
        </ul>
      </section>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-3 rounded-md border border-line bg-white p-4"
    >
      <h3 className="font-medium">Record the check</h3>
      <div role="radiogroup" aria-label="How to record" className="seg">
        <button
          type="button"
          role="radio"
          aria-checked={how === "count"}
          className="seg-item"
          onClick={() => setHow("count")}
        >
          Enter counts
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={how === "outcome"}
          className="seg-item"
          onClick={() => setHow("outcome")}
        >
          Choose what I found
        </button>
      </div>
      {how === "count" ? (
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">Units on the shelf</span>
            <input
              className="field w-full"
              inputMode="numeric"
              value={shelf}
              onChange={(e) => setShelf(e.target.value)}
              maxLength={6}
            />
          </label>
          <label>
            <span className="label">Units in the backroom</span>
            <input
              className="field w-full"
              inputMode="numeric"
              value={backroom}
              onChange={(e) => setBackroom(e.target.value)}
              maxLength={6}
            />
          </label>
          <p className="col-span-2 text-sm text-ink-faint">
            The rules decide the outcome from the counts and correct the system
            record.
          </p>
        </div>
      ) : (
        <fieldset className="space-y-1.5">
          <legend className="sr-only">What did you find?</legend>
          {(Object.keys(OUTCOME_LABEL) as CheckOutcome[]).map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="outcome"
                value={o}
                checked={outcome === o}
                onChange={() => setOutcome(o)}
              />
              {OUTCOME_LABEL[o]}
            </label>
          ))}
        </fieldset>
      )}
      <label className="block">
        <span className="label">Note (optional)</span>
        <textarea
          className="field min-h-[64px] w-full py-2"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
        />
      </label>
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? "Recording…" : "Record check"}
      </button>
    </form>
  );
}
