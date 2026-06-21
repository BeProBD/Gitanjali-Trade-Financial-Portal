import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell, Sun, Moon, LogOut, Search, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useTheme } from "@/context/ThemeProvider";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { NAV, AUTH } from "@/constants/testIds";
import { api } from "@/lib/api";

const ROUTE_LABELS = {
  dashboard: "Dashboard", companies: "Companies", earnings: "Earnings",
  expenses: "Expenses", payables: "Payables", receivables: "Receivables",
  branches: "Branches", reports: "Reports", notifications: "Notifications",
  users: "Users", audit: "Audit Logs",
};

function Crumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split("/").filter(Boolean);
  return (
    <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Link to="/dashboard" className="hover:text-foreground transition-colors">Portal</Link>
      {parts.map((p, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <ChevronRight className="w-3 h-3" />
          <span className={i === parts.length - 1 ? "text-foreground font-medium" : ""}>
            {ROUTE_LABELS[p] || p}
          </span>
        </span>
      ))}
    </nav>
  );
}

export default function Topbar() {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const load = () => api.get("/notifications?unread_only=true").then((r) => setUnread(r.data.unread || 0)).catch(() => {});
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, []);

  const initials = (user?.name || user?.email || "U").split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-20 bg-background/85 backdrop-blur border-b border-border">
      <div className="h-16 px-4 md:px-6 flex items-center justify-between gap-4">
        <Crumbs />

        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center relative">
            <Search className="absolute left-3 w-4 h-4 text-muted-foreground" />
            <Input
              data-testid={NAV.globalSearch}
              placeholder="Search transactions, clients, refs…"
              className="pl-9 w-[280px] lg:w-[360px] h-9 bg-secondary/50 border-transparent focus-visible:border-border"
            />
          </div>

          <Button
            data-testid={NAV.themeToggle}
            variant="ghost" size="icon" onClick={toggle}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </Button>

          <Button
            data-testid={NAV.notificationsBtn}
            variant="ghost" size="icon"
            onClick={() => navigate("/notifications")}
            className="relative"
            aria-label="Notifications"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[hsl(var(--brand-blue))] text-white text-[10px] font-semibold grid place-items-center">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button data-testid={NAV.profileMenu} className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-md hover:bg-secondary transition-colors">
                <Avatar className="w-7 h-7"><AvatarFallback className="text-xs">{initials}</AvatarFallback></Avatar>
                <div className="hidden md:flex flex-col items-start leading-tight">
                  <span className="text-sm font-medium">{user?.name}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{user?.role?.replace("_", " ")}</span>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-testid={AUTH.logoutButton}
                onClick={async () => { await logout(); navigate("/login"); }}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="w-4 h-4 mr-2" /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
