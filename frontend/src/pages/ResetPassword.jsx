import { useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wallet, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get("token") || "";
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (pw.length < 6) return setErr("Password must be at least 6 characters");
    if (pw !== pw2) return setErr("Passwords do not match");
    if (!token) return setErr("Missing reset token");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, password: pw });
      setDone(true);
      toast.success("Password updated — please sign in.");
      setTimeout(() => nav("/login"), 1800);
    } catch (e2) {
      setErr(e2.response?.data?.detail || "Reset failed");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-md bg-foreground text-background grid place-items-center"><Wallet className="w-5 h-5" /></div>
          <div className="font-display text-base font-semibold tracking-tight">Gitanjali Trade</div>
        </div>

        {done ? (
          <Card className="p-6 border-border">
            <div className="w-10 h-10 rounded-full bg-[hsl(var(--brand-green))]/15 text-[hsl(var(--brand-green))] grid place-items-center mb-3">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-semibold tracking-tight">Password updated</h1>
            <p className="text-sm text-muted-foreground mt-1.5">Redirecting you to sign in…</p>
          </Card>
        ) : (
          <Card className="p-6 border-border">
            <h1 className="font-display text-2xl font-semibold tracking-tight">Set a new password</h1>
            <p className="text-sm text-muted-foreground mt-1.5 mb-5">Choose a strong password you don&apos;t use anywhere else.</p>
            <form onSubmit={submit} className="space-y-4" data-testid="reset-password-form">
              <div className="space-y-1.5">
                <Label htmlFor="pw">New password</Label>
                <Input id="pw" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} data-testid="reset-password-input" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pw2">Confirm password</Label>
                <Input id="pw2" type="password" required value={pw2} onChange={(e) => setPw2(e.target.value)} data-testid="reset-password-confirm" />
              </div>
              {err && <div className="text-sm bg-destructive/10 text-destructive border border-destructive/30 rounded-md px-3 py-2">{err}</div>}
              <Button type="submit" className="w-full" disabled={loading} data-testid="reset-password-submit">
                {loading ? "Updating…" : "Update password"}
              </Button>
            </form>
          </Card>
        )}

        <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
        </Link>
      </div>
    </div>
  );
}
