"""End-to-end backend tests for the Gitanjali Trade Accounting Portal.

Uses the public REACT_APP_BACKEND_URL (preview ingress) so it tests exactly
what the UI sees. The super-admin is pre-seeded by the backend lifespan.
"""
import os
import time
import uuid
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

# Load frontend .env where REACT_APP_BACKEND_URL is the source of truth
load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "REACT_APP_BACKEND_URL must be set"
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@gitanjalitrade.com"
ADMIN_PASSWORD = "Admin@12345"


# ---------- Fixtures --------------------------------------------------------
@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def admin_tokens(session):
    r = session.post(f"{API}/auth/login",
                     json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="session")
def admin_headers(admin_tokens):
    return {"Authorization": f"Bearer {admin_tokens['access_token']}",
            "Content-Type": "application/json"}


def _unwrap(payload):
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        return payload.get("items", [])
    return []


@pytest.fixture(scope="session")
def companies_list(session, admin_headers):
    r = session.get(f"{API}/companies", headers=admin_headers)
    assert r.status_code == 200
    return _unwrap(r.json())


# Module-level state dicts (class-scoped fixtures with self are deprecated)
_tx_state: dict = {}
_rbac_state: dict = {}


# ---------- Health ----------------------------------------------------------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

    def test_health(self, session):
        r = session.get(f"{API}/health")
        assert r.status_code == 200 and r.json()["ok"] is True


# ---------- Auth ------------------------------------------------------------
class TestAuth:
    def test_login_success(self, session):
        r = session.post(f"{API}/auth/login",
                         json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        for key in ("access_token", "refresh_token", "user"):
            assert key in data
        assert data["user"]["role"] == "super_admin"
        assert data["user"]["email"] == ADMIN_EMAIL

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login",
                         json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me(self, session, admin_headers):
        r = session.get(f"{API}/auth/me", headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_refresh(self, session, admin_tokens):
        r = session.post(f"{API}/auth/refresh",
                         json={"refresh_token": admin_tokens["refresh_token"]})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "access_token" in body and "refresh_token" in body


# ---------- Master Data -----------------------------------------------------
class TestMasterData:
    def test_companies(self, session, admin_headers):
        r = session.get(f"{API}/companies", headers=admin_headers)
        assert r.status_code == 200
        items = _unwrap(r.json())
        assert len(items) == 11, f"Expected 11 companies, got {len(items)}"
        slugs = {c["slug"] for c in items}
        expected = {"fly8","bepro-it","bepro-training","bepro-business","bepro-jobs",
                    "bepro-media","priyo-pet","gitanjali-agro","startup-grind",
                    "gitanjali-real-estate","megapreneurs"}
        assert expected.issubset(slugs)

    def test_branches(self, session, admin_headers):
        r = session.get(f"{API}/branches", headers=admin_headers)
        assert r.status_code == 200
        data = r.json()
        items = data.get("items", data) if isinstance(data, dict) else data
        codes = {b["code"] for b in items}
        assert codes == {"dhaka", "khulna"}


# ---------- Dashboard -------------------------------------------------------
class TestDashboard:
    def test_summary(self, session, admin_headers):
        r = session.get(f"{API}/dashboard/summary", headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("total_earnings","total_expenses","total_payable",
                  "total_receivable","net_profit","cash_flow",
                  "profit_margin","monthly_growth"):
            assert k in d, f"Missing KPI {k}: {d}"

    def test_by_company(self, session, admin_headers):
        r = session.get(f"{API}/dashboard/by-company", headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        items = d.get("companies", d.get("items", d if isinstance(d, list) else []))
        assert len(items) == 11, f"Expected 11 by-company entries, got {len(items)}"

    def test_by_branch(self, session, admin_headers):
        r = session.get(f"{API}/dashboard/by-branch", headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        items = d.get("branches", d.get("items", d if isinstance(d, list) else []))
        assert len(items) == 2, f"Expected 2 by-branch entries, got {len(items)}"


# ---------- Transactions CRUD ----------------------------------------------
class TestTransactionsCRUD:
    """End-to-end CRUD for earnings, expenses, payables, receivables."""

    state = _tx_state

    def test_create_earning(self, session, admin_headers, companies_list):
        state = self.state
        company_id = companies_list[0]["id"]
        payload = {
            "company_id": company_id, "branch_code": "dhaka",
            "date": "2026-01-15", "purpose": "TEST_invoice_alpha",
            "client_name": "TEST_Client", "amount": 5000.0, "currency": "BDT",
        }
        r = session.post(f"{API}/earnings", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["amount"] == 5000.0 and d["approval_status"] == "pending"
        state["earning_id"] = d["id"]
        state["company_id"] = company_id

    def test_list_earnings(self, session, admin_headers):
        state = self.state
        r = session.get(f"{API}/earnings", headers=admin_headers)
        assert r.status_code == 200
        ids = {x["id"] for x in r.json()["items"]}
        assert state["earning_id"] in ids

    def test_filter_earnings(self, session, admin_headers):
        state = self.state
        r = session.get(f"{API}/earnings",
                        headers=admin_headers,
                        params={"branch_code": "dhaka",
                                "company_id": state["company_id"],
                                "date_from": "2026-01-01",
                                "date_to": "2026-01-31",
                                "search": "TEST_invoice"})
        assert r.status_code == 200
        items = r.json()["items"]
        assert all(x["branch_code"] == "dhaka" for x in items)
        assert any(x["id"] == state["earning_id"] for x in items)

    def test_approve_earning(self, session, admin_headers):
        state = self.state
        r = session.post(f"{API}/earnings/{state['earning_id']}/approve",
                         headers=admin_headers)
        assert r.status_code == 200, r.text
        assert r.json()["approval_status"] == "approved"

    def test_create_expense(self, session, admin_headers, companies_list):
        state = self.state
        payload = {
            "company_id": companies_list[0]["id"], "branch_code": "khulna",
            "date": "2026-01-10", "category": "Rent",
            "purpose": "TEST_office_rent", "amount": 1200.0,
        }
        r = session.post(f"{API}/expenses", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        state["expense_id"] = r.json()["id"]

    def test_create_payable(self, session, admin_headers, companies_list):
        state = self.state
        payload = {
            "company_id": companies_list[0]["id"], "branch_code": "dhaka",
            "date": "2026-01-12", "vendor": "TEST_Vendor",
            "purpose": "TEST_supplier_payment", "amount": 800.0,
        }
        r = session.post(f"{API}/payables", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        state["payable_id"] = r.json()["id"]
        assert r.json()["status"] == "pending"

    def test_create_receivable(self, session, admin_headers, companies_list):
        state = self.state
        payload = {
            "company_id": companies_list[0]["id"], "branch_code": "dhaka",
            "date": "2026-01-14", "client_name": "TEST_Client_R",
            "purpose": "TEST_receivable_invoice", "amount": 2200.0,
        }
        r = session.post(f"{API}/receivables", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        state["receivable_id"] = r.json()["id"]
        assert r.json()["status"] == "pending"

    def test_delete_all(self, session, admin_headers):
        state = self.state
        for kind, key in [("earnings","earning_id"), ("expenses","expense_id"),
                          ("payables","payable_id"), ("receivables","receivable_id")]:
            r = session.delete(f"{API}/{kind}/{state[key]}", headers=admin_headers)
            assert r.status_code == 200, f"{kind} delete failed: {r.text}"
            # Verify gone
            r2 = session.get(f"{API}/{kind}/{state[key]}", headers=admin_headers)
            assert r2.status_code == 404


# ---------- Users / RBAC ----------------------------------------------------
class TestUsersAndRBAC:
    state = _rbac_state

    def test_create_branch_admin(self, session, admin_headers):
        state = self.state
        email = f"TEST_branchadmin_{uuid.uuid4().hex[:6]}@example.com"
        payload = {"email": email, "name": "TEST Branch Admin",
                   "password": "Pass@1234", "role": "branch_admin",
                   "branch_code": "dhaka"}
        r = session.post(f"{API}/users", headers=admin_headers, json=payload)
        assert r.status_code in (200, 201), r.text
        state["ba_id"] = r.json()["id"]
        state["ba_email"] = email
        state["ba_password"] = "Pass@1234"

    def test_branch_admin_login(self, session):
        state = self.state
        r = session.post(f"{API}/auth/login",
                         json={"email": state["ba_email"],
                               "password": state["ba_password"]})
        assert r.status_code == 200, r.text
        state["ba_token"] = r.json()["access_token"]
        assert r.json()["user"]["role"] == "branch_admin"

    def test_branch_admin_cannot_list_users(self, session):
        state = self.state
        h = {"Authorization": f"Bearer {state['ba_token']}",
             "Content-Type": "application/json"}
        r = session.get(f"{API}/users", headers=h)
        assert r.status_code == 403

    def test_branch_admin_scoped_earnings(self, session, admin_headers,
                                          companies_list):
        state = self.state
        # Create one Dhaka and one Khulna earning as admin
        cid = companies_list[0]["id"]
        for branch in ("dhaka", "khulna"):
            session.post(f"{API}/earnings", headers=admin_headers, json={
                "company_id": cid, "branch_code": branch,
                "date": "2026-01-16", "purpose": f"TEST_scope_{branch}",
                "client_name": "TEST", "amount": 100.0,
            })
        # As branch_admin (dhaka), should only see dhaka
        h = {"Authorization": f"Bearer {state['ba_token']}",
             "Content-Type": "application/json"}
        r = session.get(f"{API}/earnings", headers=h,
                        params={"search": "TEST_scope"})
        assert r.status_code == 200
        items = r.json()["items"]
        assert all(x["branch_code"] == "dhaka" for x in items)
        assert any("dhaka" in x["purpose"] for x in items)
        assert not any("khulna" in x["purpose"] for x in items)

    def test_branch_admin_no_audit(self, session):
        state = self.state
        h = {"Authorization": f"Bearer {state['ba_token']}"}
        r = session.get(f"{API}/audit-logs", headers=h)
        assert r.status_code == 403


# ---------- Reports / Audit / Notifications / Cloudinary --------------------
class TestReports:
    def test_pnl_monthly(self, session, admin_headers):
        r = session.get(f"{API}/reports/pnl",
                        headers=admin_headers, params={"period": "monthly"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert "rows" in d and "totals" in d
        for k in ("revenue", "expense", "profit"):
            assert k in d["totals"]


class TestAuditLogs:
    def test_admin_can_list(self, session, admin_headers):
        r = session.get(f"{API}/audit-logs", headers=admin_headers)
        assert r.status_code == 200
        items = r.json()["items"]
        # Login events should exist after our prior tests
        actions = {x.get("action") for x in items}
        assert "login" in actions or len(items) > 0


class TestNotifications:
    def test_list(self, session, admin_headers):
        r = session.get(f"{API}/notifications", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert "items" in d and "unread" in d


class TestCloudinary:
    def test_signature_ok(self, session, admin_headers):
        r = session.get(f"{API}/uploads/signature",
                        headers=admin_headers,
                        params={"folder": "uploads/transactions"})
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("signature", "timestamp", "api_key", "cloud_name"):
            assert k in d, f"missing {k}"

    def test_signature_bad_folder(self, session, admin_headers):
        r = session.get(f"{API}/uploads/signature",
                        headers=admin_headers,
                        params={"folder": "illegal"})
        assert r.status_code == 400


# ---------- Cleanup ---------------------------------------------------------
@pytest.fixture(scope="session", autouse=True)
def _cleanup_test_data(session):
    yield
    try:
        r = session.post(f"{API}/auth/login",
                         json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        if r.status_code != 200:
            return
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        for kind in ("earnings", "expenses", "payables", "receivables"):
            lst = session.get(f"{API}/{kind}", headers=h,
                              params={"search": "TEST_", "limit": 500}).json().get("items", [])
            for item in lst:
                session.delete(f"{API}/{kind}/{item['id']}", headers=h)
        ulst = session.get(f"{API}/users", headers=h, params={"limit": 500})
        if ulst.status_code == 200:
            for u in ulst.json().get("items", []):
                if str(u.get("email","")).startswith("TEST_"):
                    session.delete(f"{API}/users/{u['id']}", headers=h)
    except Exception:
        pass
