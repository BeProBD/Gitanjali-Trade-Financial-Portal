// Centralised data-testid registry
export const AUTH = {
  loginForm: "login-form",
  emailInput: "login-email-input",
  passwordInput: "login-password-input",
  submit: "login-submit-button",
  error: "login-error",
  logoutButton: "topbar-logout-button",
};

export const NAV = {
  sidebar: "app-sidebar",
  itemDashboard: "sidebar-nav-dashboard",
  itemCompanies: "sidebar-nav-companies",
  itemEarnings: "sidebar-nav-earnings",
  itemExpenses: "sidebar-nav-expenses",
  itemPayables: "sidebar-nav-payables",
  itemReceivables: "sidebar-nav-receivables",
  itemBranches: "sidebar-nav-branches",
  itemReports: "sidebar-nav-reports",
  itemNotifications: "sidebar-nav-notifications",
  itemUsers: "sidebar-nav-users",
  itemAudit: "sidebar-nav-audit",
  themeToggle: "topbar-theme-toggle",
  notificationsBtn: "topbar-notifications-button",
  profileMenu: "topbar-profile-menu",
  globalSearch: "topbar-global-search",
};

export const KPI = {
  totalEarnings: "kpi-total-earnings",
  totalExpenses: "kpi-total-expenses",
  totalPayable: "kpi-total-payable",
  totalReceivable: "kpi-total-receivable",
  netProfit: "kpi-net-profit",
  cashFlow: "kpi-cash-flow",
  profitMargin: "kpi-profit-margin",
  monthlyGrowth: "kpi-monthly-growth",
};

export const DASH = {
  page: "dashboard-page",
  refresh: "dashboard-refresh-button",
  branchFilter: "dashboard-branch-filter",
  companyFilter: "dashboard-company-filter",
  rangeFilter: "dashboard-range-filter",
  revenueChart: "chart-revenue-trend",
  expenseChart: "chart-expense-trend",
  cashFlowChart: "chart-cash-flow",
  branchCompareChart: "chart-branch-compare",
  companyCompareChart: "chart-company-compare",
  pnlChart: "chart-monthly-pnl",
};

export const COMPANIES = {
  grid: "companies-grid",
  card: (slug) => `company-card-${slug}`,
  detail: "company-detail-page",
  tabs: "company-detail-tabs",
};

export const TX = {
  table: (kind) => `${kind}-table`,
  row: (kind, id) => `${kind}-row-${id}`,
  addBtn: (kind) => `${kind}-add-button`,
  form: (kind) => `${kind}-form`,
  submit: (kind) => `${kind}-form-submit`,
  search: (kind) => `${kind}-search-input`,
  approve: (kind, id) => `${kind}-approve-${id}`,
  reject: (kind, id) => `${kind}-reject-${id}`,
  delete: (kind, id) => `${kind}-delete-${id}`,
};

export const USERS = {
  page: "users-page",
  addBtn: "users-add-button",
  table: "users-table",
};

export const HOME = { emergentLink: "home-emergent-link" };
