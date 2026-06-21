import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { api, fmtCurrency } from "@/lib/api";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { MapPin } from "lucide-react";
import KPICard from "@/components/KPICard";

const COLORS = ["#2563EB","#059669","#F59E0B","#EF4444","#6366F1","#0EA5E9","#84CC16","#EC4899","#14B8A6","#A855F7"];

export default function Branches() {
  const { data } = useQuery({
    queryKey: ["by-branch", "all"],
    queryFn: async () => (await api.get("/dashboard/by-branch")).data,
  });
  const branches = data?.branches || [];

  const compareData = branches.map((b) => ({
    name: b.branch.name.replace(" Office", ""),
    revenue: b.total_earnings,
    expense: b.total_expenses,
    profit: b.net_profit,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Branches</h1>
        <p className="text-muted-foreground mt-1 text-sm">Compare financial health of Dhaka and Khulna offices.</p>
      </div>

      <Card className="p-5 border-border">
        <div className="font-display font-semibold tracking-tight mb-1">Branch Comparison</div>
        <p className="text-xs text-muted-foreground mb-4">Revenue, expense and net profit side-by-side</p>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={compareData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
            <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="revenue" name="Revenue" fill="#059669" radius={[4,4,0,0]} />
            <Bar dataKey="expense" name="Expense" fill="#EF4444" radius={[4,4,0,0]} />
            <Bar dataKey="profit"  name="Profit"  fill="#2563EB" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {branches.map((b) => (
          <Card key={b.branch.code} className="p-5 border-border">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-md bg-secondary grid place-items-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-lg font-semibold tracking-tight">{b.branch.name}</div>
                <div className="text-xs text-muted-foreground">{b.branch.address}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <KPICard label="Revenue"     value={b.total_earnings}    accent="green" />
              <KPICard label="Expense"     value={b.total_expenses}    accent="danger" />
              <KPICard label="Net Profit"  value={b.net_profit}        accent={b.net_profit >= 0 ? "green" : "danger"} />
              <KPICard label="Payable"     value={b.total_payable}     accent="warning" />
            </div>

            <div className="mt-2 border-t border-border pt-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Expense breakdown</div>
              {b.expense_breakdown?.length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={b.expense_breakdown} dataKey="total" nameKey="category" cx="50%" cy="50%" outerRadius={60} innerRadius={32}>
                      {b.expense_breakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v) => fmtCurrency(v)} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-sm text-muted-foreground py-6 text-center">No expenses recorded yet.</div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
