// Sign-in state. Reading is public when the server allows it (STOCKSENTRY_PUBLIC_READ);
// every change (alert updates, CSV import, settings) needs a signed-in user, and some need
// the admin role. The server enforces all of it; this only decides what the screens offer.
//
// The token lives in sessionStorage: it survives a reload in the same tab and is gone when
// the tab closes. It is a bearer token, so anything that can run script on this origin could
// read it; the strict Content-Security-Policy (no inline or third-party script) is what keeps
// that out.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setAuthToken } from "../services/api";
import type { AuthUser, Role } from "../types";

const KEY = "stocksentry:session";

/** What each action needs. Mirrors the backend's route dependencies. */
export const ACTION_ROLES = {
  updateAlert: ["admin", "area_manager", "store_manager"],
  recordCheck: ["admin", "area_manager", "store_manager"],
  importCount: ["admin", "area_manager", "store_manager"],
  changeSettings: ["admin"],
  rerunAnalysis: ["admin"],
  demoData: ["admin"],
} satisfies Record<string, Role[]>;
export type Action = keyof typeof ACTION_ROLES;

interface AuthContextValue {
  user: AuthUser | null;
  /** True until a stored token has been checked with the server. */
  checking: boolean;
  /** Set when the server ended the sign-in (expired or revoked token). */
  expired: boolean;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signOut: () => void;
  can: (action: Action) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStored(): { token: string; user: AuthUser } | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as { token: string; user: AuthUser }) : null;
  } catch {
    return null;
  }
}

function store(value: { token: string; user: AuthUser } | null) {
  try {
    if (value) window.sessionStorage.setItem(KEY, JSON.stringify(value));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the sign-in lasts until the page reloads */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [expired, setExpired] = useState(false);

  const clear = useCallback((wasExpired: boolean) => {
    setAuthToken(null);
    store(null);
    setUser(null);
    setExpired(wasExpired);
  }, []);

  const adopt = useCallback(
    (token: string, u: AuthUser) => {
      setAuthToken(token, () => clear(true));
      store({ token, user: u });
      setUser(u);
      setExpired(false);
    },
    [clear],
  );

  // A token from an earlier page load is checked once with the server before it is trusted.
  useEffect(() => {
    const saved = readStored();
    if (!saved) {
      setChecking(false);
      return;
    }
    setAuthToken(saved.token, () => clear(true));
    api
      .me()
      .then((u) => adopt(saved.token, u))
      .catch(() => clear(false))
      .finally(() => setChecking(false));
  }, [adopt, clear]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api.signIn(email, password);
      adopt(res.access_token, res.user);
      return res.user;
    },
    [adopt],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      checking,
      expired,
      signIn,
      signOut: () => clear(false),
      can: (action) => !!user && (ACTION_ROLES[action] as Role[]).includes(user.role),
    }),
    [user, checking, expired, signIn, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  area_manager: "Area manager",
  store_manager: "Store manager",
};
