import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, fmtNumber } from "@/lib/api";
import { Plus, Trash2, RefreshCw, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function FxRates() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), from_currency: "USD", to_currency: "BDT", rate: "" });

  const { data: base } = useQuery({ queryKey: ["fx-base"], queryFn: async () => (await api.get("/fx/base")).data });
  const { data } = useQuery({ queryKey: ["fx"], queryFn: async () => (await api.get("/fx?limit=200")).data });
  const items = data?.items || [];

  async function fetchSuggestion() {
    try {
      const { data } = await api.get(`/fx/suggest?from_currency=${form.from_currency}&to_currency=${form.to_currency || base?.base_currency || "BDT"}&date=${form.date}`);
      if (data.ok && data.rate) {
        setForm((f) => ({ ...f, rate: String(data.rate) }));
        toast.success(`Suggestion: ${form.from_currency} → ${form.to_currency} = ${data.rate}`);
      } else {
        toast.info("No suggestion available — enter manually");
      }
    } catch { toast.error("Suggestion service unavailable"); }
  }

  async function save() {
    if (!form.rate || isNaN(Number(form.rate))) return toast.error("Enter a valid rate");
    try {
      await api.post("/fx", { ...form, rate: Number(form.rate), source: "manual" });
      toast.success("Rate saved");
      setOpen(false); setForm({ date: new Date().toISOString().slice(0, 10), from_currency: "USD", to_currency: "BDT", rate: "" });
      qc.invalidateQueries({ queryKey: ["fx"] });
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  }

  async function del(id) {
    if (!window.confirm("Delete this rate?")) return;
    await api.delete(`/fx/${id}`);
    qc.invalidateQueries({ queryKey: ["fx"] });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">FX Rates</h1>
          <p className="text-muted-foreground mt-1 text-sm">Manual daily FX table — source of truth for currency conversion. Base: <span className="text-foreground font-medium">{base?.base_currency || "BDT"}</span>.</p>
        </div>
        <Button onClick={() => setOpen(true)} data-testid="fx-add-button"><Plus className="w-4 h-4 mr-1.5" /> Add rate</Button>
      </div>

      <Card className="border-border overflow-hidden">
        <Table>
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>From</TableHead>
              <TableHead></TableHead>
              <TableHead>To</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead>Source</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No FX rates yet. Add one to enable multi-currency reporting.</TableCell></TableRow>
            ) : items.map((r) => (
              <TableRow key={r.id} className="hover:bg-muted/40">
                <TableCell className="text-xs num">{r.date}</TableCell>
                <TableCell className="font-medium text-sm">{r.from_currency}</TableCell>
                <TableCell><ArrowRight className="w-3.5 h-3.5 text-muted-foreground" /></TableCell>
                <TableCell className="font-medium text-sm">{r.to_currency}</TableCell>
                <TableCell className="text-right num text-sm font-medium">{fmtNumber(r.rate)}</TableCell>
                <TableCell className="text-xs capitalize text-muted-foreground">{r.source}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del(r.id)} aria-label="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add daily FX rate</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>From currency</Label><Input maxLength={3} value={form.from_currency} onChange={(e) => setForm({ ...form, from_currency: e.target.value.toUpperCase() })} placeholder="USD" /></div>
              <div><Label>To currency</Label><Input maxLength={3} value={form.to_currency} onChange={(e) => setForm({ ...form, to_currency: e.target.value.toUpperCase() })} placeholder="BDT" /></div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label>Rate (1 {form.from_currency} = ? {form.to_currency})</Label>
                <Button type="button" size="sm" variant="ghost" onClick={fetchSuggestion} className="text-xs"><RefreshCw className="w-3 h-3 mr-1" /> Suggest</Button>
              </div>
              <Input type="number" step="0.0001" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} data-testid="fx-save-button">Save</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
