# Gitanjali Trade — Enterprise Accounting Portal
**Version**: 1.1 · **Last update**: Feb 2026 · **Stack**: FastAPI + React + MongoDB + Cloudinary + Gmail SMTP

---

## 1. Original Problem Statement (summary)
Multi-company financial portal for **Gitanjali Trade** — 2 branch offices (Dhaka, Khulna) and 11 sub-companies (Fly8, BePro IT, BePro Training, BePro Business, BePro Jobs, BePro Media, Priyo Pet, Gitanjali Agro, Startup Grind, Gitanjali Real Estate, MegaPreneurs). Production-ready accounting comparable to QuickBooks / Xero / Zoho Books / Odoo.

## 2. Final Architecture
- **Backend**: FastAPI (Python) on supervisor port 8001. Modular `routes/` package: auth, users, companies, transactions, dashboard, misc, fx, assets, liabilities, corrections, import_export, documents. JWT (access + refresh) + bcrypt + TOTP 2FA + RBAC (super_admin / branch_admin / editor). Branch-scoping enforced server-side.
- **Frontend**: React + Tailwind + shadcn/ui + TanStack Query + Recharts + Framer Motion. Sectioned sidebar (Overview, Bookkeeping, Workflow, Reports & Admin).
- **Database**: MongoDB (Motor async). UUID string IDs; `_id` stripped on responses.
- **File storage**: Cloudinary (signed direct-upload).
- **Email**: Gmail SMTP (smtp.gmail.com:465 SSL) — **currently rejected by Gmail (BadCredentials 535)** — see Known Issues.
- **2FA**: TOTP (Google Authenticator / 1Password / Authy compatible).

## 3. User Personas
1. **Super Admin / Owner** — full access; user mgmt; audit; approvals; deletes; FX table.
2. **Branch Admin** — branch-scoped; approves editor submissions; reviews corrections; manages FX.
3. **Editor / Accountant** — adds transactions; uploads documents; edits only pending entries; requests corrections on locked entries.

## 4. What's Been Implemented (1.0 + 1.1)

### v1.0 (initial MVP — Feb 2026)
- Auth (JWT + bcrypt, RBAC), seeded master data, 11 sub-companies + 2 branches.
- 4 transaction modules: Earnings, Expenses, Payables, Receivables — full CRUD, filters, pagination, approval workflow.
- 8 dashboard KPIs + 6 charts (revenue, expense, cash flow, branch compare, company compare, monthly P&L).
- Companies grid + per-company dashboard with 9 tabs.
- Branch comparison (Dhaka vs Khulna) with expense breakdown pie.
- Reports (5 period bucketings: daily/weekly/monthly/quarterly/yearly).
- Notifications, audit log, file uploads (Cloudinary).
- Light + Dark mode.

### v1.1 (this iteration)
**P0 features**
- **Forgot password** via SMTP email — token (sha256), 30-min expiry, one-time-use, no user enumeration.
- **2FA (TOTP)** — enroll (QR + base32 secret), verify, disable. Two-step login: password → challenge_token → code.
- **Excel (.xlsx) export** — Earnings/Expenses/Payables/Receivables + P&L workbook.
- **My Submissions** page — Editor sees their own pending/approved/rejected entries; tabbed by kind.
- **Correction-request workflow** — Editor opens request on locked (approved) entry; Branch Admin reviews and optionally auto-applies the proposed field changes.

**P1 features**
- **Fixed Assets** — purchase cost, salvage, useful life, straight-line depreciation; summary KPIs (cost / accumulated / NBV); embeddable in CompanyDetail.
- **Liabilities** — loan/lease/accrued/other with principal, outstanding, interest rate; status active/paid/defaulted; embeddable in CompanyDetail.
- **Multi-currency** — manual daily FX rate table (BDT base) + exchangerate.host suggestion endpoint (free tier).
- **CSV bulk import** — All 4 transaction modules; template download; row-level error reporting; company_id + branch_code validation.
- **Document repository** — Per-company gallery aggregating attachments across all transaction types + assets + liabilities.

### Test Coverage
- v1.0: 29/29 backend pytest cases pass.
- v1.1: 39/39 additional backend pytest cases pass (`/app/backend/tests/test_iter2.py`).
- Frontend critical flows verified in both iterations.

## 5. Known Issues
- **Gmail SMTP credentials are rejected** (BadCredentials 535) — `contact@fly8.global` app password may have been revoked or is incorrect. The forgot-password endpoint catches the SMTP exception and returns ok:true so the API contract is intact, but actual emails do NOT reach users. Generate a new Gmail App Password at https://myaccount.google.com/apppasswords and update `MAIL_PASS` in `/app/backend/.env`, then `sudo supervisorctl restart backend`.
- **exchangerate.host** is free-tier and may rate-limit or change response shape — falls back gracefully to `ok:false`. Manual FX entry remains the source of truth.

## 6. Prioritized Backlog
### P1 (next sprint)
- Repeating expense / recurring transactions
- Vendor / Client master data with autocomplete
- Multi-step approval chains over a configurable threshold
- Email queue + retry layer (replace synchronous Gmail call)
- "Recall" UI for editors to also resubmit instead of only requesting correction

### P2
- Double-entry bookkeeping (schema already supports the upgrade)
- AI assistant — revenue forecast, anomaly detection, cost-saving suggestions (Emergent LLM key wired-up — just route + UI to add)
- Real-time WebSocket notifications (currently polled every 60s)
- Mobile companion app
- Slack / Telegram notification integrations
- Tenant mode (white-label reseller — `tenant_id` schema extension)

## 7. Defaults & Conventions
- Default currency: BDT
- Date format: ISO `YYYY-MM-DD`
- Time zone: stored as UTC, rendered in browser locale
- Pagination: 20/page (transactions), 100-200/page (lookups)
- Master data seed runs idempotently on every backend boot.
- Cloudinary upload folder convention: `uploads/transactions`.

## 8. Test Credentials
- **Super Admin**: admin@gitanjalitrade.com / Admin@12345
- See `/app/memory/test_credentials.md`
