// Thin fetch wrapper. Every failure becomes an ApiError with a sentence a
// store manager can act on; raw server errors never reach the screen.
import type {
  ChainIntelligenceReport,
  RecoveryReport,
  AlertUpdate,
  ChainRow,
  DailyList,
  R1Store,
  ShelfCheckInput,
  ShelfCheckRecord,
  ShelfCheckResult,
  ShelfSeries,
  AnalyseInput,
  AnalyseResult,
  AuthUser,
  HistoryPoint,
  Item,
  Run,
  Settings,
  SignInResult,
  Summary,
  UploadResult,
  RowError,
} from "../types";

export class ApiError extends Error {
  status: number;
  rowErrors: RowError[];
  constructor(message: string, status: number, rowErrors: RowError[] = []) {
    super(message);
    this.status = status;
    this.rowErrors = rowErrors;
  }
}

const BASE = import.meta.env.VITE_API_BASE ?? "";

/** Requests that take longer than this end with a readable message instead of waiting forever. */
export const REQUEST_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;
export const TIMEOUT_MESSAGE =
  "The server is taking too long to respond. Wait a moment and try again.";

// The sign-in token. Kept in memory here; useAuth mirrors it to sessionStorage so a reload
// in the same tab keeps you signed in, and closing the tab signs you out.
let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null, onExpired?: () => void) {
  authToken = token;
  onUnauthorized = onExpired ?? null;
}

function withAuth(init: RequestInit = {}): RequestInit {
  if (!authToken) return init;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${authToken}`);
  return { ...init, headers };
}

/** fetch() with a time limit. A caller's own signal still cancels the request silently. */
async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const outer = init.signal;
  const forward = () => ctrl.abort();
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener("abort", forward, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if (timedOut) throw new ApiError(TIMEOUT_MESSAGE, 0);
    if (outer?.aborted) throw err; // cancelled by the caller: let it handle that
    throw new ApiError(
      "Cannot reach the StockSentry server. Check your connection and try again.",
      0,
    );
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", forward);
  }
}

async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const res = await fetchWithTimeout(BASE + path, withAuth(init), timeoutMs);
  // A token that the server no longer accepts (expired, revoked): sign out locally.
  if (res.status === 401 && authToken && !path.startsWith("/api/auth/login"))
    onUnauthorized?.();
  if (!res.ok) {
    let message = `The server could not complete the request (error ${res.status}).`;
    let rowErrors: RowError[] = [];
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (body.detail?.message) {
        message = body.detail.message;
        rowErrors = body.detail.errors ?? [];
      }
    } catch {
      /* body was not JSON; keep the generic message */
    }
    if (res.status >= 500 && !message)
      message = "Something went wrong on the server. Try again.";
    throw new ApiError(message, res.status, rowErrors);
  }
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  signIn: (email: string, password: string) =>
    request<SignInResult>("/api/auth/login", json("POST", { email, password })),
  me: () => request<AuthUser>("/api/auth/me"),
  summary: () => request<Summary>("/api/summary"),
  items: () => request<Item[]>("/api/items"),
  runs: () => request<Run[]>("/api/runs"),
  history: (itemId: number, signal?: AbortSignal) =>
    request<HistoryPoint[]>(`/api/items/${itemId}/history`, { signal }),
  settings: () => request<Settings>("/api/settings"),
  saveSettings: (s: Settings) =>
    request<Settings>("/api/settings", json("PUT", s)),
  updateAlert: (alertId: number, body: AlertUpdate) =>
    request<Item>(`/api/alerts/${alertId}`, json("PATCH", body)),
  analyse: (row: AnalyseInput, signal?: AbortSignal) =>
    request<AnalyseResult>("/api/analyse", { ...json("POST", row), signal }),
  rerun: () =>
    request<{ message: string }>("/api/analysis/rerun", { method: "POST" }),
  resetDemo: () =>
    request<{ message: string }>("/api/demo/reset", { method: "POST" }),
  clearData: () =>
    request<{ message: string }>("/api/demo/clear", { method: "POST" }),
  // R1 daily shelf-check lists
  r1Stores: () => request<R1Store[]>("/api/r1/stores"),
  r1Dates: (storeId: string) =>
    request<string[]>(`/api/r1/stores/${encodeURIComponent(storeId)}/lists`),
  r1List: (
    storeId: string,
    day: string,
    mode: "official" | "fresh",
    signal?: AbortSignal,
  ) =>
    request<DailyList>(
      `/api/r1/stores/${encodeURIComponent(storeId)}/lists/${day}?mode=${mode}`,
      { signal },
    ),
  r1Intelligence: (
    end: string,
    days: number,
    format: string,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({ days: String(days) });
    if (end) params.set("end", end);
    if (format) params.set("store_format", format);
    return request<ChainIntelligenceReport>(`/api/r1/intelligence?${params}`, {
      signal,
    });
  },
  r1Recovery: (
    end: string,
    days: number,
    storeId: string,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({ days: String(days) });
    if (end) params.set("end", end);
    if (storeId) params.set("store_id", storeId);
    return request<RecoveryReport>(`/api/r1/recovery?${params}`, { signal });
  },
  r1Chain: (day: string) => request<ChainRow[]>(`/api/r1/chain/${day}`),
  r1Series: (
    storeId: string,
    skuId: string,
    end: string,
    signal?: AbortSignal,
  ) =>
    request<ShelfSeries>(
      `/api/r1/stores/${encodeURIComponent(storeId)}/skus/${encodeURIComponent(skuId)}/series?end=${end}&days=60`,
      { signal },
    ),
  r1Checks: (storeId: string) =>
    request<ShelfCheckRecord[]>(
      `/api/r1/shelf-checks?store_id=${encodeURIComponent(storeId)}&limit=50`,
    ),
  r1RecordCheck: (body: ShelfCheckInput) =>
    request<ShelfCheckResult>("/api/r1/shelf-checks", json("POST", body)),
  upload: (file: File, snapshotDate: string) => {
    const form = new FormData();
    form.append("file", file);
    if (snapshotDate) form.append("snapshot_date", snapshotDate);
    return request<UploadResult>(
      "/api/upload",
      { method: "POST", body: form },
      UPLOAD_TIMEOUT_MS,
    );
  },
};

/** Download a file from the API, surfacing server errors instead of saving an error page. */
export async function downloadFile(
  path: string,
  fallbackName: string,
): Promise<string> {
  const res = await fetchWithTimeout(
    BASE + path,
    withAuth(),
    UPLOAD_TIMEOUT_MS,
  );
  if (!res.ok) {
    let message = "The file could not be generated.";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
