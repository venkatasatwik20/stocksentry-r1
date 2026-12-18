import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { ApiError } from "../services/api";
import { Logo } from "../components/Common";

/** Only same-app paths are followed after sign-in, never another site. */
function safeNext(raw: string | null): string {
  return raw && /^\/(?!\/)[\w\-/?=&.%]*$/.test(raw) ? raw : "/products";
}

export function SignIn() {
  const { signIn, user, expired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = safeNext(new URLSearchParams(location.search).get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Sign in | StockSentry";
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Sign-in failed. Try again.",
      );
      setPending(false);
    }
  }

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="on-dark hidden flex-col justify-between bg-ledger px-10 py-10 text-white lg:flex">
        <Link
          to="/"
          className="w-fit rounded"
          aria-label="StockSentry home page"
        >
          <Logo />
        </Link>
        <div className="max-w-md">
          <p className="text-[34px] font-medium leading-[1.15] tracking-[-0.03em]">
            Find the stock your system says you have, but your customers cannot
            buy.
          </p>
          <p className="mt-4 text-md text-ledger-300">
            Every alert shows the record, the transactions and the physical
            count side by side, so a store team knows where to look first.
          </p>
        </div>
        <p className="text-sm text-ledger-300">
          Signed-in users can update alerts and import counts. Admins can change
          detection settings.
        </p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Link
            to="/products"
            className="link inline-flex min-h-[44px] items-center gap-1.5 text-sm"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to the dashboard
          </Link>
          <span className="rounded-md bg-ledger p-1.5 lg:hidden">
            <Logo compact />
          </span>
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-xl font-semibold">Sign in to StockSentry</h1>
          <p className="mt-1 text-ink-soft">
            Use the account your administrator created for you.
          </p>

          {user && !pending && (
            <p className="mt-5 rounded border border-line bg-surface px-3 py-2 text-sm text-ink-soft">
              You are signed in as{" "}
              <span className="font-medium text-ink">{user.email}</span>.
              Signing in again switches account.
            </p>
          )}
          {expired && !user && (
            <p
              role="status"
              className="mt-5 border-l-2 border-amber bg-amber-tint px-3 py-2 text-sm text-ink"
            >
              Your sign-in has ended. Sign in again to continue.
            </p>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                aria-invalid={!!error}
                aria-describedby={error ? "signin-error" : undefined}
              />
            </div>
            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                className="field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={256}
                aria-invalid={!!error}
                aria-describedby={error ? "signin-error" : undefined}
              />
            </div>
            {error && (
              <p
                id="signin-error"
                role="alert"
                className="text-sm text-critical"
              >
                {error}
              </p>
            )}
            <button
              type="submit"
              className="btn-primary w-full"
              disabled={pending}
            >
              {pending ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="mt-6 text-sm text-ink-faint">
            Viewing the dashboard does not need an account when the server
            allows public reading. There is no self-service sign-up: an
            administrator creates accounts.
          </p>
        </div>
      </main>
    </div>
  );
}
