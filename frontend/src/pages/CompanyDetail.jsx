import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { api, fmtCurrency } from "@/lib/api";
import { COMPANIES } from "@/constants/testIds";
import { ChevronLeft, FileText, Image as ImageIcon } from "lucide-react";
import KPICard from "@/components/KPICard";
import TransactionPage from "./TransactionPage";
import Assets from "./Assets";
import Liabilities from "./Liabilities";

export default function CompanyDetail() {
  const { id } = useParams();
  const { data: company } = useQuery({
    queryKey: ["company", id],
    queryFn: async () => (await api.get(`/companies/${id}`)).data,
  });
  const { data: summary } = useQuery({
    queryKey: ["summary", { company_id: id }],
    queryFn: async () => (await api.get("/dashboard/summary", { params: { company_id: id } })).data,
  });
  const { data: byBranch } = useQuery({
    queryKey: ["by-branch", id],
    queryFn: async () => (await api.get("/dashboard/by-branch", { params: { company_id: id } })).data,
  });

  return (
    <div className="space-y-6" data-testid={COMPANIES.detail}>
      <Link to="/companies" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ChevronLeft className="w-3.5 h-3.5" /> Back to companies
      </Link>

      <Card className="overflow-hidden border-border">
        <div className="p-6">
          <div className="flex items-end justify-between flex-wrap gap-3">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight">{company?.name || "—"}</h1>
              <p className="text-muted-foreground text-sm mt-1">{company?.description}</p>
            </div>
            <div className="flex gap-2 text-xs">
              {(byBranch?.branches || []).map((b) => (
                <span key={b.branch.code} className="px-2.5 py-1 rounded-full bg-secondary capitalize">
                  {b.branch.name}: <span className="num font-medium">{fmtCurrency(b.net_profit)}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="kpi-grid">
        <KPICard label="Total Revenue"      value={summary?.total_earnings} accent="green" />
        <KPICard label="Total Expense"      value={summary?.total_expenses} accent="danger" />
        <KPICard label="Net Profit"         value={summary?.net_profit}      accent={summary?.net_profit >= 0 ? "green" : "danger"} />
        <KPICard label="Pending Payables"   value={summary?.total_payable}   accent="warning" />
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList data-testid={COMPANIES.tabs} className="bg-secondary">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="earnings">Earnings</TabsTrigger>
          <TabsTrigger value="costs">Costs</TabsTrigger>
          <TabsTrigger value="payables">Payables</TabsTrigger>
          <TabsTrigger value="receivables">Receivables</TabsTrigger>
          <TabsTrigger value="assets">Assets</TabsTrigger>
          <TabsTrigger value="liabilities">Liabilities</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(byBranch?.branches || []).map((b) => (
              <Card key={b.branch.code} className="p-5 border-border">
                <div className="font-display font-semibold tracking-tight">{b.branch.name}</div>
                <p className="text-xs text-muted-foreground mb-4">Branch-level summary for {company?.name}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Mini label="Revenue"  value={b.total_earnings} accent="green" />
                  <Mini label="Expense"  value={b.total_expenses} accent="danger" />
                  <Mini label="Payable"  value={b.total_payable}  accent="warning" />
                  <Mini label="Receiv."  value={b.total_receivable} accent="blue" />
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="earnings"><TransactionPage kind="earning"     title="Earnings"     hideCompany defaultCompanyId={id} /></TabsContent>
        <TabsContent value="costs"><TransactionPage    kind="expense"     title="Costs"        hideCompany defaultCompanyId={id} /></TabsContent>
        <TabsContent value="payables"><TransactionPage kind="payable"     title="Payables"     hideCompany defaultCompanyId={id} /></TabsContent>
        <TabsContent value="receivables"><TransactionPage kind="receivable" title="Receivables" hideCompany defaultCompanyId={id} /></TabsContent>

        <TabsContent value="assets">
          <Assets defaultCompanyId={id} hideHeader />
        </TabsContent>
        <TabsContent value="liabilities">
          <Liabilities defaultCompanyId={id} hideHeader />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab companyId={id} />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsTab companyId={id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Mini({ label, value, accent }) {
  const map = { green: "text-[hsl(var(--brand-green))]", danger: "text-[hsl(var(--status-negative))]", warning: "text-[hsl(var(--status-warning))]", blue: "text-[hsl(var(--brand-blue))]" };
  return (
    <div className="p-3 rounded-md bg-secondary/40 border border-border">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`num text-base font-semibold ${map[accent]}`}>{fmtCurrency(value || 0)}</div>
    </div>
  );
}

function ReportsTab({ companyId }) {
  const { data } = useQuery({
    queryKey: ["pnl", companyId],
    queryFn: async () => (await api.get("/reports/pnl", { params: { period: "monthly", company_id: companyId } })).data,
  });
  const rows = data?.rows || [];
  return (
    <Card className="border-border overflow-hidden">
      <div className="p-5 border-b border-border">
        <div className="font-display font-semibold tracking-tight">Monthly P&L</div>
        <p className="text-xs text-muted-foreground">Revenue, expense and profit per month</p>
      </div>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left p-3">Month</th>
              <th className="text-right p-3">Revenue</th>
              <th className="text-right p-3">Expense</th>
              <th className="text-right p-3">Profit</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No transactions yet.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.period} className="border-t border-border">
                <td className="p-3 num">{r.period}</td>
                <td className="p-3 text-right num text-[hsl(var(--brand-green))]">{fmtCurrency(r.revenue)}</td>
                <td className="p-3 text-right num text-[hsl(var(--status-negative))]">{fmtCurrency(r.expense)}</td>
                <td className="p-3 text-right num font-medium">{fmtCurrency(r.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function DocumentsTab({ companyId }) {
  const { data, isLoading } = useQuery({
    queryKey: ["documents", companyId],
    queryFn: async () => (await api.get("/documents", { params: { company_id: companyId, limit: 500 } })).data,
  });
  const items = data?.items || [];
  return (
    <Card className="border-border">
      <div className="p-5 border-b border-border">
        <div className="font-display font-semibold tracking-tight">Document Repository</div>
        <p className="text-xs text-muted-foreground">Every attachment uploaded across earnings, expenses, payables, receivables, assets and liabilities for this company.</p>
      </div>
      {isLoading ? (
        <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center text-sm text-muted-foreground">No documents yet. Upload attachments via the transaction forms.</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 p-4">
          {items.map((d, i) => {
            const isImg = d.resource_type === "image";
            return (
              <a key={i} href={d.secure_url} target="_blank" rel="noreferrer" className="group block">
                <div className="aspect-square bg-secondary border border-border rounded-md overflow-hidden grid place-items-center">
                  {isImg ? (
                    <img src={d.secure_url} alt={d.original_filename || "doc"} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  ) : (
                    <FileText className="w-8 h-8 text-muted-foreground" />
                  )}
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground truncate">{d.original_filename || d.public_id.slice(-12)}</div>
                <div className="text-[10px] text-muted-foreground/70 uppercase tracking-wide">{d.source_type} · {d.date}</div>
              </a>
            );
          })}
        </div>
      )}
    </Card>
  );
}
