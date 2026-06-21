import { useEffect, useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  TrendingUp, TrendingDown, ArrowDownToLine, ArrowUpFromLine, Wallet,
  Percent, Activity, RefreshCw, BarChart3,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, ComposedChart,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend, Cell,
} from "recharts";
import KPICard from "@/components/KPICard";
import { api, fmtCurrency } from "@/lib/api";
import { KPI, DASH } from "@/constants/testIds";
import { motion } from "framer-motion";
import { useAuth, ROLES } from "@/context/AuthContext";

const RANGE_OPTIONS = [
  { v: "all",   l: "All time" },
  { v: "today", l: "Today" },
  { v: "week",  l: "This week" },
  { v: "month", l: "This month" },
  { v: "year",  l: "This year" },
];

function rangeToDates(v) {
  const now = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  if (v === "today")  return { date_from: iso(now), date_to: iso(now) };
  if (v === "week") {
    const d = new Date(now); d.setDate(now.getDate() - now.getDay());
    return { date_from: iso(d), date_to: iso(now) };
  }
  if (v === "month") return { date_from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), date_to: iso(now) };
  if (v === "year")  return { date_from: iso(new Date(now.getFullYear(), 0, 1)), date_to: iso(now) };
  return {};
}

const CHART_COLORS = { blue: "#2563EB", green: "#059669", red: "#EF4444", warn: "#F59E0B", muted: "#9CA3AF" };

export default function Dashboard() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const [range, setRange] = useState("all");
  const [branch, setBranch] = useState(isSuperAdmin ? "all" : user?.branch_code || "all");
  const [company, setCompany] = useState("all");

  const dates = useMemo(() => rangeToDates(range), [range]);
  const filters = useMemo(() => ({
    ...dates,
    ...(branch !== "all" ? { branch_code: branch } : {}),
    ...(company !== "all" ? { company_id: company } : {}),
  }), [dates, branch, company]);

  const { data: allBranches = [] } = useQuery({
    queryKey: ["branches"], queryFn: async () => (await api.get("/branches")).data,
  });
  const branches = isSuperAdmin ? allBranches : allBranches.filter((b) => b.code === user?.branch_code);
  const { data: companies = [] } = useQuery({
    queryKey: ["companies"], queryFn: async () => (await api.get("/companies")).data,
  });
  const { data: summary } = useQuery({
    queryKey: ["summary", filters],
    queryFn: async () => (await api.get("/dashboard/summary", { params: filters })).data,
  });
  const { data: trend } = useQuery({
    queryKey: ["trend", filters],
    queryFn: async () => (await api.get("/dashboard/trend", { params: { months: 12, ...(filters.branch_code ? { branch_code: filters.branch_code } : {}), ...(filters.company_id ? { company_id: filters.company_id } : {}) } })).data,
  });
  const { data: byBranch } = useQuery({
    queryKey: ["by-branch", filters.company_id],
    queryFn: async () => (await api.get("/dashboard/by-branch", { params: filters.company_id ? { company_id: filters.company_id } : {} })).data,
  });
  const { data: byCompany } = useQuery({
    queryKey: ["by-company"],
    queryFn: async () => (await api.get("/dashboard/by-company")).data,
  });

  const refreshAll = () => {
    ["summary","trend","by-branch","by-company"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const trendSeries = trend?.series || [];
  const branchCompare = (byBranch?.branches || []).map((b) => ({
    name: b.branch.name.replace(" Office", ""),
    revenue: b.total_earnings, expense: b.total_expenses, profit: b.net_profit,
  }));
  const companyCompare = (byCompany?.companies || []).map((c) => ({
    name: c.company.name, revenue: c.total_earnings, expense: c.total_expenses,
  })).filter(c => c.revenue || c.expense).slice(0, 8);
  const cashflow = trendSeries.map((s) => ({ month: s.month.slice(5), inflow: s.revenue, outflow: s.expense, net: s.profit }));

  return (
    <div className="space-y-6" data-testid={DASH.page}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Financial Overview</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Consolidated KPIs across <span className="text-foreground font-medium">{companies.length} companies</span> and{" "}
            <span className="text-foreground font-medium">{branches.length} branches</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={branch} onValueChange={setBranch} disabled={!isSuperAdmin}>
            <SelectTrigger className="w-[160px]" data-testid={DASH.branchFilter}><SelectValue /></SelectTrigger>
            <SelectContent>
              {isSuperAdmin && <SelectItem value="all">All branches</SelectItem>}
              {branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={company} onValueChange={setCompany}>
            <SelectTrigger className="w-[180px]" data-testid={DASH.companyFilter}><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="all">All companies</SelectItem>
              {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="w-[140px]" data-testid={DASH.rangeFilter}><SelectValue /></SelectTrigger>
            <SelectContent>{RANGE_OPTIONS.map((r) => <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={refreshAll} data-testid={DASH.refresh} aria-label="Refresh">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* KPI grid */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="kpi-grid">
        <KPICard testId={KPI.totalEarnings}    label="Total Earnings"   value={summary?.total_earnings}    icon={TrendingUp}       accent="green" delta={summary?.monthly_growth} />
        <KPICard testId={KPI.totalExpenses}    label="Total Cost"       value={summary?.total_expenses}    icon={TrendingDown}     accent="danger" />
        <KPICard testId={KPI.totalPayable}     label="Total Payable"    value={summary?.total_payable}     icon={ArrowUpFromLine}  accent="warning" />
        <KPICard testId={KPI.totalReceivable}  label="Total Receivable" value={summary?.total_receivable}  icon={ArrowDownToLine}  accent="blue" />
      </motion.div>
      <div className="kpi-grid">
        <KPICard testId={KPI.netProfit}      label="Net Profit"      value={summary?.net_profit}    icon={Wallet}    accent={summary?.net_profit >= 0 ? "green" : "danger"} />
        <KPICard testId={KPI.cashFlow}       label="Cash Flow"       value={summary?.cash_flow}     icon={Activity}  accent="blue" />
        <KPICard testId={KPI.profitMargin}   label="Profit Margin"   value={summary?.profit_margin} isCurrency={false} icon={Percent}   accent="default" />
        <KPICard testId={KPI.monthlyGrowth}  label="Monthly Growth"  value={`${summary?.monthly_growth || 0}%`} isCurrency={false} icon={BarChart3} accent={summary?.monthly_growth >= 0 ? "green" : "danger"} />
      </div>

      {/* Charts row 1: Revenue trend & Expense trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Revenue Trend" subtitle="Monthly earnings over the last 12 months" testId={DASH.revenueChart}>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trendSeries}>
              <defs>
                <linearGradient id="grad-rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={0.35}/>
                  <stop offset="100%" stopColor={CHART_COLORS.green} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Area type="monotone" dataKey="revenue" stroke={CHART_COLORS.green} strokeWidth={2} fill="url(#grad-rev)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Expense Trend" subtitle="Monthly expenses over the last 12 months" testId={DASH.expenseChart}>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trendSeries}>
              <defs>
                <linearGradient id="grad-exp" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.red} stopOpacity={0.3}/>
                  <stop offset="100%" stopColor={CHART_COLORS.red} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Area type="monotone" dataKey="expense" stroke={CHART_COLORS.red} strokeWidth={2} fill="url(#grad-exp)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Charts row 2: cash flow + P&L */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Cash Flow" subtitle="Inflow vs outflow per month" testId={DASH.cashFlowChart}>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={cashflow}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="inflow" fill={CHART_COLORS.green} radius={[4,4,0,0]} />
              <Bar dataKey="outflow" fill={CHART_COLORS.red} radius={[4,4,0,0]} />
              <Line type="monotone" dataKey="net" stroke={CHART_COLORS.blue} strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Monthly P&L" subtitle="Profit & loss by month" testId={DASH.pnlChart}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={trendSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Bar dataKey="profit" radius={[4,4,0,0]}>
                {trendSeries.map((d, i) => <Cell key={i} fill={d.profit >= 0 ? CHART_COLORS.green : CHART_COLORS.red} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Charts row 3: branch vs company */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Branch Comparison" subtitle="Dhaka vs Khulna performance" testId={DASH.branchCompareChart}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={branchCompare}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="revenue" fill={CHART_COLORS.green} radius={[4,4,0,0]} />
              <Bar dataKey="expense" fill={CHART_COLORS.red} radius={[4,4,0,0]} />
              <Bar dataKey="profit"  fill={CHART_COLORS.blue} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Company Comparison" subtitle="Top 8 sub-companies by revenue" testId={DASH.companyCompareChart}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={companyCompare} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
              <YAxis dataKey="name" type="category" stroke="hsl(var(--muted-foreground))" fontSize={11} width={110} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
              <Bar dataKey="revenue" fill={CHART_COLORS.blue} radius={[0,4,4,0]} />
            </BarChart>
          </ResponsiveContainer>
          {companyCompare.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-8">No company-level transactions yet.</div>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, children, testId }) {
  return (
    <Card className="p-5 border-border" data-testid={testId}>
      <div className="mb-3">
        <div className="font-display font-semibold tracking-tight">{title}</div>
        <div className="text-xs text-muted-foreground mt-0.5">{subtitle}</div>
      </div>
      {children}
    </Card>
  );
}
