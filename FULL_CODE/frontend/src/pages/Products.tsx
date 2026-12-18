// Products: every product in the latest snapshot, grouped by category.
// Each card's line chart loads and draws in when it scrolls into view, so the
// page fetches history only for the products a person actually looks at.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useInventoryData } from "../hooks/useInventoryData";
import { api } from "../services/api";
import {
  PageIntro,
  PageSkeleton,
  Panel,
  SyntheticNote,
} from "../components/Common";
import { FindingTag, PriorityBadge } from "../components/Badges";
import { EmptyState, LoadError } from "./EmptyState";
import { formatMoney, formatNumber, formatShortDate } from "../utils/format";
import type { HistoryPoint, Item } from "../types";

/** True once the element has been on screen. Browsers without IntersectionObserver show everything. */
function useSeen<T extends Element>(margin = "0px 0px -10% 0px") {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: margin },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, margin]);
  return [ref, seen] as const;
}

export function Products() {
  const { summary, items, settings, loading, error, openItem } =
    useInventoryData();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const categories = useMemo(
    () => [...new Set(items.map((i) => i.category))].sort(),
    [items],
  );
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = items.filter(
      (i) =>
        (category === "All" || i.category === category) &&
        (!q ||
          i.product_name.toLowerCase().includes(q) ||
          i.product_id.toLowerCase().includes(q)),
    );
    return categories
      .map((c) => ({
        category: c,
        items: shown.filter((i) => i.category === c),
      }))
      .filter((g) => g.items.length);
  }, [items, categories, category, query]);

  if (loading) return <PageSkeleton />;
  if (error && !summary) return <LoadError message={error} />;
  if (!summary?.has_data) return <EmptyState />;
  const currency = settings?.currency ?? "INR";

  return (
    <div className="space-y-6">
      <PageIntro>
        Every product in the latest count, by category. Scroll to see how each
        one&apos;s system record and counted stock moved across recent
        snapshots. Select a product for the full breakdown.
      </PageIntro>
      <SyntheticNote />
      <CategoryLines items={items} />

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Category" className="seg flex-wrap">
          {["All", ...categories].map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={category === c}
              onClick={() => setCategory(c)}
              className="seg-item"
            >
              {c}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or SKU"
          aria-label="Search products"
          className="field w-full max-w-xs"
        />
      </div>

      <p className="flex flex-wrap gap-4 text-sm text-ink-soft" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-brand" /> System
          record
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#F7941D]" /> Counted, across recent
          snapshots
        </span>
      </p>
      {groups.length === 0 && (
        <p className="text-ink-soft">No products match this filter.</p>
      )}
      {groups.map((g) => (
        <section
          key={g.category}
          aria-labelledby={`cat-${g.category}`}
          className="space-y-3"
        >
          <h2
            id={`cat-${g.category}`}
            className="font-display text-lg font-semibold"
          >
            {g.category}{" "}
            <span className="num text-sm font-normal text-ink-faint">
              {g.items.length} products
            </span>
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((item) => (
              <li key={item.id}>
                <ProductCard
                  item={item}
                  currency={currency}
                  onOpen={() => openItem(item.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Units sold and units on record per category, as lines that draw in when scrolled to. */
function CategoryLines({ items }: { items: Item[] }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const data = useMemo(() => {
    const m = new Map<
      string,
      { category: string; sold: number; record: number; counted: number }
    >();
    for (const i of items) {
      const row = m.get(i.category) ?? {
        category: i.category,
        sold: 0,
        record: 0,
        counted: 0,
      };
      row.sold += i.units_sold;
      row.record += i.recorded_stock;
      row.counted += i.physical_stock;
      m.set(i.category, row);
    }
    return [...m.values()].sort((a, b) => b.sold - a.sold);
  }, [items]);
  return (
    <Panel
      title="Sales and stock by category"
      description="Units in the latest snapshot. A gap between the record and counted lines is stock not located."
    >
      <div ref={ref} className="h-64">
        {seen && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 8, right: 24, left: 24, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#E6E5E0" />
              <XAxis
                dataKey="category"
                tick={{ fontSize: 12, fill: "#5F6680" }}
                axisLine={{ stroke: "#CFCDC6" }}
                tickLine={false}
                interval={0}
                angle={-20}
                textAnchor="end"
                height={52}
              />
              <YAxis
                tick={{ fontSize: 13, fill: "#5F6680" }}
                axisLine={false}
                tickLine={false}
                width={44}
                allowDecimals={false}
              />
              <Tooltip cursor={{ stroke: "#CFCDC6" }} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
              <Line
                dataKey="record"
                name="System record"
                type="monotone"
                stroke="#1F2B4D"
                strokeDasharray="6 4"
                strokeWidth={2}
                dot={false}
                animationDuration={900}
              />
              <Line
                dataKey="counted"
                name="Counted"
                type="monotone"
                stroke="#F7941D"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                animationDuration={1100}
              />
              <Line
                dataKey="sold"
                name="Sold"
                type="monotone"
                stroke="#5F6680"
                strokeWidth={2}
                dot={{ r: 3 }}
                animationDuration={1300}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </Panel>
  );
}

function ProductCard({
  item,
  currency,
  onOpen,
}: {
  item: Item;
  currency: string;
  onOpen: () => void;
}) {
  const [ref, seen] = useSeen<HTMLButtonElement>();
  const [points, setPoints] = useState<HistoryPoint[] | null>(null);
  useEffect(() => {
    if (!seen) return;
    const ctrl = new AbortController();
    api
      .history(item.id, ctrl.signal)
      .then(setPoints)
      .catch(() => !ctrl.signal.aborted && setPoints([]));
    return () => ctrl.abort();
  }, [seen, item.id]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      className="panel flex h-full w-full flex-col gap-3 p-4 text-left transition-colors hover:border-line-strong"
    >
      <div className="flex w-full items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-ink">{item.product_name}</p>
          <p className="text-sm text-ink-faint">
            <span className="num">SKU {item.product_id}</span> ·{" "}
            {formatMoney(item.unit_price, currency)}
          </p>
        </div>
        {item.priority !== "None" && (
          <PriorityBadge priority={item.priority} score={item.score} />
        )}
      </div>
      <Sparkline points={points} />
      <dl className="grid w-full grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-ink-faint">On record</dt>
          <dd className="num font-semibold">
            {formatNumber(item.recorded_stock)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-faint">Counted</dt>
          <dd
            className={`num font-semibold ${item.physical_stock < item.recorded_stock ? "text-critical" : ""}`}
          >
            {formatNumber(item.physical_stock)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-faint">Sold (week)</dt>
          <dd className="num font-semibold">{formatNumber(item.units_sold)}</dd>
        </div>
      </dl>
      <FindingTag finding={item.finding} />
    </button>
  );
}

const W = 300;
const H = 72;

/** Record (dashed navy) and counted (orange) across snapshots; a clip wipes left to right once loaded. */
function Sparkline({ points }: { points: HistoryPoint[] | null }) {
  const clip = `spark${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (points === null)
    return (
      <div
        className="h-[72px] w-full animate-pulse rounded bg-paper"
        aria-hidden
      />
    );
  if (points.length < 2)
    return (
      <p className="flex h-[72px] items-center text-sm text-ink-faint">
        First snapshot for this product.
      </p>
    );
  const max = Math.max(
    1,
    ...points.flatMap((p) => [p.recorded_stock, p.physical_stock]),
  );
  const x = (i: number) => 6 + (i * (W - 12)) / (points.length - 1);
  const y = (v: number) => 6 + (H - 12) * (1 - v / max);
  const path = (k: "recorded_stock" | "physical_stock") =>
    points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[k])}`).join(" ");
  const last = points[points.length - 1];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[72px] w-full"
      preserveAspectRatio="none"
      role="img"
      aria-label={`System record and counted stock over ${points.length} snapshots, latest ${formatShortDate(last.snapshot_date)}: record ${last.recorded_stock}, counted ${last.physical_stock}.`}
    >
      <clipPath id={clip}>
        <rect width={W} height={H} className="draw-in" />
      </clipPath>
      <line
        x1={0}
        x2={W}
        y1={H - 6}
        y2={H - 6}
        className="stroke-line"
        vectorEffect="non-scaling-stroke"
      />
      <g clipPath={`url(#${clip})`}>
        <path
          d={path("recorded_stock")}
          fill="none"
          stroke="#1F2B4D"
          strokeWidth={2}
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={path("physical_stock")}
          fill="none"
          stroke="#F7941D"
          strokeWidth={2.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </svg>
  );
}
