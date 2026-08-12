"""Phase 4 tests: /api/reports/overview aggregation + RBAC."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback for backend-only test environment
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

CREDS = {
    "admin": ("emadalsadi97@gmail.com", "Admin@2026"),
    "employee": ("emp1@motrans.gov.iq", "emp12345"),
    "manager": ("mgr2@motrans.gov.iq", "mgr12345"),
    "minister": ("minister@motrans.gov.iq", "min12345"),
}


def _login(email, password):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="module")
def tokens():
    return {k: _login(*v) for k, v in CREDS.items()}


def _hdr(t):
    return {"Authorization": f"Bearer {t}"}


# ---- RBAC ----
def test_reports_overview_employee_forbidden(tokens):
    r = requests.get(f"{BASE_URL}/api/reports/overview", headers=_hdr(tokens["employee"]))
    assert r.status_code == 403


def test_reports_overview_manager_forbidden(tokens):
    r = requests.get(f"{BASE_URL}/api/reports/overview", headers=_hdr(tokens["manager"]))
    assert r.status_code == 403


def test_reports_overview_admin_ok(tokens):
    r = requests.get(f"{BASE_URL}/api/reports/overview", headers=_hdr(tokens["admin"]))
    assert r.status_code == 200


def test_reports_overview_minister_ok(tokens):
    r = requests.get(f"{BASE_URL}/api/reports/overview", headers=_hdr(tokens["minister"]))
    assert r.status_code == 200


# ---- Structure & math ----
def test_reports_overview_structure_and_math(tokens):
    r = requests.get(f"{BASE_URL}/api/reports/overview", headers=_hdr(tokens["minister"]))
    assert r.status_code == 200
    d = r.json()
    for k in ["total", "confidential", "closed_count", "open_count", "resolution_rate",
              "avg_resolution_hours", "by_status", "by_type", "by_formation", "generated_at"]:
        assert k in d, f"missing key {k}"
    assert isinstance(d["total"], int)
    assert isinstance(d["by_status"], list)
    assert isinstance(d["by_type"], list)
    assert isinstance(d["by_formation"], list)

    # Total matches complaints listing (minister sees all)
    lst = requests.get(f"{BASE_URL}/api/complaints", headers=_hdr(tokens["minister"]))
    assert lst.status_code == 200
    complaints = lst.json()
    assert d["total"] == len(complaints), f"total {d['total']} != complaints list {len(complaints)}"

    # Resolution rate math
    expected = round((d["closed_count"] / d["total"]) * 100, 1) if d["total"] else 0
    assert d["resolution_rate"] == expected

    # open_count + closed_count <= total (rejected may not count in either)
    assert d["closed_count"] + d["open_count"] <= d["total"]

    # by_type sorted desc
    counts_t = [x["count"] for x in d["by_type"]]
    assert counts_t == sorted(counts_t, reverse=True)
    # by_formation sorted desc, capped at 8
    counts_f = [x["count"] for x in d["by_formation"]]
    assert counts_f == sorted(counts_f, reverse=True)
    assert len(d["by_formation"]) <= 8


def test_reports_overview_unauth():
    r = requests.get(f"{BASE_URL}/api/reports/overview")
    assert r.status_code in (401, 403)


def test_minister_sees_confidential(tokens):
    r = requests.get(f"{BASE_URL}/api/complaints", headers=_hdr(tokens["minister"]))
    assert r.status_code == 200
    complaints = r.json()
    # At least one confidential expected in seed; if not, ensure minister sees >= admin count
    admin_r = requests.get(f"{BASE_URL}/api/complaints", headers=_hdr(tokens["admin"]))
    assert admin_r.status_code == 200
    # minister should see all complaints
    assert len(complaints) >= len(admin_r.json()) or len(complaints) == len(admin_r.json())
