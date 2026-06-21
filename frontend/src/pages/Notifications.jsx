import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";

export default function Notifications() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications", { params: { limit: 100 } })).data,
  });
  const items = data?.items || [];

  const markRead = async (id) => {
    await api.post(`/notifications/${id}/read`);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };
  const markAll = async () => {
    await api.post(`/notifications/mark-all-read`);
    toast.success("All notifications marked as read");
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground mt-1 text-sm">Activity feed across all branches and companies.</p>
        </div>
        <Button variant="outline" onClick={markAll}><CheckCheck className="w-4 h-4 mr-1.5" /> Mark all read</Button>
      </div>

      <Card className="border-border divide-y divide-border">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Bell className="w-6 h-6 mx-auto mb-2 opacity-40" />
            You&apos;re all caught up — no notifications yet.
          </div>
        ) : items.map((n) => (
          <div key={n.id} className={`p-4 flex items-start gap-3 hover:bg-muted/40 transition-colors ${!n.is_read ? "bg-secondary/30" : ""}`}>
            <div className={`w-2 h-2 rounded-full mt-2 ${!n.is_read ? "bg-[hsl(var(--brand-blue))]" : "bg-muted-foreground/30"}`} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{n.title}</div>
              {n.body && <div className="text-xs text-muted-foreground mt-0.5 truncate">{n.body}</div>}
              <div className="text-[11px] text-muted-foreground mt-1 num">{new Date(n.created_at).toLocaleString()}</div>
            </div>
            {!n.is_read && (
              <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>Mark read</Button>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}
