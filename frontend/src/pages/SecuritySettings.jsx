import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ShieldCheck, ShieldOff, Smartphone, Copy } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

export default function SecuritySettings() {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [enroll, setEnroll] = useState(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/auth/2fa/status").then((r) => setStatus(r.data));
  }, []);

  async function startEnroll() {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/2fa/enroll");
      setEnroll(data);
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
    finally { setLoading(false); }
  }

  async function verifyEnroll(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/2fa/verify", { code });
      toast.success("Two-factor authentication is now active");
      setEnroll(null); setCode("");
      const { data } = await api.get("/auth/2fa/status");
      setStatus(data);
    } catch (e) { toast.error(e.response?.data?.detail || "Invalid code"); }
    finally { setLoading(false); }
  }

  async function disable2fa() {
    const c = window.prompt("Confirm by entering your current authenticator code:");
    if (!c) return;
    setLoading(true);
    try {
      await api.post("/auth/2fa/disable", { code: c });
      toast.success("2FA disabled");
      const { data } = await api.get("/auth/2fa/status");
      setStatus(data);
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
    finally { setLoading(false); }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Security</h1>
        <p className="text-muted-foreground mt-1 text-sm">Manage two-factor authentication on your account ({user?.email}).</p>
      </div>

      <Card className="p-6 border-border" data-testid="security-2fa-card">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <div className={`w-10 h-10 rounded-md grid place-items-center ${status?.totp_enabled ? "bg-[hsl(var(--brand-green))]/15 text-[hsl(var(--brand-green))]" : "bg-secondary"}`}>
              {status?.totp_enabled ? <ShieldCheck className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
            </div>
            <div>
              <div className="font-display font-semibold tracking-tight">Two-factor authentication (TOTP)</div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {status?.totp_enabled
                  ? "Active — you'll be asked for a 6-digit code every time you sign in."
                  : "Add an extra layer of protection using Google Authenticator, 1Password, Authy, or any TOTP-compatible app."}
              </p>
            </div>
          </div>
          {status?.totp_enabled ? (
            <Button variant="outline" onClick={disable2fa} disabled={loading} data-testid="security-2fa-disable">Disable</Button>
          ) : (
            <Button onClick={startEnroll} disabled={loading || !!enroll} data-testid="security-2fa-enroll">Enable 2FA</Button>
          )}
        </div>

        {enroll && (
          <div className="mt-6 pt-6 border-t border-border grid md:grid-cols-2 gap-6">
            <div>
              <div className="text-sm font-medium mb-2 flex items-center gap-2"><Smartphone className="w-4 h-4" /> 1. Scan the QR code</div>
              <img src={`data:image/png;base64,${enroll.qr_png_base64}`} alt="QR" className="w-48 h-48 bg-white p-2 rounded-md border border-border" />
              <div className="mt-3 text-xs text-muted-foreground">Or paste this secret into your app:</div>
              <div className="mt-1 flex items-center gap-2">
                <code className="text-xs bg-secondary px-2 py-1 rounded font-mono break-all">{enroll.secret}</code>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { navigator.clipboard.writeText(enroll.secret); toast.success("Copied"); }}>
                  <Copy className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <div>
              <form onSubmit={verifyEnroll} className="space-y-3">
                <div className="text-sm font-medium">2. Enter the current code from your app</div>
                <div className="space-y-1.5">
                  <Label htmlFor="enroll-code" className="sr-only">Code</Label>
                  <Input id="enroll-code" inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\s/g, ""))} placeholder="123 456" className="text-center text-2xl tracking-[0.5em] font-mono" data-testid="security-2fa-code" />
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="security-2fa-verify">Verify &amp; activate</Button>
                <Button type="button" variant="ghost" className="w-full" onClick={() => setEnroll(null)}>Cancel</Button>
              </form>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
