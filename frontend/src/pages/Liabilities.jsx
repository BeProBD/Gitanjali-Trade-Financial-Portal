import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, fmtCurrency } from "@/lib/api";
import KPICard from "@/components/KPICard";
import { Plus, Trash2, Landmark } from "lucide-react";
import { toast } from "sonner";
import StatusBadge from "@/components/StatusBadge";
import { useAuth, ROLES } from "@/context/AuthContext";

const KINDS = [
  { v: "loan",    l: "Loan" },
  { v: "lease",   l: "Lease" },
  { v: "accrued", l: "Accrued" },
  { v: "other",   l: "Other" },
];

export default function Liabilities({ defaultCompanyId, hideHeader }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const [open, setOpen] = useState(false);
  const [companyF, setCompanyF] = useState(defaultCompanyId || "all");
  const [form, setForm] = useState({
    start_date: new Date().toISOString().slice(0, 10),
    kind: "loan", branch_code: user?.branch_code || "dhaka", currency: "BDT", interest_rate: 0,
  });

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await api.get("/companies")).data });
  const { data: allBranches = [] } = useQuery({ queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data });
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);

  const params = useMemo(() => ({
    ...(companyF !== "all" ? { company_id: companyF } : {}),
  }), [companyF]);

  const { data } = useQuery({ queryKey: ["liabilities", params], queryFn: async () => (await api.get("/liabilities", { params })).data });
  const { data: totals } = useQuery({ queryKey: ["liab-totals", params], queryFn: async () => (await api.get("/liabilities/summary/totals", { params })).data });
  const items = data?.items || [];

  async function save() {
    try {
      await api.post("/liabilities", {
        ...form,
        company_id: form.company_id || defaultCompanyId || companies[0]?.id,
        principal: Number(form.principal),
        outstanding: Number(form.outstanding || form.principal),
        interest_rate: Number(form.interest_rate || 0),
      });
      toast.success("Liability added");
      setOpen(false);
      setForm({ start_date: new Date().toISOString().slice(0, 10), kind: "loan", branch_code: user?.branch_code || "dhaka", currency: "BDT", interest_rate: 0 });
      qc.invalidateQueries({ queryKey: ["liabilities"] });
      qc.invalidateQueries({ queryKey: ["liab-totals"] });
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  }

  async function del(id) {
    if (!window.confirm("Delete this liability?")) return;
    await api.delete(`/liabilities/${id}`);
    qc.invalidateQueries({ queryKey: ["liabilities"] });
    qc.invalidateQueries({ queryKey: ["liab-totals"] });
  }

  return (
    <div className="space-y-6">
      {!hideHeader && (
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Liabilities</h1>
            <p className="text-muted-foreground mt-1 text-sm">Loans, leases and other long-term obligations.</p>
          </div>
          <div className="flex gap-2">
            {!defaultCompanyId && (
              <Select value={companyF} onValueChange={setCompanyF}>
                <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">All companies</SelectItem>
                  {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button onClick={() => setOpen(true)} data-testid="liability-add-button"><Plus className="w-4 h-4 mr-1.5" /> Add liability</Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <KPICard label="Liability count"     value={totals?.count || 0} isCurrency={false} icon={Landmark} />
        <KPICard label="Total Principal"     value={totals?.total_principal} />
        <KPICard label="Outstanding (Active)" value={totals?.total_outstanding} accent="warning" />
      </div>

      <Card className="border-border overflow-hidden">
        <Table data-testid="liabilities-table">
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Lender</TableHead>
              <TableHead>Start</TableHead>
              <TableHead className="text-right">Principal</TableHead>
              <TableHead className="text-right">Outstanding</TableHead>
              <TableHead>Status</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                <Landmark className="w-6 h-6 mx-auto mb-2 opacity-40" /> No liabilities yet.
              </TableCell></TableRow>
            ) : items.map((l) => (
              <TableRow key={l.id} className="hover:bg-muted/40">
                <TableCell className="font-medium text-sm">{l.name}</TableCell>
                <TableCell className="text-xs capitalize">{l.kind}</TableCell>
                <TableCell className="text-xs">{l.lender || "—"}</TableCell>
                <TableCell className="text-xs num">{l.start_date}</TableCell>
                <TableCell className="text-right num">{fmtCurrency(l.principal, l.currency)}</TableCell>
                <TableCell className="text-right num font-medium">{fmtCurrency(l.outstanding, l.currency)}</TableCell>
                <TableCell><StatusBadge status={l.status === "active" ? "pending" : l.status === "paid" ? "paid" : "overdue"} /></TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del(l.id)} aria-label="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add liability</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label>Name</Label><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            {!defaultCompanyId && (
              <div>
                <Label>Company</Label>
                <Select value={form.company_id || ""} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent className="max-h-72">{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Branch</Label>
              <Select value={form.branch_code} onValueChange={(v) => setForm({ ...form, branch_code: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Kind</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{KINDS.map((k) => <SelectItem key={k.v} value={k.v}>{k.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Lender</Label><Input value={form.lender || ""} onChange={(e) => setForm({ ...form, lender: e.target.value })} /></div>
            <div><Label>Start date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
            <div><Label>End date</Label><Input type="date" value={form.end_date || ""} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
            <div><Label>Principal</Label><Input type="number" step="0.01" value={form.principal || ""} onChange={(e) => setForm({ ...form, principal: e.target.value })} /></div>
            <div><Label>Outstanding</Label><Input type="number" step="0.01" value={form.outstanding || ""} onChange={(e) => setForm({ ...form, outstanding: e.target.value })} /></div>
            <div><Label>Interest rate (%)</Label><Input type="number" step="0.01" value={form.interest_rate} onChange={(e) => setForm({ ...form, interest_rate: e.target.value })} /></div>
            <div><Label>Currency</Label><Input maxLength={3} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} /></div>
            <div className="col-span-2 flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} data-testid="liability-save-button">Save</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
