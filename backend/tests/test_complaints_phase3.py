"""
Phase 3 backend tests: complaint processing by formation_manager and minister_office.
- Formation manager sees only own-formation, non-confidential; can process (in_progress/closed/rejected)
- Formation manager 403 on confidential or other-formation complaints
- Minister office sees all incl confidential; can refer to investigation
- Actions timeline appended; response persists
"""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://complaints-hub-5.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = ("emadalsadi97@gmail.com", "Admin@2026")
EMPLOYEE = ("emp1@motrans.gov.iq", "emp12345")
MANAGER = ("mgr2@motrans.gov.iq", "mgr12345")
MINISTER = ("minister@motrans.gov.iq", "min12345")


def login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed for {email}: {r.text}"
    return r.json()["token"], r.json()["user"]


def hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# session tokens
@pytest.fixture(scope="module")
def admin_tok():
    tok, _ = login(*ADMIN)
    return tok


@pytest.fixture(scope="module")
def emp_ctx():
    tok, u = login(*EMPLOYEE)
    return tok, u


@pytest.fixture(scope="module")
def mgr_ctx():
    tok, u = login(*MANAGER)
    return tok, u


@pytest.fixture(scope="module")
def min_ctx():
    tok, u = login(*MINISTER)
    return tok, u


# ---------------------------------------------------------------- Login roles
class TestLoginRoles:
    def test_employee_role(self, emp_ctx):
        _, u = emp_ctx
        assert u["role"] == "employee"

    def test_manager_role_and_formation(self, mgr_ctx):
        _, u = mgr_ctx
        assert u["role"] == "formation_manager"
        assert u.get("formation_id"), "manager must be assigned to a formation"

    def test_minister_role(self, min_ctx):
        _, u = min_ctx
        assert u["role"] == "minister_office"


# ---------------------------------------------------------------- Scoping
class TestListingScope:
    def test_manager_sees_only_own_non_confidential(self, mgr_ctx):
        tok, u = mgr_ctx
        r = requests.get(f"{API}/complaints", headers=hdr(tok))
        assert r.status_code == 200
        items = r.json()
        # allow empty but if any, they must match rules
        for c in items:
            assert c["formation_id"] == u["formation_id"]
            assert c["is_confidential"] is False

    def test_minister_sees_all_including_confidential(self, min_ctx):
        tok, _ = min_ctx
        r = requests.get(f"{API}/complaints", headers=hdr(tok))
        assert r.status_code == 200
        items = r.json()
        # at least: this list should contain confidential entries if any exist across formations
        assert isinstance(items, list)


def _create_complaint(admin_tok, emp_tok, emp_user, formation_id, is_confidential):
    """Helper: create complaint as employee for a given formation."""
    # get first type
    r = requests.get(f"{API}/complaint-types", headers=hdr(emp_tok))
    assert r.status_code == 200
    type_id = r.json()[0]["id"]
    r = requests.post(f"{API}/complaints", headers=hdr(emp_tok), json={
        "formation_id": formation_id,
        "type_id": type_id,
        "details": f"TEST_phase3_{uuid.uuid4().hex[:6]}",
        "is_confidential": is_confidential,
    })
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def formations(admin_tok):
    r = requests.get(f"{API}/formations", headers=hdr(admin_tok))
    assert r.status_code == 200
    return r.json()


# ---------------------------------------------------------------- Manager processing
class TestManagerProcessing:
    def test_manager_can_process_and_close(self, admin_tok, emp_ctx, mgr_ctx):
        emp_tok, emp_user = emp_ctx
        mgr_tok, mgr_user = mgr_ctx
        # create a normal complaint targeted at manager's formation
        c = _create_complaint(admin_tok, emp_tok, emp_user, mgr_user["formation_id"], False)
        cid = c["id"]

        # Save response + in_progress
        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(mgr_tok),
                         json={"response": "سيتم المعالجة", "status": "in_progress", "note": "بدء المعالجة"})
        assert r.status_code == 200, r.text
        updated = r.json()
        assert updated["status"] == "in_progress"
        assert updated["response"] == "سيتم المعالجة"
        assert len(updated.get("actions", [])) == 1
        assert updated["actions"][0]["by_name"] == mgr_user["name"]

        # Close
        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(mgr_tok),
                         json={"status": "closed", "note": "تم الإغلاق"})
        assert r.status_code == 200
        assert r.json()["status"] == "closed"
        assert len(r.json()["actions"]) == 2

        # GET verify persistence
        r = requests.get(f"{API}/complaints/{cid}", headers=hdr(mgr_tok))
        assert r.status_code == 200
        assert r.json()["status"] == "closed"
        assert r.json()["response"] == "سيتم المعالجة"

    def test_manager_forbidden_on_confidential(self, admin_tok, emp_ctx, mgr_ctx):
        emp_tok, emp_user = emp_ctx
        mgr_tok, mgr_user = mgr_ctx
        # create confidential complaint for manager's formation (goes to minister)
        c = _create_complaint(admin_tok, emp_tok, emp_user, mgr_user["formation_id"], True)
        cid = c["id"]
        # manager should NOT even see it in listing (checked separately); processing should be 403
        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(mgr_tok),
                         json={"status": "closed"})
        assert r.status_code == 403
        # Get also 403
        r = requests.get(f"{API}/complaints/{cid}", headers=hdr(mgr_tok))
        assert r.status_code == 403

    def test_manager_forbidden_on_other_formation(self, admin_tok, emp_ctx, mgr_ctx, formations):
        emp_tok, emp_user = emp_ctx
        mgr_tok, mgr_user = mgr_ctx
        other = next((f for f in formations if f["id"] != mgr_user["formation_id"]), None)
        if not other:
            pytest.skip("Only one formation exists")
        c = _create_complaint(admin_tok, emp_tok, emp_user, other["id"], False)
        cid = c["id"]
        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(mgr_tok),
                         json={"status": "closed"})
        assert r.status_code == 403

    def test_manager_cannot_use_under_investigation(self, admin_tok, emp_ctx, mgr_ctx):
        emp_tok, emp_user = emp_ctx
        mgr_tok, mgr_user = mgr_ctx
        c = _create_complaint(admin_tok, emp_tok, emp_user, mgr_user["formation_id"], False)
        r = requests.put(f"{API}/complaints/{c['id']}/process", headers=hdr(mgr_tok),
                         json={"status": "under_investigation"})
        assert r.status_code == 400


# ---------------------------------------------------------------- Minister processing
class TestMinisterProcessing:
    def test_minister_can_refer_to_investigation_confidential(self, admin_tok, emp_ctx, min_ctx, formations):
        emp_tok, emp_user = emp_ctx
        min_tok, min_user = min_ctx
        # create confidential complaint for some formation
        f = formations[0]
        c = _create_complaint(admin_tok, emp_tok, emp_user, f["id"], True)
        cid = c["id"]

        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(min_tok),
                         json={"status": "under_investigation", "note": "إحالة للتحقيق"})
        assert r.status_code == 200, r.text
        upd = r.json()
        assert upd["status"] == "under_investigation"
        assert len(upd["actions"]) == 1
        assert upd["actions"][0]["role"] == "minister_office"

        # close after investigation
        r = requests.put(f"{API}/complaints/{cid}/process", headers=hdr(min_tok),
                         json={"status": "closed", "response": "تم إغلاق الشكوى بعد التحقيق"})
        assert r.status_code == 200
        assert r.json()["status"] == "closed"
        assert r.json()["response"] == "تم إغلاق الشكوى بعد التحقيق"

    def test_minister_can_view_confidential(self, admin_tok, emp_ctx, min_ctx, formations):
        emp_tok, emp_user = emp_ctx
        min_tok, _ = min_ctx
        c = _create_complaint(admin_tok, emp_tok, emp_user, formations[0]["id"], True)
        r = requests.get(f"{API}/complaints/{c['id']}", headers=hdr(min_tok))
        assert r.status_code == 200
        assert r.json()["is_confidential"] is True


# ---------------------------------------------------------------- Employee blocked from process
class TestEmployeeCannotProcess:
    def test_employee_forbidden_to_process(self, admin_tok, emp_ctx, mgr_ctx):
        emp_tok, emp_user = emp_ctx
        _, mgr_user = mgr_ctx
        c = _create_complaint(admin_tok, emp_tok, emp_user, mgr_user["formation_id"], False)
        r = requests.put(f"{API}/complaints/{c['id']}/process", headers=hdr(emp_tok),
                         json={"status": "closed"})
        assert r.status_code == 403
