import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { ScrollText } from "lucide-react";

const ACTIONS = ["", "create", "update", "delete", "approve", "reject", "login", "logout"];
const ENTITIES = ["", "earning", "expense", "payable", "receivable", "user", "company"];

export default function AuditLogs() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");

  const { data } = useQuery({
    queryKey: ["audit", action, entity],
    queryFn: async () => (await api.get("/audit-logs", {
      params: {
        ...(action ? { action } : {}),
        ...(entity ? { entity_type: entity } : {}),
        limit: 200,
      },
    })).data,
  });
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Audit Logs</h1>
          <p className="text-muted-foreground mt-1 text-sm">Immutable trail of every change made in the portal.</p>
        </div>
        <div className="flex gap-2">
          <Select value={action || "all"} onValueChange={(v) => setAction(v === "all" ? "" : v)}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder="Action" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              {ACTIONS.filter(Boolean).map((a) => <SelectItem key={a} value={a} className="capitalize">{a}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={entity || "all"} onValueChange={(v) => setEntity(v === "all" ? "" : v)}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Entity" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All entities</SelectItem>
              {ENTITIES.filter(Boolean).map((e) => <SelectItem key={e} value={e} className="capitalize">{e}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="border-border overflow-hidden">
        <Table>
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>By</TableHead>
              <TableHead>IP</TableHead>
              <TableHead>Summary</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                <ScrollText className="w-6 h-6 mx-auto mb-2 opacity-40" /> No audit events match.
              </TableCell></TableRow>
            ) : items.map((a) => (
              <TableRow key={a.id} className="hover:bg-muted/40">
                <TableCell className="text-xs num">{new Date(a.created_at).toLocaleString()}</TableCell>
                <TableCell className="text-xs uppercase tracking-wide">{a.action}</TableCell>
                <TableCell className="text-xs capitalize">{a.entity_type}</TableCell>
                <TableCell className="text-xs">{a.user_email || "—"}</TableCell>
                <TableCell className="text-xs num">{a.ip || "—"}</TableCell>
                <TableCell className="text-xs">{a.summary || `${a.action} ${a.entity_type}`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
