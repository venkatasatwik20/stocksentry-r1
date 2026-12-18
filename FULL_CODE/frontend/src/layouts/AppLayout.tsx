import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Activity,
  Network,
  Bell,
  ChevronRight,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ScanSearch,
  Search,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { usePersistentState } from "../hooks/usePersistentState";
import { Logo, ProductId } from "../components/Common";
import { ItemDrawer } from "../components/ItemDrawer";
import { PriorityBadge } from "../components/Badges";
import { useInventoryData } from "../hooks/useInventoryData";
import { ROLE_LABELS, useAuth } from "../hooks/useAuth";
import { formatDate } from "../utils/format";

// Grouped by what the user is doing: watching the store, working the data, configuring.
const NAV_GROUPS = [
  {
    label: "Monitor",
    links: [
      { to: "/overview", label: "Overview", icon: LayoutGrid },
      { to: "/shelf-checks", label: "Shelf checks", icon: ClipboardCheck },
      { to: "/recovery", label: "Recovery tracker", icon: Activity },
      { to: "/chain-intelligence", label: "Chain intelligence", icon: Network },
      { to: "/detection", label: "Detection Centre", icon: ScanSearch },
      { to: "/alerts", label: "Alerts", icon: ListChecks },
    ],
  },
  {
    label: "Data",
    links: [
      { to: "/inventory", label: "Inventory", icon: Package },
      { to: "/reports", label: "Reports", icon: FileText },
    ],
  },
  {
    label: "Configure",
    links: [{ to: "/settings", label: "Settings", icon: SettingsIcon }],
  },
];
const NAV = NAV_GROUPS.flatMap((g) =>
  g.links.map((l) => ({ ...l, group: g.label })),
);
const TITLES: Record<string, { title: string; group: string }> =
  Object.fromEntries(
    NAV.map((n) => [n.to, { title: n.label, group: n.group }]),
  );

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export function AppLayout() {
  const location = useLocation();
  const { user: navUser } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  // Desktop sidebar can shrink to an icon rail to give tables and charts more room.
  const [railOnly, setRailOnly] = usePersistentState("nav.collapsed", false);
  const { items, openItem, summary } = useInventoryData();
  const openAlertCount = items.filter(
    (i) => i.alert && i.alert.status !== "resolved",
  ).length;
  const page = TITLES[location.pathname];
  const title = page?.title ?? "Page not found";
  const run = summary?.run;

  useEffect(() => {
    setNavOpen(false);
    document.title = `${title} | StockSentry`;
  }, [location.pathname, title]);

  // Keep focused form fields visible above the on-screen keyboard on phones.
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (window.innerWidth < 768 && el.matches("input, textarea, select")) {
        window.setTimeout(
          () => el.scrollIntoView({ block: "center", behavior: "smooth" }),
          300,
        );
      }
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);

  const renderNav = (rail: boolean) => (
    <nav
      aria-label="Main"
      className={`on-dark flex flex-col gap-5 ${rail ? "px-2" : "px-3"}`}
    >
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {rail ? (
            <span className="sr-only">{group.label}</span>
          ) : (
            <p className="mb-1.5 px-3 text-sm text-ledger-300">{group.label}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.links
              .filter(
                ({ to }) =>
                  to !== "/chain-intelligence" ||
                  navUser?.role !== "store_manager",
              )
              .map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end
                    title={rail ? label : undefined}
                    aria-label={
                      rail
                        ? to === "/alerts" && openAlertCount > 0
                          ? `${label}, ${openAlertCount} open`
                          : label
                        : undefined
                    }
                    className={({ isActive }) =>
                      `relative flex min-h-[42px] items-center gap-3 rounded text-base font-medium transition-colors duration-150 ${rail ? "justify-center px-0" : "px-3"} ${
                        isActive
                          ? "bg-white/[0.12] text-white shadow-[inset_3px_0_0_#F5E8D0]"
                          : "text-ledger-300 hover:bg-white/[0.07] hover:text-white"
                      }`
                    }
                  >
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    {!rail && <span className="flex-1">{label}</span>}
                    {to === "/alerts" && openAlertCount > 0 && (
                      <span
                        aria-hidden={rail}
                        aria-label={
                          rail ? undefined : `${openAlertCount} open alerts`
                        }
                        className={`num rounded-sm bg-[#F5E8D0] px-1.5 text-sm font-semibold leading-5 text-ledger ${rail ? "absolute right-0.5 top-0.5 px-1 text-xs leading-4" : ""}`}
                      >
                        {openAlertCount}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
  const nav = renderNav(false);

  return (
    <div
      className={`min-h-[100dvh] lg:grid ${railOnly ? "lg:grid-cols-[68px_minmax(0,1fr)]" : "lg:grid-cols-[244px_minmax(0,1fr)]"}`}
    >
      <a
        href="#main"
        className="sr-only z-50 bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <div className="hidden bg-ledger lg:block">
        <aside className="sticky top-0 flex h-[100dvh] flex-col py-5">
          <div className={`mb-6 ${railOnly ? "flex justify-center" : "px-6"}`}>
            <Link
              to="/"
              aria-label="StockSentry home page"
              className="on-dark rounded"
            >
              <Logo compact={railOnly} />
            </Link>
          </div>
          {renderNav(railOnly)}
          <div className={`mt-auto ${railOnly ? "px-2" : "px-3"}`}>
            {!railOnly && run && (
              <div className="mb-3 rounded border border-white/15 px-3 py-2.5">
                <p className="text-sm text-ledger-300">Snapshot demo count</p>
                <p className="num mt-0.5 font-medium text-white">
                  {formatDate(run.snapshot_date)}
                </p>
                <p className="mt-0.5 text-sm text-ledger-300">
                  {run.total_products} products, {run.flagged_products} flagged
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setRailOnly((v) => !v)}
              className={`on-dark flex min-h-[40px] w-full items-center gap-3 rounded text-sm text-ledger-300 transition-colors duration-150 hover:bg-white/[0.07] hover:text-white ${railOnly ? "justify-center" : "px-3"}`}
              aria-label={railOnly ? "Expand menu" : "Collapse menu"}
              title={railOnly ? "Expand menu" : undefined}
            >
              {railOnly ? (
                <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />
              )}
              {!railOnly && "Collapse menu"}
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile navigation drawer */}
      {navOpen && (
        <div
          className="fixed inset-0 z-40 bg-ledger/40 lg:hidden"
          onClick={() => setNavOpen(false)}
        >
          <aside
            className="drawer-in flex h-[100dvh] w-72 max-w-[85vw] flex-col bg-ledger py-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between px-5">
              <Logo />
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                className="on-dark flex h-11 w-11 items-center justify-center rounded text-white hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-3 sm:px-6">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            className="btn-ghost h-11 w-11 shrink-0 px-0 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0">
            {page && (
              <nav aria-label="Breadcrumb" className="hidden sm:block">
                <ol className="flex items-center gap-1 text-sm text-ink-faint">
                  <li>{page.group}</li>
                  <li aria-hidden>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li aria-current="page" className="text-ink-soft">
                    {title}
                  </li>
                </ol>
              </nav>
            )}
            <h1 className="truncate text-lg font-semibold leading-6">
              {title}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <GlobalSearch />
            <Notifications openItem={openItem} />
            <AccountMenu />
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-3 py-4 focus:outline-none sm:px-6 sm:py-6"
        >
          <div className="mx-auto max-w-[1400px]">
            <Outlet />
          </div>
        </main>
      </div>
      <ItemDrawer />
    </div>
  );
}

function GlobalSearch() {
  const { items, openItem } = useInventoryData();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const ref = useOutsideClose(open || mobileOpen, () => {
    setOpen(false);
    setMobileOpen(false);
  });

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return items
      .filter(
        (i) =>
          i.product_name.toLowerCase().includes(t) ||
          i.product_id.toLowerCase().includes(t),
      )
      .slice(0, 6);
  }, [q, items]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    navigate(`/inventory?q=${encodeURIComponent(q.trim())}`);
    setOpen(false);
    setMobileOpen(false);
  }

  const form = (
    <form onSubmit={submit} role="search" className="relative w-full">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
        aria-hidden
      />
      <label htmlFor="global-search" className="sr-only">
        Search products by name or SKU
      </label>
      <input
        id="global-search"
        type="search"
        autoComplete="off"
        className="field pl-9"
        placeholder="Search name or SKU"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open && q.trim() && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded border border-line bg-surface shadow-pop">
          {matches.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-ink-soft">
              No products match “{q.trim()}”.
            </p>
          ) : (
            <ul>
              {matches.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      openItem(m.id);
                      setOpen(false);
                      setMobileOpen(false);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3 py-1.5 text-left hover:bg-paper"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{m.product_name}</span>
                      <ProductId id={m.product_id} />
                    </span>
                    <PriorityBadge priority={m.priority} />
                  </button>
                </li>
              ))}
              <li className="border-t border-line">
                <button
                  type="submit"
                  className="min-h-[40px] w-full px-3 text-left text-sm font-medium text-brand hover:bg-paper"
                >
                  Show all results in Inventory
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
    </form>
  );

  return (
    <div ref={ref}>
      <div className="hidden w-56 md:block lg:w-72">{form}</div>
      <button
        type="button"
        className="btn-ghost h-11 w-11 px-0 md:hidden"
        aria-label="Search products"
        onClick={() => setMobileOpen((v) => !v)}
      >
        <Search className="h-5 w-5" aria-hidden />
      </button>
      {mobileOpen && (
        <div className="absolute left-0 right-0 top-16 z-40 border-b border-line bg-surface p-3 md:hidden">
          {form}
        </div>
      )}
    </div>
  );
}

function Notifications({ openItem }: { openItem: (id: number) => void }) {
  const { items } = useInventoryData();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const urgent = items.filter(
    (i) => i.priority === "High" && i.alert && i.alert.status !== "resolved",
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn-ghost relative h-11 w-11 px-0"
        aria-label={`High-priority alerts: ${urgent.length} unresolved`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {urgent.length > 0 && (
          <span className="num absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-critical px-1 text-xs font-semibold text-white">
            {urgent.length}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed left-3 right-3 top-16 z-40 rounded border border-line bg-surface shadow-pop sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-1 sm:w-80">
          <p className="border-b border-line px-4 py-2.5 font-semibold">
            Unresolved high-priority alerts
          </p>
          {urgent.length === 0 ? (
            <p className="px-4 py-4 text-ink-soft">
              Nothing urgent. All high-priority alerts are resolved.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {urgent.map((i) => (
                <li key={i.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    className="block min-h-[44px] w-full px-4 py-2 text-left hover:bg-paper"
                    onClick={() => {
                      openItem(i.id);
                      setOpen(false);
                    }}
                  >
                    <span className="block font-medium">{i.product_name}</span>
                    <span className="block text-sm text-ink-soft">
                      {i.finding_label}, score {i.score}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="min-h-[44px] w-full border-t border-line px-4 text-left text-sm font-medium text-brand hover:bg-paper"
            onClick={() => {
              navigate("/alerts?priority=High");
              setOpen(false);
            }}
          >
            Open the alert list
          </button>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const ref = useOutsideClose(open, () => setOpen(false));

  if (!user) {
    return (
      <Link to="/signin" className="btn-secondary min-h-[40px] px-3">
        <LogIn className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">Sign in</span>
        <span className="sr-only sm:hidden">Sign in</span>
      </Link>
    );
  }
  const initials = (user.full_name || user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="flex h-11 items-center gap-2 rounded px-1.5 transition-colors duration-150 hover:bg-paper"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white"
          aria-hidden
        >
          {initials}
        </span>
        <span className="hidden text-left leading-tight xl:block">
          <span className="block max-w-[160px] truncate text-sm font-medium">
            {user.full_name || user.email}
          </span>
          <span className="block text-sm text-ink-faint">
            {ROLE_LABELS[user.role]}
          </span>
        </span>
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-64 rounded-md border border-line bg-surface py-1 shadow-pop"
        >
          <div className="border-b border-line px-4 py-2.5">
            <p className="truncate font-medium">
              {user.full_name || user.email}
            </p>
            <p className="truncate text-sm text-ink-soft">{user.email}</p>
            <p className="text-sm text-ink-faint">
              {ROLE_LABELS[user.role]}
              {user.store_id ? `, store ${user.store_id}` : ""}
            </p>
          </div>
          {user.role === "admin" && (
            <button
              role="menuitem"
              type="button"
              className="block min-h-[44px] w-full px-4 text-left hover:bg-paper"
              onClick={() => {
                navigate("/settings");
                setOpen(false);
              }}
            >
              Detection settings
            </button>
          )}
          <button
            role="menuitem"
            type="button"
            className="flex min-h-[44px] w-full items-center gap-2 px-4 text-left hover:bg-paper"
            onClick={() => {
              signOut();
              setOpen(false);
            }}
          >
            <LogOut className="h-4 w-4 text-ink-faint" aria-hidden />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
