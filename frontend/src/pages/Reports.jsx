import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, fmtCurrency, API_BASE, getStoredAuth } from "@/lib/api";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useAuth, ROLES } from "@/context/AuthContext";

const PERIODS = [
  { v: "daily",     l: "Daily" },
  { v: "weekly",    l: "Weekly" },
  { v: "monthly",   l: "Monthly" },
  { v: "quarterly", l: "Quarterly" },
  { v: "yearly",    l: "Yearly" },
];

export default function Reports() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const [period, setPeriod] = useState("monthly");
  const [companyId, setCompanyId] = useState("all");
  const [branchCode, setBranchCode] = useState(isSuperAdmin ? "all" : user?.branch_code || "all");

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await api.get("/companies")).data });
  const { data: allBranches = [] } = useQuery({ queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data });
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);

  const params = useMemo(() => ({
    period,
    ...(companyId !== "all" ? { company_id: companyId } : {}),
    ...(branchCode !== "all" ? { branch_code: branchCode } : {}),
  }), [period, companyId, branchCode]);

  const { data } = useQuery({
    queryKey: ["pnl", params],
    queryFn: async () => (await api.get("/reports/pnl", { params })).data,
  });
  const { data: cf } = useQuery({
    queryKey: ["cashflow", params],
    queryFn: async () => (await api.get("/reports/cashflow", { params })).data,
  });

  const rows = data?.rows || [];
  const totals = data?.totals || { revenue: 0, expense: 0, profit: 0 };

  function downloadCSV() {
    const header = ["Period","Revenue","Expense","Profit"];
    const lines = [header.join(",")];
    rows.forEach((r) => lines.push([r.period, r.revenue, r.expense, r.profit].join(",")));
    lines.push(["TOTAL", totals.revenue, totals.expense, totals.profit].join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pnl-${period}-${Date.now()}.csv`;
    a.click();
  }

  function printPdf() {
    window.print();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Reports</h1>
          <p className="text-muted-foreground mt-1 text-sm">Profit &amp; Loss and cash flow reports across all companies.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>{PERIODS.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={companyId} onValueChange={setCompanyId}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Company" /></SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="all">All companies</SelectItem>
              {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={branchCode} onValueChange={setBranchCode} disabled={!isSuperAdmin}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Branch" /></SelectTrigger>
            <SelectContent>
              {isSuperAdmin && <SelectItem value="all">All branches</SelectItem>}
              {branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={downloadCSV}><FileSpreadsheet className="w-4 h-4 mr-1.5" /> CSV</Button>
          <Button variant="outline" size="sm" onClick={() => {
            const auth = getStoredAuth();
            const qs = new URLSearchParams(params).toString();
            fetch(`${API_BASE}/reports/pnl.xlsx?${qs}`, { headers: { Authorization: `Bearer ${auth?.access_token}` } })
              .then(r => r.blob()).then(b => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(b); a.download = `pnl-${period}.xlsx`; a.click();
              });
          }} data-testid="report-xlsx-button"><Download className="w-4 h-4 mr-1.5" /> Excel</Button>
          <Button variant="outline" size="sm" onClick={printPdf}><FileText className="w-4 h-4 mr-1.5" /> PDF</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard label="Total Revenue" value={totals.revenue} accent="green" />
        <SummaryCard label="Total Expense" value={totals.expense} accent="danger" />
        <SummaryCard label="Net Profit"    value={totals.profit}  accent={totals.profit >= 0 ? "green" : "danger"} />
      </div>

      <Card className="border-border overflow-hidden">
        <div className="p-5 border-b border-border">
          <div className="font-display font-semibold tracking-tight">Profit & Loss — {PERIODS.find((p) => p.v === period)?.l}</div>
          <p className="text-xs text-muted-foreground">Revenue minus expense per {period} bucket</p>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left p-3">Period</th>
                <th className="text-right p-3">Revenue</th>
                <th className="text-right p-3">Expense</th>
                <th className="text-right p-3">Profit</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No data yet. Add earnings and expenses to populate.</td></tr>
              ) : rows.map((r) => (
                <tr key={r.period} className="border-t border-border hover:bg-muted/40">
                  <td className="p-3 num text-xs">{r.period}</td>
                  <td className="p-3 text-right num text-[hsl(var(--brand-green))]">{fmtCurrency(r.revenue)}</td>
                  <td className="p-3 text-right num text-[hsl(var(--status-negative))]">{fmtCurrency(r.expense)}</td>
                  <td className={`p-3 text-right num font-medium ${r.profit >= 0 ? "text-foreground" : "text-[hsl(var(--status-negative))]"}`}>{fmtCurrency(r.profit)}</td>
                </tr>
              ))}
              {rows.length > 0 && (
                <tr className="border-t-2 border-border bg-secondary/40 font-semibold">
                  <td className="p-3">Total</td>
                  <td className="p-3 text-right num">{fmtCurrency(totals.revenue)}</td>
                  <td className="p-3 text-right num">{fmtCurrency(totals.expense)}</td>
                  <td className="p-3 text-right num">{fmtCurrency(totals.profit)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="border-border overflow-hidden">
        <div className="p-5 border-b border-border">
          <div className="font-display font-semibold tracking-tight">Cash Flow</div>
          <p className="text-xs text-muted-foreground">Inflow vs outflow with net movement</p>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left p-3">Period</th>
                <th className="text-right p-3">Inflow</th>
                <th className="text-right p-3">Outflow</th>
                <th className="text-right p-3">Net</th>
              </tr>
            </thead>
            <tbody>
              {(cf?.rows || []).length === 0 ? (
                <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No cash flow yet.</td></tr>
              ) : cf.rows.map((r) => (
                <tr key={r.period} className="border-t border-border hover:bg-muted/40">
                  <td className="p-3 num text-xs">{r.period}</td>
                  <td className="p-3 text-right num text-[hsl(var(--brand-green))]">{fmtCurrency(r.inflow)}</td>
                  <td className="p-3 text-right num text-[hsl(var(--status-negative))]">{fmtCurrency(r.outflow)}</td>
                  <td className={`p-3 text-right num font-medium ${r.net >= 0 ? "text-foreground" : "text-[hsl(var(--status-negative))]"}`}>{fmtCurrency(r.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function SummaryCard({ label, value, accent }) {
  const map = { green: "text-[hsl(var(--brand-green))]", danger: "text-[hsl(var(--status-negative))]" };
  return (
    <Card className="p-5 border-border">
      <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`mt-2 text-2xl font-display font-semibold num tracking-tight ${map[accent] || ""}`}>{fmtCurrency(value)}</div>
    </Card>
  );
}
