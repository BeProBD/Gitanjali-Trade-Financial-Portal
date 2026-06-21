import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, fmtCurrency } from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";
import { Check, X, Loader2, GitPullRequest } from "lucide-react";
import { toast } from "sonner";

export default function CorrectionRequests() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["corrections"],
    queryFn: async () => (await api.get("/corrections")).data,
  });
  const items = data?.items || [];

  const review = async (id, status, applyChanges = false) => {
    try {
      await api.post(`/corrections/${id}/review`, { status, apply_changes: applyChanges });
      toast.success(`Correction ${status}`);
      qc.invalidateQueries({ queryKey: ["corrections"] });
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Correction Requests</h1>
        <p className="text-muted-foreground mt-1 text-sm">Review changes proposed by editors on locked (approved) entries.</p>
      </div>

      <Card className="border-border overflow-hidden">
        <Table>
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>Requested</TableHead>
              <TableHead>By</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Original</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Proposed</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-10"><Loader2 className="w-4 h-4 animate-spin inline-block" /></TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                <GitPullRequest className="w-6 h-6 mx-auto mb-2 opacity-40" /> No correction requests yet.
              </TableCell></TableRow>
            ) : items.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="text-xs num">{new Date(c.created_at).toLocaleString()}</TableCell>
                <TableCell className="text-xs">{c.requested_by_email}</TableCell>
                <TableCell className="text-xs capitalize">{c.entity_type} · {c.entity_id?.slice(0, 6)}</TableCell>
                <TableCell className="text-xs">
                  {c.transaction ? <span className="num">{fmtCurrency(c.transaction.amount, c.transaction.currency)}</span> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-xs max-w-xs"><div className="line-clamp-2">{c.reason}</div></TableCell>
                <TableCell className="text-xs">
                  {c.proposed_changes ? (
                    <pre className="bg-secondary/50 px-2 py-1 rounded text-[10px] max-w-[220px] overflow-auto">
                      {JSON.stringify(c.proposed_changes, null, 0)}
                    </pre>
                  ) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell><StatusBadge status={c.status} /></TableCell>
                <TableCell className="text-right">
                  {c.status === "pending" && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => review(c.id, "approved", true)} data-testid={`correction-approve-${c.id}`}>
                        <Check className="w-3.5 h-3.5 mr-1" /> Approve &amp; apply
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 text-xs hover:text-destructive" onClick={() => review(c.id, "rejected")} data-testid={`correction-reject-${c.id}`}>
                        <X className="w-3.5 h-3.5 mr-1" /> Reject
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
