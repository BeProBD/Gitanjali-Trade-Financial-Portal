/** Component used by transaction tables to allow editors to request a correction on an approved entry. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { GitPullRequest } from "lucide-react";

export default function CorrectionRequestDialog({ entityType, entityId, currentValues = {}, onDone }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [field, setField] = useState("");
  const [newValue, setNewValue] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const proposed = field && newValue ? { [field]: isNaN(Number(newValue)) ? newValue : Number(newValue) } : null;
      await api.post("/corrections", {
        entity_type: entityType, entity_id: entityId,
        reason, proposed_changes: proposed,
      });
      toast.success("Correction request sent for review");
      setOpen(false); setReason(""); setField(""); setNewValue("");
      onDone?.();
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Failed");
    } finally { setLoading(false); }
  }

  return (
    <>
      <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-[hsl(var(--brand-blue))]" onClick={() => setOpen(true)} aria-label="Request correction" data-testid={`correction-btn-${entityId}`}>
        <GitPullRequest className="w-3.5 h-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display tracking-tight">Request a correction</DialogTitle>
            <DialogDescription>This entry is locked. Describe the issue — your supervisor will review and apply changes if approved.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>Reason</Label>
              <Textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain what's wrong with this entry…" data-testid="correction-reason" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Field (optional)</Label>
                <Input value={field} onChange={(e) => setField(e.target.value)} placeholder="e.g. amount" />
              </div>
              <div>
                <Label>Suggested value</Label>
                <Input value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="e.g. 1500" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={loading}>{loading ? "Sending…" : "Send request"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
