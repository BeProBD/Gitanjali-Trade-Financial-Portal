import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard, Building2, TrendingUp, Receipt, ArrowDownToLine,
  ArrowUpFromLine, MapPin, FileBarChart, Bell, Users, ScrollText, Wallet,
  Inbox, GitPullRequest, Coins, Boxes, Landmark, ShieldCheck,
} from "lucide-react";
import { useAuth, ROLES } from "@/context/AuthContext";
import { NAV } from "@/constants/testIds";
import { cn } from "@/lib/utils";

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.BRANCH_ADMIN];

const SECTIONS = [
  {
    label: "Overview",
    items: [
      { to: "/dashboard",    label: "Dashboard",    icon: LayoutDashboard, testId: NAV.itemDashboard, roles: ADMIN_ROLES },
      { to: "/companies",    label: "Companies",    icon: Building2,       testId: NAV.itemCompanies, roles: ADMIN_ROLES },
      { to: "/branches",     label: "Branches",     icon: MapPin,          testId: NAV.itemBranches,  roles: ADMIN_ROLES },
    ],
  },
  {
    label: "Bookkeeping",
    items: [
      { to: "/earnings",     label: "Earnings",     icon: TrendingUp,      testId: NAV.itemEarnings,  roles: null },
      { to: "/expenses",     label: "Expenses",     icon: Receipt,         testId: NAV.itemExpenses,  roles: null },
      { to: "/payables",     label: "Payables",     icon: ArrowUpFromLine, testId: NAV.itemPayables,  roles: null },
      { to: "/receivables",  label: "Receivables",  icon: ArrowDownToLine, testId: NAV.itemReceivables, roles: null },
      { to: "/assets",       label: "Fixed Assets", icon: Boxes,           testId: "sidebar-nav-assets", roles: ADMIN_ROLES },
      { to: "/liabilities",  label: "Liabilities",  icon: Landmark,        testId: "sidebar-nav-liabilities", roles: ADMIN_ROLES },
    ],
  },
  {
    label: "Workflow",
    items: [
      { to: "/my-submissions",     label: "My Submissions",  icon: Inbox,           testId: "sidebar-nav-my-submissions", roles: null },
      { to: "/corrections",        label: "Corrections",     icon: GitPullRequest,  testId: "sidebar-nav-corrections", roles: ADMIN_ROLES },
    ],
  },
  {
    label: "Reports & Admin",
    items: [
      { to: "/reports",      label: "Reports",      icon: FileBarChart,    testId: NAV.itemReports,   roles: ADMIN_ROLES },
      { to: "/fx-rates",     label: "FX Rates",     icon: Coins,           testId: "sidebar-nav-fx",  roles: ADMIN_ROLES },
      { to: "/notifications",label: "Notifications",icon: Bell,            testId: NAV.itemNotifications, roles: null },
      { to: "/users",        label: "Users",        icon: Users,           testId: NAV.itemUsers,     roles: ADMIN_ROLES },
      { to: "/audit",        label: "Audit Logs",   icon: ScrollText,      testId: NAV.itemAudit,     roles: [ROLES.SUPER_ADMIN] },
      { to: "/security",     label: "Security",     icon: ShieldCheck,     testId: "sidebar-nav-security", roles: null },
    ],
  },
];

export default function Sidebar() {
  const { can } = useAuth();
  const loc = useLocation();

  return (
    <aside
      data-testid={NAV.sidebar}
      className="hidden md:flex w-64 shrink-0 flex-col border-r border-border bg-card h-screen sticky top-0"
    >
      <div className="px-6 py-5 border-b border-border flex items-center gap-3">
        <div className="w-9 h-9 rounded-md bg-foreground text-background grid place-items-center">
          <Wallet className="w-5 h-5" />
        </div>
        <div>
          <div className="font-display text-base font-semibold tracking-tight">Gitanjali Trade</div>
          <div className="text-xs text-muted-foreground">Financial Portal</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto scrollbar-thin">
        {SECTIONS.map((section) => {
          const visible = section.items.filter((it) => !it.roles || can(it.roles));
          if (visible.length === 0) return null;
          return (
            <div key={section.label}>
              <div className="px-3 mb-1.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70 font-semibold">{section.label}</div>
              <div className="space-y-0.5">
                {visible.map(({ to, label, icon: Icon, testId }) => {
                  const active = loc.pathname.startsWith(to);
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      data-testid={testId}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors duration-150",
                        active
                          ? "bg-secondary text-foreground font-medium"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      )}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                      <span>{label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-border text-[11px] text-muted-foreground">
        v1.1 • Multi-company GL
      </div>
    </aside>
  );
}
