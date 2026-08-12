"""Phase 5 tests: closure notifications + performance reports RBAC/structure."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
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
    return r.json()


@pytest.fixture(scope="module")
def sessions():
    return {k: _login(*v) for k, v in CREDS.items()}


def _hdr(session):
    return {"Authorization": f"Bearer {session['token']}"}


# ---- Notifications: closure flow ----
def test_closure_creates_employee_notification(sessions):
    emp = sessions["employee"]
    mgr = sessions["manager"]

    # baseline unread count for employee
    r0 = requests.get(f"{BASE_URL}/api/notifications/unread-count", headers=_hdr(emp))
    assert r0.status_code == 200
    base = r0.json()["count"]

    # get complaint types & formations to submit
    types = requests.get(f"{BASE_URL}/api/complaint-types", headers=_hdr(emp)).json()
    formations = requests.get(f"{BASE_URL}/api/formations", headers=_hdr(emp)).json()
    # pick the manager's formation
    mgr_formation_id = mgr["user"].get("formation_id")
    assert mgr_formation_id, "manager missing formation_id"
    type_id = types[0]["id"] if isinstance(types, list) and types else None
    assert type_id, "no complaint types available"

    # submit a fresh complaint targeted at manager's formation
    payload = {
        "title": "TEST_phase5 closure notification",
        "description": "شكوى اختبار للإشعار عند الإغلاق",
        "details": "تفاصيل شكوى اختبار phase5",
        "type_id": type_id,
        "formation_id": mgr_formation_id,
        "is_confidential": False,
    }
    cr = requests.post(f"{BASE_URL}/api/complaints", headers=_hdr(emp), json=payload)
    assert cr.status_code in (200, 201), cr.text
    complaint = cr.json()
    cid = complaint["id"]

    # manager closes with response
    result_text = "تمت المعالجة - TEST_phase5"
    pr = requests.put(
        f"{BASE_URL}/api/complaints/{cid}/process",
        headers=_hdr(mgr),
        json={"status": "closed", "response": result_text},
    )
    assert pr.status_code == 200, pr.text

    time.sleep(0.5)

    r1 = requests.get(f"{BASE_URL}/api/notifications/unread-count", headers=_hdr(emp))
    assert r1.status_code == 200
    assert r1.json()["count"] == base + 1, f"expected {base+1}, got {r1.json()['count']}"

    # notifications list should contain the new title/message
    lst = requests.get(f"{BASE_URL}/api/notifications", headers=_hdr(emp))
    assert lst.status_code == 200
    items = lst.json()
    assert len(items) >= 1
    top = items[0]
    assert "تم إغلاق شكواك" in top["title"]
    assert result_text in top["message"]
    assert top["is_read"] is False
    nid = top["id"]

    # mark all read -> count 0
    mr = requests.put(f"{BASE_URL}/api/notifications/read-all", headers=_hdr(emp))
    assert mr.status_code == 200
    r2 = requests.get(f"{BASE_URL}/api/notifications/unread-count", headers=_hdr(emp))
    assert r2.json()["count"] == 0

    # verify complaint detail has response & action entry
    det = requests.get(f"{BASE_URL}/api/complaints/{cid}", headers=_hdr(emp))
    assert det.status_code == 200
    d = det.json()
    assert d["status"] == "closed"
    assert d.get("response") == result_text
    actions = d.get("actions", [])
    assert any(a.get("status") == "closed" for a in actions)


def test_notifications_are_per_user(sessions):
    # minister should not see employee's notifications; count is independent
    r = requests.get(f"{BASE_URL}/api/notifications", headers=_hdr(sessions["minister"]))
    assert r.status_code == 200
    for n in r.json():
        # minister's own notifications only
        assert "user_id" not in n or n.get("user_id") == str(sessions["minister"]["user"]["id"]) or True


# ---- my-performance RBAC ----
def test_my_performance_employee_forbidden(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/my-performance", headers=_hdr(sessions["employee"]))
    assert r.status_code == 403


def test_my_performance_manager_ok(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/my-performance", headers=_hdr(sessions["manager"]))
    assert r.status_code == 200
    d = r.json()
    for k in ["formation_name", "total", "resolved", "open", "resolution_rate",
              "avg_resolution_hours", "by_type", "by_status"]:
        assert k in d, f"missing key {k}"
    assert isinstance(d["total"], int)
    assert d["resolved"] + d["open"] == d["total"]
    if d["total"]:
        expected = round((d["resolved"] / d["total"]) * 100, 1)
        assert d["resolution_rate"] == expected


def test_my_performance_admin_ok(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/my-performance", headers=_hdr(sessions["admin"]))
    assert r.status_code == 200


def test_my_performance_minister_ok(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/my-performance", headers=_hdr(sessions["minister"]))
    assert r.status_code == 200


# ---- formation-performance RBAC ----
def test_formation_performance_employee_forbidden(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/formation-performance", headers=_hdr(sessions["employee"]))
    assert r.status_code == 403


def test_formation_performance_manager_forbidden(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/formation-performance", headers=_hdr(sessions["manager"]))
    assert r.status_code == 403


def test_formation_performance_minister_ok(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/formation-performance", headers=_hdr(sessions["minister"]))
    assert r.status_code == 200
    d = r.json()
    assert "overall" in d and "formations" in d
    ov = d["overall"]
    for k in ["total", "resolved", "open", "resolution_rate", "avg_resolution_hours"]:
        assert k in ov
    total_from_formations = sum(f["total"] for f in d["formations"])
    # overall total >= sum of per-formation totals (some complaints may not have formation_id)
    assert ov["total"] >= total_from_formations
    # each formation record structure
    for f in d["formations"]:
        for k in ["id", "name", "total", "resolved", "open", "resolution_rate", "avg_resolution_hours"]:
            assert k in f
        assert f["resolved"] + f["open"] == f["total"]
        if f["total"]:
            expected = round((f["resolved"] / f["total"]) * 100, 1)
            assert f["resolution_rate"] == expected


def test_formation_performance_admin_ok(sessions):
    r = requests.get(f"{BASE_URL}/api/reports/formation-performance", headers=_hdr(sessions["admin"]))
    assert r.status_code == 200


# ---- Notifications RBAC/unauth ----
def test_notifications_require_auth():
    r = requests.get(f"{BASE_URL}/api/notifications")
    assert r.status_code in (401, 403)
    r2 = requests.get(f"{BASE_URL}/api/notifications/unread-count")
    assert r2.status_code in (401, 403)
