import { useState, useEffect } from "react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { configureDatabase, supabase } from "@/lib/supabase";
import { Lock, Eye, EyeOff } from "lucide-react";

// Consume the fragment once. Never use a recovery session to open the dashboard.
function takeRecoveryLink() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (!params.has("access_token") && !params.has("refresh_token") &&
      !params.has("error") && params.get("type") !== "recovery") return null;
  window.history.replaceState(window.history.state, "", window.location.pathname);
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (params.get("type") !== "recovery" || !access_token || !refresh_token || params.has("error")) return false;
  return { access_token, refresh_token };
}

const Admin = () => {
  const [link, setLink] = useState<ReturnType<typeof takeRecoveryLink>>(takeRecoveryLink);
  const [recovery] = useState(() => link ? configureDatabase(false) : null);
  const [resetEmail, setResetEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState(window.location.search === "?reset=complete" ?
    "Password updated. Sign in with your new password." : "");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(link === false ? "Invalid or expired link. Request a new one." : "");

  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    if (link && recovery) {
      const auth = recovery.auth;
      let active = true;
      void (async () => {
        try {
          const { data, error } = await auth.setSession(link);
          if (error || !data.user?.email || data.user.app_metadata?.role !== "admin") throw new Error();
          if (active) setResetEmail(data.user.email);
        } catch {
          await auth.signOut({ scope: "local" }).catch(() => {});
          if (active) {
            setError("This admin reset link could not be verified. Request a new one.");
            setLink(null);
          }
        }
      })();
      return () => { active = false; };
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(session?.user.app_metadata?.role === "admin");
    });
    return () => data.subscription.unsubscribe();
  }, [link, recovery]);

  const requestReset = async () => {
    if (!supabase || busy) return;
    setError("");
    setNotice("");
    if (!email.trim()) return setError("Enter your email address first.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      setNotice("If the account exists, check your inbox for a new password reset link.");
    } catch {
      setError("Could not request a reset. Wait a minute and try again.");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recovery || !resetEmail || busy) return;
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const { error } = await recovery.auth.updateUser({ password });
      if (error) {
        setError(error.code === "same_password" ? "Choose a different password." :
          "Could not change the password. Try a stronger password or request a fresh link.");
        return;
      }
      await recovery.auth.signOut({ scope: "local" }).catch(() => {});
      window.location.replace("/admin?reset=complete");
    } catch {
      setError("Could not reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error || data.user?.app_metadata?.role !== "admin") {
        if (data.session) await supabase.auth.signOut({ scope: "local" });
        setError(error ? "Sign-in failed. Check your email and password or request a reset." :
          "This account does not have administrator access.");
      }
    } catch {
      setError("Cannot reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      alert("Sign-out failed. Please try again.");
      return;
    }
    setIsAuthenticated(false);
    setEmail("");
    setPassword("");
    setError("");
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center py-8">
          <div className="container mx-auto px-4 max-w-md">
            <Card>
              <CardHeader className="text-center">
                <div className="mx-auto mb-4 p-3 rounded-full bg-primary/10 w-fit">
                  <Lock className="h-8 w-8 text-primary" />
                </div>
                <CardTitle>{link ? "Reset admin password" : "Admin Access Required"}</CardTitle>
                <CardDescription>
                  {!supabase ? "Admin access requires Supabase configuration." : link ?
                    resetEmail || "Verifying your link…" : "Sign in with your administrator account"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {link ? <form onSubmit={changePassword} className="space-y-4">
                  <label htmlFor="new-password">New password (at least 12 characters)</label>
                  <Input id="new-password" type="password" autoComplete="new-password" minLength={12}
                    required value={password} onChange={e => setPassword(e.target.value)} />
                  <label htmlFor="confirm-password">Confirm password</label>
                  <Input id="confirm-password" type="password" autoComplete="new-password" required
                    value={confirm} onChange={e => setConfirm(e.target.value)} />
                  {error && <p role="alert" className="text-destructive">{error}</p>}
                  <Button disabled={!resetEmail || busy} type="submit" className="w-full">Save new password</Button>
                  <a className="block text-center text-primary" href="/admin">Back to sign in</a>
                </form> : <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="email" className="text-sm font-medium">Email</label>
                    <Input id="email" type="email" autoComplete="username" required
                      value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="password" className="text-sm font-medium">
                      Password
                    </label>
                    <div className="relative">
                      <Input
                        id="password"
                        autoComplete="current-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter admin password"
                        className="pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  
                  {error && (
                    <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
                      {error}
                    </div>
                  )}
                  
                  <Button disabled={!supabase || busy} type="submit" className="w-full">
                    Access Admin Dashboard
                  </Button>
                  <Button type="button" variant="link" disabled={!supabase || busy} onClick={requestReset}>
                    Forgot password?
                  </Button>
                  {notice && <p role="status">{notice}</p>}
                </form>}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
            <h1 className="text-xl sm:text-2xl font-bold">Admin Dashboard</h1>
            <Button 
              onClick={handleLogout}
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
            >
              Logout
            </Button>
          </div>
          <AdminDashboard />
        </div>
      </main>
    </div>
  );
};

export default Admin;
