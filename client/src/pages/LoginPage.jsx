import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CalendarClock, Eye, EyeOff, Info, Loader2 } from "lucide-react";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const PREMADE_PASSWORD = "Theranostics123!";

const PREMADE_ACCOUNTS = [
  { role: "Admin", email: "admin@unitedtheranostics.com" },
  { role: "Doctor", email: "doctor@unitedtheranostics.com" },
  { role: "NMT", email: "nmt@unitedtheranostics.com" },
  { role: "Scan", email: "scan@unitedtheranostics.com" },
  { role: "Patient", email: "patient@unitedtheranostics.com" },
];

function AccountRow({ account, revealed, onToggle }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{account.role}</Badge>
          <span className="truncate text-xs text-muted-foreground">
            {account.email}
          </span>
        </div>
        {revealed ? (
          <div className="mt-1 text-xs">
            <span className="font-mono font-medium">{PREMADE_PASSWORD}</span>
            <span className="text-muted-foreground">
              {" "}
              · Passwords are shown for interview purposes only.
            </span>
          </div>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={revealed ? "Hide password" : "Show password"}
        aria-pressed={revealed}
        onClick={onToggle}
      >
        {revealed ? <EyeOff /> : <Eye />}
      </Button>
    </li>
  );
}

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [revealedAccount, setRevealedAccount] = useState(null);

  useEffect(() => {
    if (!loading && user) navigate(`/${user.role}`, { replace: true });
  }, [loading, user, navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const signedIn = await login(email.trim(), password);
      navigate(`/${signedIn.role}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <CalendarClock className="size-5" />
          </span>
          <div>
            <p className="font-heading text-base font-semibold leading-tight">
              United Theranostics
            </p>
            <p className="text-xs text-muted-foreground">Scheduling</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Use one of the premade accounts below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className="text-sm font-medium">
                  Email
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@unitedtheranostics.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="password" className="text-sm font-medium">
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Your password"
                    className="pr-9"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </div>
              ) : null}

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" /> Signing in...
                  </>
                ) : (
                  <>
                    Sign in <ArrowRight />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 border-t pt-4">
              <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Premade accounts
              </p>
              <ul className="flex flex-col gap-2">
                {PREMADE_ACCOUNTS.map((account) => (
                  <AccountRow
                    key={account.email}
                    account={account}
                    revealed={revealedAccount === account.email}
                    onToggle={() =>
                      setRevealedAccount((current) =>
                        current === account.email ? null : account.email
                      )
                    }
                  />
                ))}
              </ul>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Info className="size-3.5 shrink-0" />
                Select an account, then reveal its password with the eye icon.
              </p>
            </div>
          </CardContent>
        </Card>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Interview demonstration build · No sign-ups
        </p>
      </div>
    </main>
  );
}
