import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STYLES = {
  pending:  "bg-[hsl(var(--status-warning))]/15 text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning))]/30",
  partial:  "bg-[hsl(var(--brand-blue))]/15 text-[hsl(var(--brand-blue))] border-[hsl(var(--brand-blue))]/30",
  paid:     "bg-[hsl(var(--status-positive))]/15 text-[hsl(var(--status-positive))] border-[hsl(var(--status-positive))]/30",
  received: "bg-[hsl(var(--status-positive))]/15 text-[hsl(var(--status-positive))] border-[hsl(var(--status-positive))]/30",
  overdue:  "bg-[hsl(var(--status-negative))]/15 text-[hsl(var(--status-negative))] border-[hsl(var(--status-negative))]/30",
  approved: "bg-[hsl(var(--status-positive))]/15 text-[hsl(var(--status-positive))] border-[hsl(var(--status-positive))]/30",
  rejected: "bg-[hsl(var(--status-negative))]/15 text-[hsl(var(--status-negative))] border-[hsl(var(--status-negative))]/30",
  default:  "bg-secondary text-muted-foreground border-border",
};

export default function StatusBadge({ status }) {
  const key = (status || "").toLowerCase();
  return (
    <Badge variant="outline" className={cn("rounded-full font-medium capitalize", STYLES[key] || STYLES.default)}>
      {key.replace("_", " ") || "—"}
    </Badge>
  );
}
