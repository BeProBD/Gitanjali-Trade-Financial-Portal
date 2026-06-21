import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Wallet, ArrowLeft } from "lucide-react";

export default function ForgotPassword() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-md bg-foreground text-background grid place-items-center"><Wallet className="w-5 h-5" /></div>
          <div className="font-display text-base font-semibold tracking-tight">Gitanjali Trade</div>
        </div>

        {!sent ? (
          <Card className="p-6 border-border">
            <h1 className="font-display text-2xl font-semibold tracking-tight">Reset your password</h1>
            <p className="text-sm text-muted-foreground mt-1.5 mb-5">Enter your work email and we&apos;ll send a one-time reset link valid for 30 minutes.</p>
            <form onSubmit={submit} className="space-y-4" data-testid="forgot-password-form">
              <div className="space-y-1.5">
                <Label htmlFor="email">Work email</Label>
                <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-password-email" />
              </div>
              <Button type="submit" className="w-full" disabled={loading} data-testid="forgot-password-submit">
                {loading ? "Sending…" : "Send reset link"}
              </Button>
            </form>
          </Card>
        ) : (
          <Card className="p-6 border-border" data-testid="forgot-password-sent">
            <div className="w-10 h-10 rounded-full bg-[hsl(var(--brand-green))]/15 text-[hsl(var(--brand-green))] grid place-items-center mb-3">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-semibold tracking-tight">Check your inbox</h1>
            <p className="text-sm text-muted-foreground mt-1.5">If an account exists for <span className="font-medium text-foreground">{email}</span>, we&apos;ve sent a reset link. The link expires in 30 minutes.</p>
          </Card>
        )}

        <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
        </Link>
      </div>
    </div>
  );
}
