import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { fmtCurrency, fmtPercent } from "@/lib/api";

/**
 * KPI card — financial-grade, tabular nums, optional delta.
 */
export default function KPICard({
  label, value, currency = "BDT", isCurrency = true,
  delta, deltaSuffix = "%", accent = "default", icon: Icon, testId,
}) {
  const accentMap = {
    default: "text-foreground",
    blue: "text-[hsl(var(--brand-blue))]",
    green: "text-[hsl(var(--brand-green))]",
    warning: "text-[hsl(var(--status-warning))]",
    danger: "text-[hsl(var(--status-negative))]",
  };
  const formattedValue = isCurrency
    ? fmtCurrency(value, currency)
    : (typeof value === "number" ? value.toLocaleString() : value);

  const showDelta = delta !== undefined && delta !== null && !Number.isNaN(Number(delta));
  const positive = Number(delta) >= 0;

  return (
    <Card data-testid={testId}
      className="p-5 border-border bg-card hover:-translate-y-[1px] hover:shadow-sm transition-all duration-200">
      <div className="flex items-start justify-between">
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
          {label}
        </div>
        {Icon ? <Icon className={cn("w-4 h-4", accentMap[accent])} /> : null}
      </div>
      <div className={cn("mt-3 text-2xl md:text-3xl font-display font-semibold num tracking-tight", accentMap[accent])}>
        {formattedValue}
      </div>
      {showDelta && (
        <div className={cn("mt-2 inline-flex items-center gap-1 text-xs font-medium",
          positive ? "text-[hsl(var(--status-positive))]" : "text-[hsl(var(--status-negative))]")}>
          {positive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
          <span className="num">{positive ? "+" : ""}{Number(delta).toFixed(1)}{deltaSuffix}</span>
          <span className="text-muted-foreground font-normal">vs last month</span>
        </div>
      )}
    </Card>
  );
}
