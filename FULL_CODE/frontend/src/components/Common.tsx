import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Lock } from "lucide-react";
import { useInventoryData } from "../hooks/useInventoryData";
import { useAuth, type Action } from "../hooks/useAuth";

/** The StockSentry mark and name. `tone` is the colour of the ground it sits on. */
export function Logo({
  compact = false,
  tone = "dark",
}: {
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <span className="flex items-center gap-2.5">
      {/* Three shelf rows; the middle one has a gap that is "on record" but not there. */}
      <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="6" className="fill-nav-accent" />
        <rect
          x="7"
          y="8"
          width="18"
          height="4"
          rx="1"
          className="fill-ledger"
        />
        <rect
          x="7"
          y="14"
          width="10"
          height="4"
          rx="1"
          className="fill-ledger"
        />
        <rect
          x="18.5"
          y="14.5"
          width="6"
          height="3"
          rx="0.5"
          fill="none"
          stroke="#A1342A"
          strokeWidth="1.1"
          strokeDasharray="1.6 1"
        />
        <rect
          x="7"
          y="20"
          width="18"
          height="4"
          rx="1"
          className="fill-ledger"
        />
      </svg>
      {!compact && (
        <span
          className={`text-[17px] font-semibold tracking-[-0.01em] ${tone === "dark" ? "text-white" : "text-ink"}`}
        >
          StockSentry
        </span>
      )}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="Loading inventory data"
    >
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = "",
  bodyClassName = "p-4 sm:p-5",
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <header className="panel-head">
        <div className="min-w-0">
          <h2 className="panel-title">{title}</h2>
          {description && (
            <p className="text-sm text-ink-faint">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Accessible modal confirmation (no browser confirm() dialogs). */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  tone = "primary",
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !pending && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending, onCancel]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1430]/45 p-4"
      onClick={() => !pending && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        className="w-full max-w-md rounded-md border border-line bg-surface p-5 shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p id="confirm-body" className="mt-2 text-ink-soft">
          {body}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            className="btn-secondary"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="button"
            className={tone === "danger" ? "btn-danger" : "btn-primary"}
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Labels synthetic demo data wherever it is shown (file name or SYN- product IDs). */
export function SyntheticNote({ filename }: { filename?: string }) {
  const { items } = useInventoryData();
  const synthetic =
    filename?.includes("synthetic") ||
    items.some((i) => i.product_id.startsWith("SYN-"));
  if (!synthetic) return null;
  return (
    <p className="border-l-2 border-amber bg-amber-tint px-3 py-2 text-sm text-ink">
      Showing synthetic demonstration data. It is not from a real store.
    </p>
  );
}

/** A product's own code (SKU). Synthetic demo codes ("SYN-…") are placeholders, so they are not shown. */
export function ProductId({ id }: { id: string }) {
  if (id.startsWith("SYN-")) return null;
  return <span className="sku">{id}</span>;
}

const ACTION_TEXT: Record<Action, string> = {
  updateAlert: "update alerts",
  recordCheck: "record shelf checks",
  importCount: "import a count",
  changeSettings: "change detection settings",
  rerunAnalysis: "re-run the analysis",
  demoData: "restore or clear data",
};

/**
 * Says why an action is not offered: not signed in (with a link that returns here),
 * or signed in with a role that the server would refuse. Renders nothing when allowed.
 */
export function ActionGate({
  action,
  className = "",
}: {
  action: Action;
  className?: string;
}) {
  const { user, can } = useAuth();
  const location = useLocation();
  if (can(action)) return null;
  const next = encodeURIComponent(location.pathname + location.search);
  return (
    <p className={`flex items-start gap-2 text-sm text-ink-soft ${className}`}>
      <Lock
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint"
        aria-hidden
      />
      {user ? (
        <span>
          Your role cannot {ACTION_TEXT[action]}. Ask an administrator.
        </span>
      ) : (
        <span>
          <Link to={`/signin?next=${next}`} className="link">
            Sign in
          </Link>{" "}
          to {ACTION_TEXT[action]}.
        </span>
      )}
    </p>
  );
}

/** Page intro: one sentence on what the page is for, and the page's own actions. */
export function PageIntro({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <p className="max-w-3xl text-ink-soft">{children}</p>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
