"""Backend tests for Phase 6: username login, section heads CRUD, transfer flow, RBAC."""
import os
import time
import uuid
import requests
import pytest

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
API = f"{BASE_URL}/api"


def login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"username": identifier, "password": password})
    return r


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def admin_token():
    r = login("admin", "admin123")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["user"]["role"] == "admin"
    return data["token"]


@pytest.fixture(scope="module")
def manager_login():
    r = login("mgr2@motrans.gov.iq", "mgr12345")  # backward compat: email in username field
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def manager_token(manager_login):
    return manager_login["token"]


@pytest.fixture(scope="module")
def employee_login():
    r = login("emp1@motrans.gov.iq", "emp12345")
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def employee_token(employee_login):
    return employee_login["token"]


# ---------- Login tests ----------
class TestLogin:
    def test_admin_login_by_username(self):
        r = login("admin", "admin123")
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "admin"

    def test_login_by_email_backward_compat(self):
        r = login("emp1@motrans.gov.iq", "emp12345")
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "employee"

    def test_login_invalid(self):
        r = login("admin", "wrongpass")
        assert r.status_code == 401


# ---------- Section heads CRUD ----------
class TestSectionHeadsCRUD:
    unique_username = f"testsh_{uuid.uuid4().hex[:8]}"
    created_id = None

    def test_employee_cannot_list_section_heads(self, employee_token):
        r = requests.get(f"{API}/section-heads", headers=auth_headers(employee_token))
        assert r.status_code == 403

    def test_manager_can_list_section_heads(self, manager_token):
        r = requests.get(f"{API}/section-heads", headers=auth_headers(manager_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_manager_creates_section_head(self, manager_token):
        payload = {"name": "TEST قسم", "username": TestSectionHeadsCRUD.unique_username, "password": "sec12345"}
        r = requests.post(f"{API}/section-heads", json=payload, headers=auth_headers(manager_token))
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["role"] == "section_head"
        assert data["username"] == TestSectionHeadsCRUD.unique_username
        TestSectionHeadsCRUD.created_id = data["id"]

    def test_created_section_head_appears_in_list(self, manager_token):
        r = requests.get(f"{API}/section-heads", headers=auth_headers(manager_token))
        ids = [u["id"] for u in r.json()]
        assert TestSectionHeadsCRUD.created_id in ids

    def test_duplicate_username_rejected(self, manager_token):
        payload = {"name": "dup", "username": TestSectionHeadsCRUD.unique_username, "password": "sec12345"}
        r = requests.post(f"{API}/section-heads", json=payload, headers=auth_headers(manager_token))
        assert r.status_code == 400

    def test_new_section_head_can_login(self):
        r = login(TestSectionHeadsCRUD.unique_username, "sec12345")
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "section_head"

    def test_employee_cannot_create_section_head(self, employee_token):
        r = requests.post(f"{API}/section-heads",
                          json={"name": "x", "username": f"x_{uuid.uuid4().hex[:6]}", "password": "p12345"},
                          headers=auth_headers(employee_token))
        assert r.status_code == 403


# ---------- Transfer flow ----------
class TestTransferFlow:
    complaint_id = None
    section_head_id = None
    section_head_username = f"trsh_{uuid.uuid4().hex[:8]}"

    def test_setup_section_head(self, manager_token):
        r = requests.post(f"{API}/section-heads",
                          json={"name": "TEST transfer sh", "username": TestTransferFlow.section_head_username,
                                "password": "sec12345"},
                          headers=auth_headers(manager_token))
        assert r.status_code == 200
        TestTransferFlow.section_head_id = r.json()["id"]

    def test_employee_creates_complaint(self, employee_token, manager_login):
        # Use manager's formation_id so the manager can see the complaint
        formation_id = manager_login["user"].get("formation_id")
        assert formation_id
        # Pick a complaint type
        r = requests.get(f"{API}/complaint-types", headers=auth_headers(employee_token))
        assert r.status_code == 200
        type_id = r.json()[0]["id"]
        payload = {
            "formation_id": formation_id,
            "type_id": type_id,
            "details": "TEST transfer complaint content",
            "is_confidential": False,
        }
        r = requests.post(f"{API}/complaints", json=payload, headers=auth_headers(employee_token))
        assert r.status_code == 200, r.text
        TestTransferFlow.complaint_id = r.json()["id"]

    def test_employee_cannot_transfer(self, employee_token):
        r = requests.put(f"{API}/complaints/{TestTransferFlow.complaint_id}/transfer",
                         json={"assignee_id": TestTransferFlow.section_head_id},
                         headers=auth_headers(employee_token))
        assert r.status_code == 403

    def test_manager_transfers_complaint(self, manager_token):
        r = requests.put(f"{API}/complaints/{TestTransferFlow.complaint_id}/transfer",
                         json={"assignee_id": TestTransferFlow.section_head_id},
                         headers=auth_headers(manager_token))
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["status"] == "transferred"
        assert data["assigned_to"] == TestTransferFlow.section_head_id

    def test_section_head_sees_assigned_complaint(self):
        r = login(TestTransferFlow.section_head_username, "sec12345")
        token = r.json()["token"]
        r = requests.get(f"{API}/complaints", headers=auth_headers(token))
        assert r.status_code == 200
        ids = [c["id"] for c in r.json()]
        assert TestTransferFlow.complaint_id in ids
        # All returned complaints must be assigned to this section head
        my_id = r.json()[0]["assigned_to"] if r.json() else None
        for c in r.json():
            assert c.get("assigned_to") == my_id

    def test_section_head_cannot_access_unassigned_complaint(self, employee_token, manager_login, manager_token):
        # Create another complaint but do not transfer
        formation_id = manager_login["user"].get("formation_id")
        r = requests.get(f"{API}/complaint-types", headers=auth_headers(employee_token))
        type_id = r.json()[0]["id"]
        r = requests.post(f"{API}/complaints",
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST unassigned", "is_confidential": False},
                          headers=auth_headers(employee_token))
        unassigned_id = r.json()["id"]
        sh_token = login(TestTransferFlow.section_head_username, "sec12345").json()["token"]
        # Cannot fetch detail
        r = requests.get(f"{API}/complaints/{unassigned_id}", headers=auth_headers(sh_token))
        assert r.status_code == 403
        # Cannot process
        r = requests.put(f"{API}/complaints/{unassigned_id}/process",
                         json={"status": "in_progress", "response": "x"},
                         headers=auth_headers(sh_token))
        assert r.status_code == 403

    def test_section_head_closes_complaint(self, employee_token):
        sh_token = login(TestTransferFlow.section_head_username, "sec12345").json()["token"]
        r = requests.put(f"{API}/complaints/{TestTransferFlow.complaint_id}/process",
                         json={"status": "closed", "response": "TEST resolved by SH"},
                         headers=auth_headers(sh_token))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "closed"

    def test_employee_gets_closure_notification(self, employee_token):
        # Small delay for notification write
        time.sleep(1)
        r = requests.get(f"{API}/notifications", headers=auth_headers(employee_token))
        assert r.status_code == 200
        matches = [n for n in r.json() if n.get("complaint_id") == TestTransferFlow.complaint_id]
        assert matches, "No notification for closure found"

    def test_manager_cannot_transfer_confidential(self, employee_token, manager_login, manager_token):
        formation_id = manager_login["user"].get("formation_id")
        r = requests.get(f"{API}/complaint-types", headers=auth_headers(employee_token))
        type_id = r.json()[0]["id"]
        # Confidential complaint (routes to minister_office, not manager's formation view)
        r = requests.post(f"{API}/complaints",
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST confidential", "is_confidential": True},
                          headers=auth_headers(employee_token))
        conf_id = r.json()["id"]
        r = requests.put(f"{API}/complaints/{conf_id}/transfer",
                         json={"assignee_id": TestTransferFlow.section_head_id},
                         headers=auth_headers(manager_token))
        assert r.status_code == 403


# ---------- Cleanup ----------
def test_zz_cleanup(manager_token):
    """Best-effort cleanup of TEST-created section heads."""
    r = requests.get(f"{API}/section-heads", headers=auth_headers(manager_token))
    if r.status_code == 200:
        for u in r.json():
            if u.get("name", "").startswith("TEST"):
                requests.delete(f"{API}/section-heads/{u['id']}", headers=auth_headers(manager_token))
