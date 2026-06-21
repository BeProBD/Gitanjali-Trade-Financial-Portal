/**
 * Re-usable Transaction List Page for Earnings/Expenses/Payables/Receivables.
 * Renders header, filters, table, pagination, and approve/reject/delete actions.
 */
import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StatusBadge from "@/components/StatusBadge";
import TransactionForm from "@/components/TransactionForm";
import BulkImportDialog from "@/components/BulkImportDialog";
import CorrectionRequestDialog from "@/components/CorrectionRequestDialog";
import { api, fmtCurrency, API_BASE, getStoredAuth } from "@/lib/api";
import { TX } from "@/constants/testIds";
import { Plus, Search, Check, X, Trash2, Paperclip, ChevronLeft, ChevronRight, Loader2, FileSpreadsheet } from "lucide-react";
import { useAuth, ROLES } from "@/context/AuthContext";
import { toast } from "sonner";

const PAGE_SIZE = 20;

export default function TransactionPage({ kind, title, subtitle, defaultCompanyId, hideCompany }) {
  const qc = useQueryClient();
  const { user, can } = useAuth();
  const isAdmin = can([ROLES.SUPER_ADMIN, ROLES.BRANCH_ADMIN]);
  const isEditor = user?.role === ROLES.EDITOR;
  const isBranchAdmin = user?.role === ROLES.BRANCH_ADMIN;
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [statusF, setStatusF] = useState("all");
  const [companyF, setCompanyF] = useState(defaultCompanyId || "all");
  const [branchF, setBranchF] = useState("all");
  const [open, setOpen] = useState(false);

  const params = useMemo(() => ({
    skip: page * PAGE_SIZE,
    limit: PAGE_SIZE,
    ...(search ? { search } : {}),
    ...(statusF !== "all" ? { status: statusF } : {}),
    ...(isEditor ? { mine: true } : {
      ...(companyF !== "all" ? { company_id: companyF } : {}),
      ...(branchF !== "all" ? { branch_code: branchF } : {}),
    }),
  }), [page, search, statusF, companyF, branchF, isEditor]);

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await api.get("/companies")).data });
  const { data: allBranches = [] } = useQuery({ queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data });
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);
  const { data, isLoading } = useQuery({
    queryKey: ["tx", kind, params],
    queryFn: async () => (await api.get(`/${kind}s`, { params })).data,
  });

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const companyMap = useMemo(() => Object.fromEntries(companies.map((c) => [c.id, c])), [companies]);

  const onSaved = () => qc.invalidateQueries({ queryKey: ["tx", kind] });

  const approve = async (id) => {
    try { await api.post(`/${kind}s/${id}/approve`); toast.success("Approved"); onSaved(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const reject = async (id) => {
    try { await api.post(`/${kind}s/${id}/reject`); toast.success("Rejected"); onSaved(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const del = async (id) => {
    if (!window.confirm("Delete this entry permanently?")) return;
    try { await api.delete(`/${kind}s/${id}`); toast.success("Deleted"); onSaved(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  // Status filter options per kind
  const statusOptions = useMemo(() => {
    if (kind === "payable") return ["pending","partial","paid","overdue"];
    if (kind === "receivable") return ["pending","partial","received","overdue"];
    return ["pending","approved","rejected"];
  }, [kind]);

  const partyKey = kind === "earning" || kind === "receivable" ? "client_name" : "vendor";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <BulkImportDialog kind={kind} />
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => {
              const auth = getStoredAuth();
              const qs = new URLSearchParams(Object.fromEntries(
                Object.entries(params).filter(([k, v]) => !["skip","limit"].includes(k) && v !== undefined)
              )).toString();
              fetch(`${API_BASE}/${kind}s/export.xlsx?${qs}`, { headers: { Authorization: `Bearer ${auth?.access_token}` } })
                .then(r => r.blob()).then(b => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(b); a.download = `${kind}s.xlsx`; a.click();
                });
            }} data-testid={`${kind}-export-button`}>
              <FileSpreadsheet className="w-4 h-4 mr-1.5" /> Export Excel
            </Button>
          )}
          <Button onClick={() => setOpen(true)} data-testid={TX.addBtn(kind)}>
            <Plus className="w-4 h-4 mr-1.5" /> Add {kind}
          </Button>
        </div>
      </div>

      <Card className="border-border">
        {/* Filters */}
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-border">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              data-testid={TX.search(kind)} placeholder={`Search ${kind}s…`}
              value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              className="pl-9"
            />
          </div>
          {!hideCompany && !isEditor && (
            <Select value={companyF} onValueChange={(v) => { setCompanyF(v); setPage(0); }}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Company" /></SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="all">All companies</SelectItem>
                {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {!isEditor && (
            <Select value={branchF} onValueChange={(v) => { setBranchF(v); setPage(0); }}>
              <SelectTrigger className="w-[140px]"><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>
                {!isBranchAdmin && <SelectItem value="all">All branches</SelectItem>}
                {branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={statusF} onValueChange={(v) => { setStatusF(v); setPage(0); }}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              {statusOptions.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto scrollbar-thin">
          <Table data-testid={TX.table(kind)}>
            <TableHeader className="bg-secondary/40">
              <TableRow>
                <TableHead className="w-[110px]">Date</TableHead>
                {!hideCompany && <TableHead>Company</TableHead>}
                <TableHead>Branch</TableHead>
                <TableHead className="capitalize">{partyKey.replace("_"," ")}</TableHead>
                <TableHead>Purpose</TableHead>
                {kind === "expense" && <TableHead>Category</TableHead>}
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[120px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={9} className="text-center py-10"><Loader2 className="w-4 h-4 animate-spin inline-block" /></TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={9} className="text-center py-10 text-sm text-muted-foreground">No {kind}s yet. Click &quot;Add {kind}&quot; to create the first record.</TableCell></TableRow>
              ) : items.map((it) => {
                const status = it.status || it.approval_status;
                return (
                  <TableRow key={it.id} data-testid={TX.row(kind, it.id)} className="hover:bg-muted/40">
                    <TableCell className="num text-xs">{it.date}</TableCell>
                    {!hideCompany && <TableCell className="text-xs">{companyMap[it.company_id]?.name || it.company_id?.slice(0, 8)}</TableCell>}
                    <TableCell className="text-xs capitalize">{it.branch_code}</TableCell>
                    <TableCell className="text-xs font-medium">{it[partyKey] || "—"}</TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center gap-1.5">
                        {it.purpose}
                        {it.attachments?.length > 0 && <Paperclip className="w-3 h-3 text-muted-foreground" />}
                      </div>
                    </TableCell>
                    {kind === "expense" && <TableCell className="text-xs">{it.category}</TableCell>}
                    <TableCell className="text-right num text-sm font-medium">{fmtCurrency(it.amount, it.currency)}</TableCell>
                    <TableCell><StatusBadge status={status} /></TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 justify-end">
                        {isAdmin && it.approval_status === "pending" && (
                          <>
                            <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-[hsl(var(--status-positive))]" onClick={() => approve(it.id)} data-testid={TX.approve(kind, it.id)} aria-label="Approve">
                              <Check className="w-3.5 h-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-[hsl(var(--status-negative))]" onClick={() => reject(it.id)} data-testid={TX.reject(kind, it.id)} aria-label="Reject">
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                        {it.approval_status === "approved" && (
                          <CorrectionRequestDialog entityType={kind} entityId={it.id} />
                        )}
                        {isAdmin && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del(it.id)} data-testid={TX.delete(kind, it.id)} aria-label="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between p-4 border-t border-border text-xs">
          <div className="text-muted-foreground">
            Showing <span className="text-foreground font-medium">{items.length}</span> of <span className="text-foreground font-medium">{total}</span> records
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span>Page {page + 1} of {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <TransactionForm
        kind={kind} open={open} onClose={() => setOpen(false)} onSaved={onSaved}
        companies={companies} branches={branches}
        defaultCompanyId={defaultCompanyId}
      />
    </div>
  );
}
