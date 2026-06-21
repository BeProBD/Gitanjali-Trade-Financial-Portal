import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { TX } from "@/constants/testIds";
import { Upload, X, Loader2 } from "lucide-react";

const PAYMENT_MODES = [
  { v: "cash", l: "Cash" },
  { v: "bank_transfer", l: "Bank Transfer" },
  { v: "card", l: "Card" },
  { v: "mobile_banking", l: "Mobile Banking" },
  { v: "cheque", l: "Cheque" },
];

const EXPENSE_CATS = ["Rent","Electricity","Salary","Internet","Software","Tax","Marketing","Travel","Maintenance","Miscellaneous"];

const PAYABLE_STATUS = ["pending","partial","paid","overdue"];
const RECV_STATUS = ["pending","partial","received","overdue"];

async function uploadToCloudinary(file) {
  const { data: sig } = await api.get(`/uploads/signature?folder=uploads/transactions&resource_type=auto`);
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.api_key);
  form.append("timestamp", sig.timestamp);
  form.append("signature", sig.signature);
  form.append("folder", sig.folder);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloud_name}/auto/upload`, {
    method: "POST", body: form,
  });
  if (!res.ok) throw new Error("Upload failed");
  const j = await res.json();
  return {
    public_id: j.public_id, secure_url: j.secure_url,
    resource_type: j.resource_type, original_filename: j.original_filename,
    bytes: j.bytes, format: j.format,
  };
}

export default function TransactionForm({ open, onClose, onSaved, kind, companies, branches, defaultCompanyId }) {
  const [form, setForm] = useState({});
  const [attachments, setAttachments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({
        date: new Date().toISOString().slice(0, 10),
        currency: "BDT",
        amount: "",
        payment_mode: "cash",
        company_id: defaultCompanyId || companies?.[0]?.id || "",
        branch_code: branches?.[0]?.code || "dhaka",
        status: kind === "payable" ? "pending" : kind === "receivable" ? "pending" : undefined,
        category: kind === "expense" ? "Miscellaneous" : undefined,
      });
      setAttachments([]);
    }
  }, [open, defaultCompanyId, companies, branches, kind]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const att = await uploadToCloudinary(file);
      setAttachments((a) => [...a, att]);
      toast.success("Attachment uploaded");
    } catch (err) {
      toast.error("Upload failed: " + (err.message || ""));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function removeAttachment(i) {
    setAttachments((a) => a.filter((_, idx) => idx !== i));
  }

  async function submit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
        attachments,
      };
      if (form.paid_amount !== undefined) payload.paid_amount = Number(form.paid_amount || 0);
      if (form.received_amount !== undefined) payload.received_amount = Number(form.received_amount || 0);
      await api.post(`/${kind}s`, payload);
      toast.success(`${kind[0].toUpperCase() + kind.slice(1)} added`);
      onSaved?.();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.detail || err.message;
      toast.error(typeof msg === "string" ? msg : "Failed to save");
    } finally {
      setSubmitting(false);
    }
  }

  const labels = {
    earning:    { title: "Add Earning",    primary: "client_name", primaryLabel: "Client Name",  showPurpose: true,  showPayment: true,  showCountry: true },
    expense:    { title: "Add Expense",    primary: "vendor",       primaryLabel: "Vendor",       showPurpose: true,  showPayment: true,  showCategory: true },
    payable:    { title: "Add Payable",    primary: "vendor",       primaryLabel: "Vendor",       showPurpose: true,  showDue: true,      showStatus: PAYABLE_STATUS, showPaid: true },
    receivable: { title: "Add Receivable", primary: "client_name",  primaryLabel: "Client Name",  showPurpose: true,  showDue: true,      showStatus: RECV_STATUS,   showRecv: true },
  }[kind];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-thin" data-testid={TX.form(kind)}>
        <DialogHeader>
          <DialogTitle className="font-display tracking-tight">{labels.title}</DialogTitle>
          <DialogDescription>Records are pending approval until reviewed by an admin.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <Label>Company</Label>
            <Select value={form.company_id} onValueChange={(v) => setForm((f) => ({ ...f, company_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
              <SelectContent>{companies?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Branch</Label>
            <Select value={form.branch_code} onValueChange={(v) => setForm((f) => ({ ...f, branch_code: v }))}>
              <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
              <SelectContent>{branches?.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Date</Label>
            <Input type="date" value={form.date || ""} onChange={set("date")} required />
          </div>
          <div className="space-y-1.5">
            <Label>Time (optional)</Label>
            <Input type="time" value={form.time || ""} onChange={set("time")} />
          </div>

          <div className="space-y-1.5">
            <Label>{labels.primaryLabel}</Label>
            <Input value={form[labels.primary] || ""} onChange={set(labels.primary)} required />
          </div>
          {labels.showCountry && (
            <div className="space-y-1.5">
              <Label>Country</Label>
              <Input value={form.country || ""} onChange={set("country")} placeholder="e.g. Bangladesh" />
            </div>
          )}
          {labels.showCategory && (
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{EXPENSE_CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {labels.showDue && (
            <div className="space-y-1.5">
              <Label>Due Date</Label>
              <Input type="date" value={form.due_date || ""} onChange={set("due_date")} />
            </div>
          )}

          {labels.showPurpose && (
            <div className="md:col-span-2 space-y-1.5">
              <Label>Purpose</Label>
              <Input value={form.purpose || ""} onChange={set("purpose")} required />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" step="0.01" value={form.amount || ""} onChange={set("amount")} required />
          </div>
          <div className="space-y-1.5">
            <Label>Currency</Label>
            <Input value={form.currency || "BDT"} onChange={set("currency")} />
          </div>

          {labels.showPayment && (
            <div className="space-y-1.5">
              <Label>Payment Mode</Label>
              <Select value={form.payment_mode} onValueChange={(v) => setForm((f) => ({ ...f, payment_mode: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_MODES.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {labels.showStatus && (
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{labels.showStatus.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {labels.showPaid && (
            <div className="space-y-1.5">
              <Label>Paid Amount</Label>
              <Input type="number" step="0.01" value={form.paid_amount || 0} onChange={set("paid_amount")} />
            </div>
          )}
          {labels.showRecv && (
            <div className="space-y-1.5">
              <Label>Received Amount</Label>
              <Input type="number" step="0.01" value={form.received_amount || 0} onChange={set("received_amount")} />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Ref No</Label>
            <Input value={form.ref_no || ""} onChange={set("ref_no")} placeholder="INV-12345" />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <Label>Notes</Label>
            <Textarea rows={3} value={form.notes || ""} onChange={set("notes")} />
          </div>

          <div className="md:col-span-2 space-y-2">
            <Label>Attachments</Label>
            <div className="flex flex-wrap gap-2">
              {attachments.map((a, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-md text-xs">
                  <a href={a.secure_url} target="_blank" rel="noreferrer" className="hover:underline truncate max-w-[180px]">
                    {a.original_filename || a.public_id}
                  </a>
                  <button type="button" onClick={() => removeAttachment(i)} className="text-muted-foreground hover:text-destructive">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-dashed border-border rounded-md text-xs cursor-pointer hover:bg-secondary/60">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploading ? "Uploading…" : "Upload file"}
                <input type="file" className="hidden" onChange={handleFile} accept="image/*,application/pdf" />
              </label>
            </div>
          </div>

          <div className="md:col-span-2 flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={submitting} data-testid={TX.submit(kind)}>
              {submitting ? "Saving…" : `Save ${kind}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
