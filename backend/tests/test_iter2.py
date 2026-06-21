"""Iteration 2 backend tests for Gitanjali Trade Portal.

Covers: forgot/reset password, TOTP 2FA flow, FX rates, Assets,
Liabilities, Corrections, CSV import / Excel export, Documents,
My Submissions filter.

IMPORTANT: At end of session, fixture _cleanup_iter2 disables 2FA on the
seeded super admin and removes any TEST_ rows.
"""
import io
import os
import csv
import time
import uuid
import pytest
import pyotp
import requests
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "REACT_APP_BACKEND_URL must be set"
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@gitanjalitrade.com"
ADMIN_PASSWORD = "Admin@12345"


# -------------------- Fixtures (session-scoped) --------------------------
@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def admin_headers(session):
    r = session.post(f"{API}/auth/login",
                     json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}",
            "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def companies(session, admin_headers):
    r = session.get(f"{API}/companies", headers=admin_headers)
    items = r.json() if isinstance(r.json(), list) else r.json().get("items", [])
    assert items
    return items


# Shared state across tests
_state: dict = {}


# -------------------- Forgot / Reset password ----------------------------
class TestForgotResetPassword:
    def test_forgot_known_email(self, session):
        r = session.post(f"{API}/auth/forgot-password",
                         json={"email": ADMIN_EMAIL})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("ok") is True
        assert "mail_configured" in d

    def test_forgot_unknown_email_no_enumeration(self, session):
        r = session.post(f"{API}/auth/forgot-password",
                         json={"email": f"TEST_nonexistent_{uuid.uuid4().hex[:6]}@example.com"})
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_reset_invalid_token_rejected(self, session):
        r = session.post(f"{API}/auth/reset-password",
                         json={"token": "garbage_invalid_token_xyz",
                               "password": "NewPass@12345"})
        assert r.status_code == 400


# -------------------- 2FA enrollment / login -----------------------------
class TestTwoFA:
    """Enrolls 2FA on super_admin then disables it. Must run as a class
    so cleanup happens in `test_zz_disable`. Tests are alphabetically ordered."""

    def test_aa_status_initially_false(self, session, admin_headers):
        r = session.get(f"{API}/auth/2fa/status", headers=admin_headers)
        assert r.status_code == 200
        # Could be True if previous run failed cleanup — disable first
        if r.json().get("totp_enabled"):
            pytest.skip("2FA already enabled (stale state) — manual cleanup needed")
        assert r.json()["totp_enabled"] is False

    def test_bb_enroll_returns_secret(self, session, admin_headers):
        r = session.post(f"{API}/auth/2fa/enroll", headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("secret", "otpauth_uri", "qr_png_base64"):
            assert k in d and d[k]
        _state["totp_secret"] = d["secret"]
        # otpauth URI should reference issuer
        assert d["otpauth_uri"].startswith("otpauth://totp/")

    def test_cc_verify_enables_totp(self, session, admin_headers):
        secret = _state["totp_secret"]
        code = pyotp.TOTP(secret).now()
        r = session.post(f"{API}/auth/2fa/verify",
                         headers=admin_headers, json={"code": code})
        assert r.status_code == 200, r.text
        assert r.json()["totp_enabled"] is True
        # Status reflects enabled
        s = session.get(f"{API}/auth/2fa/status", headers=admin_headers)
        assert s.json()["totp_enabled"] is True

    def test_dd_login_without_code_returns_challenge(self, session):
        r = session.post(f"{API}/auth/login",
                         json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("requires_2fa") is True
        assert d.get("challenge_token")
        _state["challenge_token"] = d["challenge_token"]

    def test_ee_login_2fa_completes(self, session):
        code = pyotp.TOTP(_state["totp_secret"]).now()
        r = session.post(f"{API}/auth/login/2fa",
                         json={"challenge_token": _state["challenge_token"],
                               "code": code})
        assert r.status_code == 200, r.text
        d = r.json()
        assert "access_token" in d and d["user"]["email"] == ADMIN_EMAIL
        # Use this fresh token going forward in cleanup
        _state["fresh_access"] = d["access_token"]

    def test_zz_disable_cleanup(self, session):
        """CRITICAL cleanup — disable 2FA so next runs are not locked out."""
        token = _state.get("fresh_access")
        assert token, "missing fresh access token from 2fa login"
        h = {"Authorization": f"Bearer {token}",
             "Content-Type": "application/json"}
        code = pyotp.TOTP(_state["totp_secret"]).now()
        r = session.post(f"{API}/auth/2fa/disable", headers=h,
                         json={"code": code})
        assert r.status_code == 200, r.text
        assert r.json()["totp_enabled"] is False


# -------------------- FX rates ------------------------------------------
class TestFxRates:
    def test_base_currency(self, session, admin_headers):
        r = session.get(f"{API}/fx/base", headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["base_currency"] == "BDT"

    def test_create_rate_admin(self, session, admin_headers):
        payload = {"date": "2026-01-15", "from_currency": "usd",
                   "to_currency": "BDT", "rate": 119.5, "source": "manual"}
        r = session.post(f"{API}/fx", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["from_currency"] == "USD" and d["rate"] == 119.5
        _state["fx_id"] = d["id"]

    def test_list_rates_contains_it(self, session, admin_headers):
        r = session.get(f"{API}/fx", headers=admin_headers,
                        params={"from_currency": "USD"})
        assert r.status_code == 200
        ids = {x["id"] for x in r.json()["items"]}
        assert _state["fx_id"] in ids

    def test_latest_rate(self, session, admin_headers):
        r = session.get(f"{API}/fx/latest", headers=admin_headers,
                        params={"from_currency": "USD"})
        assert r.status_code == 200
        d = r.json()
        assert d["from_currency"] == "USD" and d["to_currency"] == "BDT"
        assert d.get("rate") == 119.5

    def test_suggest_endpoint(self, session, admin_headers):
        r = session.get(f"{API}/fx/suggest", headers=admin_headers,
                        params={"from_currency": "USD", "to_currency": "BDT"})
        # Either returns a rate or ok:false (public API may be down).
        assert r.status_code == 200, r.text
        d = r.json()
        assert "ok" in d  # graceful failure key present

    def test_delete_rate(self, session, admin_headers):
        r = session.delete(f"{API}/fx/{_state['fx_id']}", headers=admin_headers)
        assert r.status_code == 200

    def test_editor_cannot_create(self, session, admin_headers):
        # Create an editor user
        email = f"TEST_editor_{uuid.uuid4().hex[:6]}@example.com"
        cr = session.post(f"{API}/users", headers=admin_headers, json={
            "email": email, "name": "TEST Editor", "password": "Pass@1234",
            "role": "editor", "branch_code": "dhaka",
        })
        assert cr.status_code in (200, 201), cr.text
        _state["editor_id"] = cr.json()["id"]
        _state["editor_email"] = email
        lr = session.post(f"{API}/auth/login",
                          json={"email": email, "password": "Pass@1234"})
        assert lr.status_code == 200, lr.text
        editor_h = {"Authorization": f"Bearer {lr.json()['access_token']}",
                    "Content-Type": "application/json"}
        _state["editor_h"] = editor_h
        r = session.post(f"{API}/fx", headers=editor_h, json={
            "date": "2026-01-16", "from_currency": "EUR",
            "to_currency": "BDT", "rate": 130.0,
        })
        assert r.status_code == 403


# -------------------- Assets --------------------------------------------
class TestAssets:
    def test_create_asset(self, session, admin_headers, companies):
        cid = companies[0]["id"]
        payload = {
            "company_id": cid, "branch_code": "dhaka",
            "name": "TEST_Laptop", "category": "IT",
            "purchase_date": "2025-01-15", "purchase_cost": 120000.0,
            "salvage_value": 12000.0, "useful_life_months": 36,
        }
        r = session.post(f"{API}/assets", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["name"] == "TEST_Laptop"
        assert "depreciation" in d
        dep = d["depreciation"]
        for k in ("accumulated", "book_value", "months_elapsed"):
            assert k in dep
        _state["asset_id"] = d["id"]

    def test_list_assets_depreciation(self, session, admin_headers):
        r = session.get(f"{API}/assets", headers=admin_headers)
        assert r.status_code == 200
        items = r.json()["items"]
        found = [a for a in items if a["id"] == _state["asset_id"]]
        assert found and "depreciation" in found[0]

    def test_summary_totals(self, session, admin_headers):
        r = session.get(f"{API}/assets/summary/totals", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("count", "total_purchase_cost",
                  "accumulated_depreciation", "net_book_value"):
            assert k in d
        assert d["count"] >= 1

    def test_editor_cannot_delete(self, session):
        r = session.delete(f"{API}/assets/{_state['asset_id']}",
                           headers=_state["editor_h"])
        assert r.status_code == 403

    def test_admin_delete(self, session, admin_headers):
        r = session.delete(f"{API}/assets/{_state['asset_id']}",
                           headers=admin_headers)
        assert r.status_code == 200


# -------------------- Liabilities ---------------------------------------
class TestLiabilities:
    def test_create(self, session, admin_headers, companies):
        cid = companies[0]["id"]
        payload = {
            "company_id": cid, "branch_code": "dhaka",
            "name": "TEST_BankLoan", "kind": "loan", "lender": "TEST_Bank",
            "principal": 500000.0, "interest_rate": 8.5,
            "start_date": "2025-06-01", "outstanding": 480000.0,
        }
        r = session.post(f"{API}/liabilities", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["principal"] == 500000.0 and d["outstanding"] == 480000.0
        _state["liab_id"] = d["id"]

    def test_update_outstanding(self, session, admin_headers):
        r = session.patch(f"{API}/liabilities/{_state['liab_id']}",
                          headers=admin_headers, json={"outstanding": 450000.0})
        assert r.status_code == 200, r.text
        # Verify persisted
        g = session.get(f"{API}/liabilities", headers=admin_headers)
        liab = next(x for x in g.json()["items"] if x["id"] == _state["liab_id"])
        assert liab["outstanding"] == 450000.0

    def test_summary(self, session, admin_headers):
        r = session.get(f"{API}/liabilities/summary/totals", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("count", "total_principal", "total_outstanding", "by_kind"):
            assert k in d

    def test_editor_cannot_delete(self, session):
        r = session.delete(f"{API}/liabilities/{_state['liab_id']}",
                           headers=_state["editor_h"])
        assert r.status_code == 403

    def test_admin_delete(self, session, admin_headers):
        r = session.delete(f"{API}/liabilities/{_state['liab_id']}",
                           headers=admin_headers)
        assert r.status_code == 200


# -------------------- Correction workflow -------------------------------
class TestCorrections:
    def test_setup_create_and_approve_earning(self, session, admin_headers, companies):
        payload = {
            "company_id": companies[0]["id"], "branch_code": "dhaka",
            "date": "2026-01-15", "purpose": "TEST_corr_earn",
            "client_name": "TEST_Client", "amount": 1000.0,
        }
        r = session.post(f"{API}/earnings", headers=admin_headers, json=payload)
        assert r.status_code == 201, r.text
        eid = r.json()["id"]
        ap = session.post(f"{API}/earnings/{eid}/approve", headers=admin_headers)
        assert ap.status_code == 200
        _state["earn_for_corr"] = eid

    def test_create_correction(self, session, admin_headers):
        r = session.post(f"{API}/corrections", headers=admin_headers, json={
            "entity_type": "earning",
            "entity_id": _state["earn_for_corr"],
            "reason": "Wrong amount entered",
            "proposed_changes": {"amount": 1234.0},
        })
        assert r.status_code == 201, r.text
        _state["corr_id"] = r.json()["id"]

    def test_duplicate_pending_returns_409(self, session, admin_headers):
        r = session.post(f"{API}/corrections", headers=admin_headers, json={
            "entity_type": "earning",
            "entity_id": _state["earn_for_corr"],
            "reason": "duplicate",
            "proposed_changes": {"amount": 2000.0},
        })
        assert r.status_code == 409

    def test_list_corrections_has_transaction_snapshot(self, session, admin_headers):
        r = session.get(f"{API}/corrections", headers=admin_headers,
                        params={"status": "pending"})
        assert r.status_code == 200
        match = [x for x in r.json()["items"] if x["id"] == _state["corr_id"]]
        assert match
        assert match[0].get("transaction") is not None
        assert match[0]["transaction"]["id"] == _state["earn_for_corr"]

    def test_review_apply_changes(self, session, admin_headers):
        r = session.post(f"{API}/corrections/{_state['corr_id']}/review",
                         headers=admin_headers,
                         json={"status": "approved", "apply_changes": True})
        assert r.status_code == 200, r.text
        # Verify earning's amount became 1234
        g = session.get(f"{API}/earnings/{_state['earn_for_corr']}",
                        headers=admin_headers)
        assert g.status_code == 200
        assert g.json()["amount"] == 1234.0

    def test_cleanup_earning(self, session, admin_headers):
        session.delete(f"{API}/earnings/{_state['earn_for_corr']}",
                       headers=admin_headers)


# -------------------- CSV import / Excel export -------------------------
class TestImportExport:
    def test_template_download(self, session, admin_headers):
        r = session.get(f"{API}/import-templates/earning.csv",
                        headers=admin_headers)
        assert r.status_code == 200
        assert "date" in r.text and "company_id" in r.text

    def test_csv_import_earnings(self, session, admin_headers, companies):
        cid = companies[0]["id"]
        headers = ["date", "time", "company_id", "branch_code", "purpose",
                   "client_name", "country", "currency", "amount",
                   "payment_mode", "ref_no", "notes"]
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(headers)
        w.writerow(["2026-01-20", "10:00", cid, "dhaka", "TEST_import_1",
                    "TEST_Client", "BD", "BDT", "1500", "cash", "R1", ""])
        w.writerow(["2026-01-21", "11:00", cid, "dhaka", "TEST_import_2",
                    "TEST_Client", "BD", "BDT", "2500", "bank_transfer", "R2", ""])
        files = {"file": ("earnings.csv", buf.getvalue(), "text/csv")}
        # multipart — drop json content-type
        h = {"Authorization": admin_headers["Authorization"]}
        r = requests.post(f"{API}/earnings/import", headers=h, files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["inserted"] == 2, f"errors={d.get('errors')}"
        assert d["errors"] == []

    def test_excel_export_earnings(self, session, admin_headers):
        r = session.get(f"{API}/earnings/export.xlsx", headers=admin_headers)
        assert r.status_code == 200, r.text
        ct = r.headers.get("content-type", "")
        assert "spreadsheetml" in ct, ct
        assert r.content[:2] == b"PK"  # xlsx is a zip

    def test_excel_export_expenses(self, session, admin_headers):
        r = session.get(f"{API}/expenses/export.xlsx", headers=admin_headers)
        assert r.status_code == 200
        assert "spreadsheetml" in r.headers.get("content-type", "")

    def test_excel_export_pnl(self, session, admin_headers):
        r = session.get(f"{API}/reports/pnl.xlsx", headers=admin_headers,
                        params={"period": "monthly"})
        assert r.status_code == 200, r.text
        assert "spreadsheetml" in r.headers.get("content-type", "")


# -------------------- Documents -----------------------------------------
class TestDocuments:
    def test_list(self, session, admin_headers):
        r = session.get(f"{API}/documents", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert "items" in d and "total" in d


# -------------------- My submissions ------------------------------------
class TestMySubmissions:
    def test_mine_filter(self, session, admin_headers):
        # All current earnings created by super_admin should be returned;
        # without mine, super_admin sees all.
        r1 = session.get(f"{API}/earnings", headers=admin_headers)
        r2 = session.get(f"{API}/earnings", headers=admin_headers,
                         params={"mine": "true"})
        assert r1.status_code == 200 and r2.status_code == 200
        # admin's submissions <= all
        assert len(r2.json()["items"]) <= len(r1.json()["items"])


# -------------------- Final cleanup -------------------------------------
@pytest.fixture(scope="session", autouse=True)
def _final_cleanup(session):
    yield
    try:
        r = session.post(f"{API}/auth/login",
                         json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        if r.status_code != 200:
            # Maybe 2FA wasn't disabled — best effort
            return
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}

        # Make sure 2FA is not stuck on
        try:
            secret = _state.get("totp_secret")
            if secret:
                code = pyotp.TOTP(secret).now()
                session.post(f"{API}/auth/2fa/disable", headers={**h, "Content-Type": "application/json"},
                             json={"code": code})
        except Exception:
            pass

        # Clean TEST_ data
        for kind in ("earnings", "expenses", "payables", "receivables"):
            for item in session.get(f"{API}/{kind}", headers=h,
                                    params={"search": "TEST_", "limit": 500}).json().get("items", []):
                session.delete(f"{API}/{kind}/{item['id']}", headers=h)
        # Editor user
        if _state.get("editor_id"):
            session.delete(f"{API}/users/{_state['editor_id']}", headers=h)
        # Stale FX rate id if not deleted
        if _state.get("fx_id"):
            session.delete(f"{API}/fx/{_state['fx_id']}", headers=h)
    except Exception:
        pass
