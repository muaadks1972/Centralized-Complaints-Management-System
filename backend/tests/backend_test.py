"""
Backend API tests for نظام الشكاوي المركزي (Iraqi Ministry of Transport - Central Complaints System)
Phase 1: Admin System Setup
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://complaints-hub-5.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "emadalsadi97@gmail.com"
ADMIN_PASSWORD = "Admin@2026"


# ---------------------------------------------------------------- fixtures
@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data
    return data["token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


# ---------------------------------------------------------------- Auth
class TestAuth:
    def test_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        assert data["user"]["role"] == "admin"
        assert data["user"]["email"] == ADMIN_EMAIL
        assert isinstance(data["token"], str) and len(data["token"]) > 20
        assert "password_hash" not in data["user"]

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrongpass"})
        assert r.status_code == 401
        assert "البريد" in r.json().get("detail", "") or "كلمة" in r.json().get("detail", "")

    def test_login_unknown_user(self):
        r = requests.post(f"{API}/auth/login", json={"email": "nope@x.com", "password": "x"})
        assert r.status_code == 401

    def test_me_requires_auth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_ok(self, admin_headers):
        r = requests.get(f"{API}/auth/me", headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["role"] == "admin"


# ---------------------------------------------------------------- Access control
class TestAccessControl:
    def test_formations_get_requires_auth(self):
        r = requests.get(f"{API}/formations")
        assert r.status_code == 401

    def test_users_requires_admin(self):
        r = requests.get(f"{API}/users")
        assert r.status_code == 401

    def test_admin_stats_requires_auth(self):
        r = requests.get(f"{API}/admin/stats")
        assert r.status_code == 401

    def test_complaint_types_get_requires_auth(self):
        r = requests.get(f"{API}/complaint-types")
        assert r.status_code == 401


# ---------------------------------------------------------------- Stats
class TestStats:
    def test_stats_returns_all_keys(self, admin_headers):
        r = requests.get(f"{API}/admin/stats", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("formations", "complaint_types", "users", "managers", "employees"):
            assert k in d and isinstance(d[k], int)


# ---------------------------------------------------------------- Complaint Types
class TestComplaintTypes:
    def test_default_types_seeded(self, admin_headers):
        r = requests.get(f"{API}/complaint-types", headers=admin_headers)
        assert r.status_code == 200
        types = r.json()
        names = {t["name"] for t in types}
        for expected in ["إدارية", "ظلم", "فساد", "خدمات", "أخرى"]:
            assert expected in names, f"Missing default type {expected}"

    def test_crud_complaint_type(self, admin_headers):
        unique = f"TEST_{uuid.uuid4().hex[:6]}"
        # CREATE
        r = requests.post(f"{API}/complaint-types", headers=admin_headers,
                          json={"name": unique, "description": "x", "sla_days": 4, "priority": "متوسطة"})
        assert r.status_code == 200, r.text
        created = r.json()
        tid = created["id"]
        assert created["name"] == unique
        assert created["sla_days"] == 4

        # GET verify persistence
        r = requests.get(f"{API}/complaint-types", headers=admin_headers)
        assert any(t["id"] == tid for t in r.json())

        # UPDATE
        r = requests.put(f"{API}/complaint-types/{tid}", headers=admin_headers,
                         json={"sla_days": 9})
        assert r.status_code == 200
        assert r.json()["sla_days"] == 9

        # DELETE
        r = requests.delete(f"{API}/complaint-types/{tid}", headers=admin_headers)
        assert r.status_code == 200

        # Verify gone
        r = requests.get(f"{API}/complaint-types", headers=admin_headers)
        assert not any(t["id"] == tid for t in r.json())

    def test_create_requires_admin(self):
        r = requests.post(f"{API}/complaint-types", json={"name": "x"})
        assert r.status_code == 401


# ---------------------------------------------------------------- Formations
class TestFormations:
    def test_crud_formation_and_duplicate_code(self, admin_headers):
        code = f"TST-{uuid.uuid4().hex[:5].upper()}"
        # CREATE
        r = requests.post(f"{API}/formations", headers=admin_headers,
                          json={"name": "TEST_Formation", "code": code, "description": "d"})
        assert r.status_code == 200, r.text
        fid = r.json()["id"]
        assert r.json()["code"] == code
        assert r.json()["manager_name"] is None

        # duplicate code
        r_dup = requests.post(f"{API}/formations", headers=admin_headers,
                              json={"name": "TEST_Dup", "code": code})
        assert r_dup.status_code == 400

        # GET
        r = requests.get(f"{API}/formations", headers=admin_headers)
        assert any(f["id"] == fid for f in r.json())

        # UPDATE
        r = requests.put(f"{API}/formations/{fid}", headers=admin_headers,
                         json={"description": "updated"})
        assert r.status_code == 200
        assert r.json()["description"] == "updated"

        # DELETE
        r = requests.delete(f"{API}/formations/{fid}", headers=admin_headers)
        assert r.status_code == 200

    def test_create_formation_requires_admin(self):
        r = requests.post(f"{API}/formations", json={"name": "x", "code": "y"})
        assert r.status_code == 401


# ---------------------------------------------------------------- Users
class TestUsers:
    def test_full_user_lifecycle_and_assign_manager(self, admin_headers):
        # Create a formation_manager user
        email_mgr = f"test_mgr_{uuid.uuid4().hex[:6]}@motrans.gov.iq"
        r = requests.post(f"{API}/users", headers=admin_headers, json={
            "name": "TEST_Manager",
            "email": email_mgr,
            "password": "Passw0rd!",
            "role": "formation_manager",
        })
        assert r.status_code == 200, r.text
        mgr = r.json()
        mgr_id = mgr["id"]
        assert mgr["role"] == "formation_manager"
        assert mgr["active"] is True
        assert "password_hash" not in mgr

        # Duplicate email
        r_dup = requests.post(f"{API}/users", headers=admin_headers, json={
            "name": "dup", "email": email_mgr, "password": "x", "role": "employee",
        })
        assert r_dup.status_code == 400

        # Create formation with this manager
        code = f"TSTM-{uuid.uuid4().hex[:5].upper()}"
        rf = requests.post(f"{API}/formations", headers=admin_headers, json={
            "name": "TEST_FM", "code": code, "manager_id": mgr_id,
        })
        assert rf.status_code == 200
        fid = rf.json()["id"]
        assert rf.json()["manager_name"] == "TEST_Manager"

        # Toggle active off, then on
        r = requests.put(f"{API}/users/{mgr_id}", headers=admin_headers, json={"active": False})
        assert r.status_code == 200
        assert r.json()["active"] is False

        # Login attempt should now fail because inactive
        r_login = requests.post(f"{API}/auth/login", json={"email": email_mgr, "password": "Passw0rd!"})
        assert r_login.status_code == 403

        # Re-activate
        r = requests.put(f"{API}/users/{mgr_id}", headers=admin_headers, json={"active": True})
        assert r.status_code == 200

        # Delete user
        r = requests.delete(f"{API}/users/{mgr_id}", headers=admin_headers)
        assert r.status_code == 200

        # Cleanup formation
        requests.delete(f"{API}/formations/{fid}", headers=admin_headers)

    def test_cannot_delete_admin(self, admin_headers):
        r = requests.get(f"{API}/users", headers=admin_headers)
        assert r.status_code == 200
        admin = next(u for u in r.json() if u["role"] == "admin")
        r_del = requests.delete(f"{API}/users/{admin['id']}", headers=admin_headers)
        assert r_del.status_code == 400
        assert "مدير" in r_del.json().get("detail", "")

    def test_invalid_role_rejected(self, admin_headers):
        r = requests.post(f"{API}/users", headers=admin_headers, json={
            "name": "x", "email": f"bad_{uuid.uuid4().hex[:6]}@x.com",
            "password": "x", "role": "superuser",
        })
        assert r.status_code == 400

    def test_list_users_requires_admin(self):
        r = requests.get(f"{API}/users")
        assert r.status_code == 401
