// Flagged products and estimated stock at risk per category, from the current count.
import { Link } from "react-router-dom";
import type { Item } from "../types";
import { formatMoney } from "../utils/format";

export interface CategoryRow {
  category: string;
  products: number;
  flagged: number;
  units: number;
  value: number;
}

export function byCategory(items: Item[]): CategoryRow[] {
  const map = new Map<string, CategoryRow>();
  for (const i of items) {
    const row = map.get(i.category) ?? { category: i.category, products: 0, flagged: 0, units: 0, value: 0 };
    row.products += 1;
    if (i.score > 0) row.flagged += 1;
    row.units += i.unaccounted_units;
    row.value += i.value_at_risk;
    map.set(i.category, row);
  }
  return [...map.values()].sort((a, b) => b.value - a.value || b.flagged - a.flagged || a.category.localeCompare(b.category));
}

export function CategoryTable({ rows, currency, compact }: { rows: CategoryRow[]; currency: string; compact: boolean }) {
  const maxValue = Math.max(1, ...rows.map((r) => r.value));
  const shown = compact ? rows.slice(0, 5) : rows;
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <caption className="sr-only">Products, flagged products and estimated stock at risk per category</caption>
        <thead>
          <tr>
            <th scope="col" className="pl-4 sm:pl-5">Category</th>
            <th scope="col" className="text-right">Flagged</th>
            <th scope="col" className="w-[38%] pr-4 text-right sm:pr-5">At risk</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.category}>
              <td className="pl-4 sm:pl-5">
                <Link to={`/inventory?q=${encodeURIComponent(r.category)}`} className="font-medium hover:text-brand hover:underline">
                  {r.category}
                </Link>
                <span className="block text-sm text-ink-faint">{r.products} {r.products === 1 ? "product" : "products"}</span>
              </td>
              <td className="text-right">
                <span className={r.flagged ? "font-medium" : "text-ink-faint"}>{r.flagged}</span>
              </td>
              <td className="pr-4 sm:pr-5">
                <span className="num block text-right">{r.value ? formatMoney(r.value, currency) : "None"}</span>
                <span className="mt-1 block h-1.5 w-full rounded-sm bg-paper" aria-hidden>
                  <span className="block h-full rounded-sm bg-critical/80" style={{ width: `${(r.value / maxValue) * 100}%` }} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {compact && rows.length > shown.length && (
        <p className="px-4 py-2 text-sm text-ink-faint sm:px-5">{rows.length - shown.length} more categories with less at risk.</p>
      )}
    </div>
  );
}

