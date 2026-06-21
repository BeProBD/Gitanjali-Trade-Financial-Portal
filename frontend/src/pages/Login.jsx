import { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api, setStoredAuth } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { AUTH } from "@/constants/testIds";
import { Wallet, Loader2, ArrowRight, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(e) {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      // Use raw API to handle 2FA challenge response shape
      const { data } = await api.post("/auth/login", { email, password: pw });
      if (data.requires_2fa) {
        setChallenge({ token: data.challenge_token, email: data.email });
      } else {
        setStoredAuth(data);
        window.location.href = "/dashboard";
      }
    } catch (e2) {
      setErr(e2.response?.data?.detail || "Invalid credentials");
    } finally { setLoading(false); }
  }

  async function submit2fa(e) {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      const { data } = await api.post("/auth/login/2fa", { challenge_token: challenge.token, code });
      setStoredAuth(data);
      window.location.href = "/dashboard";
    } catch (e2) {
      setErr(e2.response?.data?.detail || "Invalid 2FA code");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-5 bg-background">
      <div className="hidden lg:flex lg:col-span-3 relative overflow-hidden border-r border-border">
        <img src="https://images.unsplash.com/photo-1674981208693-de5a9c4c4f44?crop=entropy&cs=srgb&fm=jpg&w=1600&q=85" alt="Office tower" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#0F172A] via-[#0F172A]/85 to-[#0F172A]/40" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-white text-[#0F172A] grid place-items-center"><Wallet className="w-5 h-5" /></div>
            <div className="font-display text-lg font-semibold tracking-tight">Gitanjali Trade</div>
          </div>
          <div>
            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="font-display text-4xl xl:text-5xl font-semibold tracking-tight leading-tight max-w-xl">
              The financial nerve-centre of <span className="text-[#10B981]">11 companies</span> across Dhaka &amp; Khulna.
            </motion.h1>
            <p className="mt-4 text-white/70 max-w-md">Multi-company GL, branch-aware accounting, approval workflows and full audit trail — built for the daily pulse of an enterprise.</p>
            <div className="mt-8 grid grid-cols-3 gap-6 max-w-md">
              {[["11","Sub-companies"],["2","Branch offices"],["100%","Audited"]].map(([n,l]) => (
                <div key={l}><div className="font-display text-2xl font-semibold num">{n}</div><div className="text-xs text-white/60 mt-1">{l}</div></div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-2 flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">
          {!challenge ? (
            <>
              <div className="mb-8">
                <h2 className="font-display text-3xl font-semibold tracking-tight">Sign in</h2>
                <p className="text-sm text-muted-foreground mt-1.5">Access the Gitanjali Trade financial portal.</p>
              </div>
              <Card className="p-6 border-border">
                <form onSubmit={submit} className="space-y-4" data-testid={AUTH.loginForm}>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Work email</Label>
                    <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} data-testid={AUTH.emailInput} placeholder="you@gitanjalitrade.com" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="pw">Password</Label>
                      <Link to="/forgot-password" data-testid="login-forgot-link" className="text-xs text-muted-foreground hover:text-foreground">Forgot?</Link>
                    </div>
                    <Input id="pw" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} data-testid={AUTH.passwordInput} placeholder="••••••••" />
                  </div>
                  {err && <div data-testid={AUTH.error} className="text-sm bg-destructive/10 text-destructive border border-destructive/30 rounded-md px-3 py-2">{err}</div>}
                  <Button type="submit" className="w-full group" disabled={loading} data-testid={AUTH.submit}>
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span className="inline-flex items-center gap-2">Sign in <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" /></span>}
                  </Button>
                </form>
              </Card>
              <div className="mt-6 text-xs text-muted-foreground border-t border-border pt-4">
                <div className="font-medium mb-1 text-foreground">Default Super Admin (demo)</div>
                admin@gitanjalitrade.com · Admin@12345
              </div>
            </>
          ) : (
            <>
              <div className="mb-8">
                <div className="w-12 h-12 rounded-md bg-secondary grid place-items-center mb-4">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="font-display text-3xl font-semibold tracking-tight">Two-factor code</h2>
                <p className="text-sm text-muted-foreground mt-1.5">Enter the 6-digit code from your authenticator app for <span className="font-medium text-foreground">{challenge.email}</span>.</p>
              </div>
              <Card className="p-6 border-border">
                <form onSubmit={submit2fa} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="code">Authenticator code</Label>
                    <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} pattern="[0-9]{6,8}" required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\s/g, ""))} data-testid="login-2fa-input" placeholder="123 456" className="text-center text-2xl tracking-[0.5em] font-mono" />
                  </div>
                  {err && <div className="text-sm bg-destructive/10 text-destructive border border-destructive/30 rounded-md px-3 py-2">{err}</div>}
                  <Button type="submit" className="w-full" disabled={loading} data-testid="login-2fa-submit">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Verify & sign in"}
                  </Button>
                  <button type="button" onClick={() => { setChallenge(null); setCode(""); setErr(""); }} className="block mx-auto text-xs text-muted-foreground hover:text-foreground">
                    Use a different account
                  </button>
                </form>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
