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
import { Plus, Trash2, Boxes } from "lucide-react";
import { toast } from "sonner";
import { useAuth, ROLES } from "@/context/AuthContext";

export default function Assets({ defaultCompanyId, hideHeader }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const [open, setOpen] = useState(false);
  const [companyF, setCompanyF] = useState(defaultCompanyId || "all");
  const [form, setForm] = useState({
    purchase_date: new Date().toISOString().slice(0, 10),
    useful_life_months: 60,
    depreciation_method: "straight_line",
    salvage_value: 0,
    branch_code: user?.branch_code || "dhaka",
  });

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await api.get("/companies")).data });
  const { data: allBranches = [] } = useQuery({ queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data });
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);

  const params = useMemo(() => ({
    ...(companyF !== "all" ? { company_id: companyF } : {}),
  }), [companyF]);

  const { data } = useQuery({
    queryKey: ["assets", params],
    queryFn: async () => (await api.get("/assets", { params })).data,
  });
  const { data: totals } = useQuery({
    queryKey: ["asset-totals", params],
    queryFn: async () => (await api.get("/assets/summary/totals", { params })).data,
  });

  const items = data?.items || [];

  async function save() {
    try {
      await api.post("/assets", {
        ...form,
        company_id: form.company_id || defaultCompanyId || companies[0]?.id,
        purchase_cost: Number(form.purchase_cost),
        salvage_value: Number(form.salvage_value || 0),
        useful_life_months: Number(form.useful_life_months || 60),
      });
      toast.success("Asset added");
      setOpen(false);
      setForm({ purchase_date: new Date().toISOString().slice(0, 10), useful_life_months: 60, depreciation_method: "straight_line", salvage_value: 0, branch_code: user?.branch_code || "dhaka" });
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-totals"] });
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  }

  async function del(id) {
    if (!window.confirm("Delete this asset?")) return;
    await api.delete(`/assets/${id}`);
    qc.invalidateQueries({ queryKey: ["assets"] });
    qc.invalidateQueries({ queryKey: ["asset-totals"] });
  }

  return (
    <div className="space-y-6">
      {!hideHeader && (
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Fixed Assets</h1>
            <p className="text-muted-foreground mt-1 text-sm">Track purchase cost, useful life and straight-line depreciation.</p>
          </div>
          <div className="flex gap-2">
            {!defaultCompanyId && (
              <Select value={companyF} onValueChange={setCompanyF}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Company" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">All companies</SelectItem>
                  {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button onClick={() => setOpen(true)} data-testid="asset-add-button"><Plus className="w-4 h-4 mr-1.5" /> Add asset</Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <KPICard label="Asset count" value={totals?.count || 0} isCurrency={false} icon={Boxes} />
        <KPICard label="Purchase Cost" value={totals?.total_purchase_cost} />
        <KPICard label="Accum. Depreciation" value={totals?.accumulated_depreciation} accent="warning" />
        <KPICard label="Net Book Value" value={totals?.net_book_value} accent="green" />
      </div>

      <Card className="border-border overflow-hidden">
        <Table data-testid="assets-table">
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>Asset</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Purchased</TableHead>
              <TableHead className="text-right">Cost</TableHead>
              <TableHead className="text-right">Accum. Dep.</TableHead>
              <TableHead className="text-right">Book Value</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                <Boxes className="w-6 h-6 mx-auto mb-2 opacity-40" /> No assets yet.
              </TableCell></TableRow>
            ) : items.map((a) => (
              <TableRow key={a.id} className="hover:bg-muted/40">
                <TableCell className="font-medium text-sm">{a.name}</TableCell>
                <TableCell className="text-xs">{a.category || "—"}</TableCell>
                <TableCell className="text-xs capitalize">{a.branch_code}</TableCell>
                <TableCell className="text-xs num">{a.purchase_date}</TableCell>
                <TableCell className="text-right num">{fmtCurrency(a.purchase_cost)}</TableCell>
                <TableCell className="text-right num text-[hsl(var(--status-warning))]">{fmtCurrency(a.depreciation?.accumulated || 0)}</TableCell>
                <TableCell className="text-right num font-medium">{fmtCurrency(a.depreciation?.book_value || 0)}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del(a.id)} aria-label="Delete">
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
          <DialogHeader><DialogTitle>Add fixed asset</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Name</Label>
              <Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Office laptop — MacBook Pro" />
            </div>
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
            <div><Label>Category</Label><Input value={form.category || ""} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Electronics, Vehicle, Furniture…" /></div>
            <div><Label>Purchase date</Label><Input type="date" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} /></div>
            <div><Label>Cost</Label><Input type="number" step="0.01" value={form.purchase_cost || ""} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} /></div>
            <div><Label>Salvage value</Label><Input type="number" step="0.01" value={form.salvage_value} onChange={(e) => setForm({ ...form, salvage_value: e.target.value })} /></div>
            <div><Label>Useful life (months)</Label><Input type="number" value={form.useful_life_months} onChange={(e) => setForm({ ...form, useful_life_months: e.target.value })} /></div>
            <div>
              <Label>Depreciation</Label>
              <Select value={form.depreciation_method} onValueChange={(v) => setForm({ ...form, depreciation_method: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="straight_line">Straight-line</SelectItem>
                  <SelectItem value="none">None</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2"><Label>Serial / Identifier</Label><Input value={form.serial_no || ""} onChange={(e) => setForm({ ...form, serial_no: e.target.value })} /></div>
            <div className="col-span-2 flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} data-testid="asset-save-button">Save</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
