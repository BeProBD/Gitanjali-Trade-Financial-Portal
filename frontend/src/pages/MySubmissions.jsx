import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import TransactionPage from "./TransactionPage";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, fmtCurrency } from "@/lib/api";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const KINDS = ["earning", "expense", "payable", "receivable"];

export default function MySubmissions() {
  const [kind, setKind] = useState("earning");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">My Submissions</h1>
        <p className="text-muted-foreground mt-1 text-sm">Track every entry you submitted. Once approved, an entry locks — use &quot;Request correction&quot; on the original page to propose changes.</p>
      </div>

      <Tabs value={kind} onValueChange={setKind}>
        <TabsList className="bg-secondary">
          {KINDS.map((k) => <TabsTrigger key={k} value={k} className="capitalize">{k}s</TabsTrigger>)}
        </TabsList>
        {KINDS.map((k) => (
          <TabsContent key={k} value={k}>
            <MineTable kind={k} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function MineTable({ kind }) {
  const { data, isLoading } = useQuery({
    queryKey: ["mine", kind],
    queryFn: async () => (await api.get(`/${kind}s`, { params: { mine: true, limit: 200 } })).data,
  });
  const items = data?.items || [];
  return (
    <Card className="border-border overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left p-3">Date</th>
              <th className="text-left p-3">Purpose</th>
              <th className="text-right p-3">Amount</th>
              <th className="text-left p-3">Status</th>
              <th className="text-left p-3">Approval</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Loading…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No {kind}s submitted yet.</td></tr>
            ) : items.map((it) => (
              <tr key={it.id} className="border-t border-border hover:bg-muted/40">
                <td className="p-3 num text-xs">{it.date}</td>
                <td className="p-3 text-xs">{it.purpose}</td>
                <td className="p-3 text-right num">{fmtCurrency(it.amount, it.currency)}</td>
                <td className="p-3 text-xs capitalize">{it.status || "—"}</td>
                <td className="p-3 text-xs capitalize">
                  <span className={`px-2 py-0.5 rounded-full ${
                    it.approval_status === "approved" ? "bg-[hsl(var(--brand-green))]/15 text-[hsl(var(--brand-green))]" :
                    it.approval_status === "rejected" ? "bg-[hsl(var(--status-negative))]/15 text-[hsl(var(--status-negative))]" :
                    "bg-[hsl(var(--status-warning))]/15 text-[hsl(var(--status-warning))]"
                  }`}>{it.approval_status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
