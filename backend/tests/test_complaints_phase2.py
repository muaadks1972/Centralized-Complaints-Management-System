"""
Phase 2 backend tests: complaints submission, uploads, RBAC listing, file download.
"""
import os
import io
import uuid
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "emadalsadi97@gmail.com"
ADMIN_PASSWORD = "Admin@2026"
EMP_EMAIL = "emp1@motrans.gov.iq"
EMP_PASSWORD = "emp12345"


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed for {email}: {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_token():
    return _login(ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture(scope="module")
def admin_h(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="module")
def emp_token():
    # Ensure employee exists (idempotent). If exists, admin creation returns 400 - fine.
    admin_token = _login(ADMIN_EMAIL, ADMIN_PASSWORD)
    # ensure at least one formation exists
    r = requests.get(f"{API}/formations", headers={"Authorization": f"Bearer {admin_token}"})
    if r.status_code == 200 and len(r.json()) == 0:
        requests.post(f"{API}/formations",
                      headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
                      json={"name": "تشكيل اختبار", "code": f"TF-{uuid.uuid4().hex[:5]}"})
    # try login; if fails, create employee
    r = requests.post(f"{API}/auth/login", json={"email": EMP_EMAIL, "password": EMP_PASSWORD})
    if r.status_code != 200:
        requests.post(f"{API}/users",
                      headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
                      json={"name": "موظف اختبار", "email": EMP_EMAIL, "password": EMP_PASSWORD, "role": "employee"})
        r = requests.post(f"{API}/auth/login", json={"email": EMP_EMAIL, "password": EMP_PASSWORD})
        assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def emp_h(emp_token):
    return {"Authorization": f"Bearer {emp_token}"}


@pytest.fixture(scope="module")
def formation_id(admin_h):
    r = requests.get(f"{API}/formations", headers=admin_h)
    assert r.status_code == 200
    lst = r.json()
    if not lst:
        r = requests.post(f"{API}/formations",
                          headers={**admin_h, "Content-Type": "application/json"},
                          json={"name": "تشكيل اختبار", "code": f"TF-{uuid.uuid4().hex[:5]}"})
        assert r.status_code == 200
        return r.json()["id"]
    return lst[0]["id"]


@pytest.fixture(scope="module")
def type_id(admin_h):
    r = requests.get(f"{API}/complaint-types", headers=admin_h)
    assert r.status_code == 200
    types = r.json()
    assert types, "no complaint types seeded"
    return types[0]["id"]


# -------- Upload
class TestUpload:
    def test_upload_pdf(self, emp_h):
        files = {"file": ("test.pdf", b"%PDF-1.4\n%test\n", "application/pdf")}
        r = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["filename"] == "test.pdf"
        assert d["content_type"] == "application/pdf"
        assert d["file_id"] and d["path"]

    def test_upload_unsupported_ext_rejected(self, emp_h):
        files = {"file": ("bad.exe", b"MZ\x90\x00", "application/octet-stream")}
        r = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files)
        assert r.status_code == 400
        assert "غير مدعوم" in r.json().get("detail", "")

    def test_upload_requires_auth(self):
        files = {"file": ("x.png", b"\x89PNG\r\n", "image/png")}
        r = requests.post(f"{API}/complaints/upload", files=files)
        assert r.status_code == 401


# -------- Create complaint
class TestCreate:
    def test_normal_complaint_goes_to_formation(self, emp_h, formation_id, type_id):
        r = requests.post(f"{API}/complaints",
                          headers={**emp_h, "Content-Type": "application/json"},
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST_normal تفاصيل اختبار", "is_confidential": False})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["destination"] == "formation"
        assert d["is_confidential"] is False
        assert d["complaint_number"].startswith("CMP-")
        assert d["status"] == "new"
        assert d["formation_id"] == formation_id
        assert d["type_id"] == type_id

    def test_confidential_goes_to_minister(self, emp_h, formation_id, type_id):
        r = requests.post(f"{API}/complaints",
                          headers={**emp_h, "Content-Type": "application/json"},
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST_conf تفاصيل سرية", "is_confidential": True})
        assert r.status_code == 200
        d = r.json()
        assert d["destination"] == "minister_office"
        assert d["is_confidential"] is True

    def test_details_required(self, emp_h, formation_id, type_id):
        r = requests.post(f"{API}/complaints",
                          headers={**emp_h, "Content-Type": "application/json"},
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "   ", "is_confidential": False})
        assert r.status_code == 400

    def test_invalid_formation(self, emp_h, type_id):
        # Use a valid ObjectId-shaped but nonexistent id
        r = requests.post(f"{API}/complaints",
                          headers={**emp_h, "Content-Type": "application/json"},
                          json={"formation_id": "000000000000000000000000", "type_id": type_id,
                                "details": "x", "is_confidential": False})
        assert r.status_code == 400

    def test_create_with_attachment_end_to_end(self, emp_h, formation_id, type_id):
        # upload
        files = {"file": ("photo.png", b"\x89PNG\r\n\x1a\n" + b"0" * 100, "image/png")}
        u = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files)
        assert u.status_code == 200
        att = u.json()
        # create
        r = requests.post(f"{API}/complaints",
                          headers={**emp_h, "Content-Type": "application/json"},
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST_att", "is_confidential": False,
                                "attachments": [att]})
        assert r.status_code == 200
        d = r.json()
        assert len(d["attachments"]) == 1
        assert d["attachments"][0]["path"] == att["path"]

    def test_create_requires_auth(self, formation_id, type_id):
        r = requests.post(f"{API}/complaints", json={"formation_id": formation_id, "type_id": type_id, "details": "x"})
        assert r.status_code == 401


# -------- RBAC listing
class TestListingRBAC:
    def test_employee_sees_only_own(self, emp_h):
        r = requests.get(f"{API}/complaints", headers=emp_h)
        assert r.status_code == 200
        # all items should be created_by current employee
        me = requests.get(f"{API}/auth/me", headers=emp_h).json()
        for c in r.json():
            assert c["created_by"] == me["id"]

    def test_admin_sees_all(self, admin_h, emp_h):
        admin_list = requests.get(f"{API}/complaints", headers=admin_h).json()
        emp_list = requests.get(f"{API}/complaints", headers=emp_h).json()
        assert len(admin_list) >= len(emp_list)


# -------- File download RBAC
class TestFileDownload:
    def test_download_requires_token(self, emp_h, formation_id, type_id):
        files = {"file": ("doc.pdf", b"%PDF-1.4 hello", "application/pdf")}
        u = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files).json()
        # no auth
        r = requests.get(f"{BASE_URL}/api/files/{u['path']}")
        assert r.status_code == 401

    def test_download_with_bearer(self, emp_h, formation_id, type_id):
        files = {"file": ("doc.pdf", b"%PDF-1.4 hello2", "application/pdf")}
        u = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files).json()
        r = requests.get(f"{BASE_URL}/api/files/{u['path']}", headers=emp_h)
        assert r.status_code == 200
        assert r.content.startswith(b"%PDF") or len(r.content) > 0

    def test_download_with_query_token(self, emp_token, emp_h, formation_id, type_id):
        files = {"file": ("doc.pdf", b"%PDF-1.4 hello3", "application/pdf")}
        u = requests.post(f"{API}/complaints/upload", headers=emp_h, files=files).json()
        r = requests.get(f"{BASE_URL}/api/files/{u['path']}?auth={emp_token}")
        assert r.status_code == 200


# -------- Detail RBAC
class TestDetailRBAC:
    def test_employee_cannot_view_others_complaint(self, admin_h, emp_h, formation_id, type_id):
        # admin creates a complaint as themselves (admin is allowed by require_employee)
        r = requests.post(f"{API}/complaints",
                          headers={**admin_h, "Content-Type": "application/json"},
                          json={"formation_id": formation_id, "type_id": type_id,
                                "details": "TEST_admin_complaint", "is_confidential": False})
        assert r.status_code == 200
        cid = r.json()["id"]
        # employee tries to view
        r2 = requests.get(f"{API}/complaints/{cid}", headers=emp_h)
        assert r2.status_code == 403
