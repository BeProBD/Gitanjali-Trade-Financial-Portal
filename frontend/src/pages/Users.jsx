import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { USERS } from "@/constants/testIds";
import { Plus, Trash2, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import StatusBadge from "@/components/StatusBadge";
import { useAuth, ROLES as AUTH_ROLES } from "@/context/AuthContext";

const ALL_ROLES = [
  { v: "super_admin",  l: "Super Admin" },
  { v: "branch_admin", l: "Branch Admin" },
  { v: "editor",       l: "Editor" },
];

export default function Users() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === AUTH_ROLES.SUPER_ADMIN;
  const ROLES = isSuperAdmin ? ALL_ROLES : ALL_ROLES.filter((r) => r.v === "editor");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ role: "editor", branch_code: isSuperAdmin ? "dhaka" : user?.branch_code });

  const { data: users = [] } = useQuery({ queryKey: ["users"], queryFn: async () => (await api.get("/users")).data });
  const { data: allBranches = [] } = useQuery({ queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data });
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);

  const save = async () => {
    try {
      await api.post("/users", form);
      toast.success("User created");
      setOpen(false);
      setForm({ role: "editor", branch_code: isSuperAdmin ? "dhaka" : user?.branch_code });
      qc.invalidateQueries({ queryKey: ["users"] });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed");
    }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this user?")) return;
    try { await api.delete(`/users/${id}`); toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["users"] }); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-6" data-testid={USERS.page}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Users & Roles</h1>
          <p className="text-muted-foreground mt-1 text-sm">Manage who has access to the portal and at what level.</p>
        </div>
        <Button onClick={() => setOpen(true)} data-testid={USERS.addBtn}><Plus className="w-4 h-4 mr-1.5" /> Invite user</Button>
      </div>

      <Card className="border-border overflow-hidden">
        <Table data-testid={USERS.table}>
          <TableHeader className="bg-secondary/40">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last login</TableHead>
              <TableHead className="text-right"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                <UsersIcon className="w-6 h-6 mx-auto mb-2 opacity-40" /> No users yet.
              </TableCell></TableRow>
            ) : users.map((u) => (
              <TableRow key={u.id} className="hover:bg-muted/40">
                <TableCell className="font-medium text-sm">{u.name}</TableCell>
                <TableCell className="text-xs">{u.email}</TableCell>
                <TableCell className="text-xs uppercase tracking-wide">{u.role.replace("_", " ")}</TableCell>
                <TableCell className="text-xs capitalize">{u.branch_code || "—"}</TableCell>
                <TableCell><StatusBadge status={u.is_active ? "approved" : "rejected"} /></TableCell>
                <TableCell className="text-xs num">{u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "—"}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del(u.id)} aria-label="Delete">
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
          <DialogHeader><DialogTitle>Invite user</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Name</Label><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Email</Label><Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Temporary password</Label><Input type="password" value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <div>
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.role !== "super_admin" && (
              <div>
                <Label>Branch</Label>
                <Select value={form.branch_code} onValueChange={(v) => setForm({ ...form, branch_code: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save}>Create</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
