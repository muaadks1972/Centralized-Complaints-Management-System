from dotenv import load_dotenv
from pathlib import Path
import os

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends, UploadFile, File, Header, Query
from fastapi.responses import Response
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict, BeforeValidator
from typing import List, Optional, Annotated, Any
from datetime import datetime, timezone, timedelta
from bson import ObjectId
import bcrypt
import jwt
import logging
import requests
import uuid

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Object storage
# ---------------------------------------------------------------------------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
APP_NAME = "complaints-hub"
storage_key = None

MIME_TYPES = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png",
    "gif": "image/gif", "webp": "image/webp", "pdf": "application/pdf",
}
ALLOWED_EXT = set(MIME_TYPES.keys())


def init_storage(force: bool = False):
    global storage_key
    if storage_key and not force:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data, timeout=120,
    )
    if resp.status_code == 404:
        key = init_storage(force=True)
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data, timeout=120,
        )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    if resp.status_code == 404:
        key = init_storage(force=True)
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
PyObjectId = Annotated[str, BeforeValidator(str)]


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "exp": now_utc() + timedelta(days=7),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def serialize(doc: dict) -> dict:
    if not doc:
        return doc
    doc = dict(doc)
    doc["id"] = str(doc.pop("_id"))
    doc.pop("password_hash", None)
    for k, v in list(doc.items()):
        if isinstance(v, datetime):
            doc[k] = v.isoformat()
    return doc


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
ROLES = ["admin", "formation_manager", "minister_office", "employee", "citizen", "section_head"]


class LoginRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    password: str


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str
    formation_id: Optional[str] = None
    phone: Optional[str] = None
    username: Optional[str] = None


class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    role: Optional[str] = None
    formation_id: Optional[str] = None
    phone: Optional[str] = None
    active: Optional[bool] = None


class FormationCreate(BaseModel):
    name: str
    code: str
    description: Optional[str] = ""
    email: Optional[str] = ""
    manager_id: Optional[str] = None


class FormationUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    email: Optional[str] = None
    manager_id: Optional[str] = None
    active: Optional[bool] = None


class ComplaintTypeCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    sla_days: int = 5
    priority: str = "متوسطة"


class ComplaintTypeUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    sla_days: Optional[int] = None
    priority: Optional[str] = None
    active: Optional[bool] = None


# ---------------------------------------------------------------------------
# Auth dependency
# ---------------------------------------------------------------------------
async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="غير مصرح - يرجى تسجيل الدخول")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="المستخدم غير موجود")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="انتهت صلاحية الجلسة")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="رمز غير صالح")


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="هذه العملية متاحة لمدير النظام فقط")
    return user


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@api_router.post("/auth/login")
async def login(payload: LoginRequest):
    identifier = (payload.username or payload.email or "").strip().lower()
    if not identifier:
        raise HTTPException(status_code=400, detail="أدخل اسم المستخدم")
    user = await db.users.find_one({"$or": [{"username": identifier}, {"email": identifier}]})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="اسم المستخدم أو كلمة المرور غير صحيحة")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="الحساب غير مفعّل")
    ident = user.get("email") or user.get("username") or ""
    token = create_access_token(str(user["_id"]), ident, user["role"])
    return {"token": token, "user": serialize(user)}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return serialize(user)


# ---------------------------------------------------------------------------
# Formations
# ---------------------------------------------------------------------------
async def attach_manager(formation: dict) -> dict:
    formation = serialize(formation)
    mid = formation.get("manager_id")
    if mid:
        mgr = await db.users.find_one({"_id": ObjectId(mid)})
        formation["manager_name"] = mgr["name"] if mgr else None
    else:
        formation["manager_name"] = None
    formation["complaints_count"] = 0
    return formation


@api_router.get("/formations")
async def list_formations(user: dict = Depends(get_current_user)):
    docs = await db.formations.find().sort("created_at", -1).to_list(1000)
    return [await attach_manager(d) for d in docs]


@api_router.post("/formations")
async def create_formation(payload: FormationCreate, user: dict = Depends(require_admin)):
    if await db.formations.find_one({"code": payload.code}):
        raise HTTPException(status_code=400, detail="رمز التشكيل مستخدم مسبقاً")
    doc = payload.model_dump()
    doc.update({"active": True, "created_at": now_utc()})
    res = await db.formations.insert_one(doc)
    return await attach_manager(await db.formations.find_one({"_id": res.inserted_id}))


@api_router.put("/formations/{formation_id}")
async def update_formation(formation_id: str, payload: FormationUpdate, user: dict = Depends(require_admin)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="لا توجد تغييرات")
    await db.formations.update_one({"_id": ObjectId(formation_id)}, {"$set": updates})
    doc = await db.formations.find_one({"_id": ObjectId(formation_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="التشكيل غير موجود")
    return await attach_manager(doc)


@api_router.delete("/formations/{formation_id}")
async def delete_formation(formation_id: str, user: dict = Depends(require_admin)):
    res = await db.formations.delete_one({"_id": ObjectId(formation_id)})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="التشكيل غير موجود")
    return {"success": True}


# ---------------------------------------------------------------------------
# Complaint Types
# ---------------------------------------------------------------------------
@api_router.get("/complaint-types")
async def list_complaint_types(user: dict = Depends(get_current_user)):
    docs = await db.complaint_types.find().sort("created_at", 1).to_list(1000)
    return [serialize(d) for d in docs]


@api_router.post("/complaint-types")
async def create_complaint_type(payload: ComplaintTypeCreate, user: dict = Depends(require_admin)):
    doc = payload.model_dump()
    doc.update({"active": True, "created_at": now_utc()})
    res = await db.complaint_types.insert_one(doc)
    return serialize(await db.complaint_types.find_one({"_id": res.inserted_id}))


@api_router.put("/complaint-types/{type_id}")
async def update_complaint_type(type_id: str, payload: ComplaintTypeUpdate, user: dict = Depends(require_admin)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="لا توجد تغييرات")
    await db.complaint_types.update_one({"_id": ObjectId(type_id)}, {"$set": updates})
    doc = await db.complaint_types.find_one({"_id": ObjectId(type_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="النوع غير موجود")
    return serialize(doc)


@api_router.delete("/complaint-types/{type_id}")
async def delete_complaint_type(type_id: str, user: dict = Depends(require_admin)):
    res = await db.complaint_types.delete_one({"_id": ObjectId(type_id)})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="النوع غير موجود")
    return {"success": True}


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
async def attach_user_formation(u: dict) -> dict:
    u = serialize(u)
    fid = u.get("formation_id")
    if fid:
        f = await db.formations.find_one({"_id": ObjectId(fid)})
        u["formation_name"] = f["name"] if f else None
    else:
        u["formation_name"] = None
    return u


@api_router.get("/users")
async def list_users(user: dict = Depends(require_admin)):
    docs = await db.users.find().sort("created_at", -1).to_list(1000)
    return [await attach_user_formation(d) for d in docs]


@api_router.post("/users")
async def create_user(payload: UserCreate, user: dict = Depends(require_admin)):
    if payload.role not in ROLES:
        raise HTTPException(status_code=400, detail="دور غير صالح")
    email = payload.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مستخدم مسبقاً")
    doc = {
        "name": payload.name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": payload.role,
        "formation_id": payload.formation_id,
        "phone": payload.phone,
        "active": True,
        "created_at": now_utc(),
    }
    if payload.username:
        uname = payload.username.strip().lower()
        if await db.users.find_one({"username": uname}):
            raise HTTPException(status_code=400, detail="اسم المستخدم مستخدم مسبقاً")
        doc["username"] = uname
    res = await db.users.insert_one(doc)
    return await attach_user_formation(await db.users.find_one({"_id": res.inserted_id}))


@api_router.put("/users/{user_id}")
async def update_user(user_id: str, payload: UserUpdate, admin: dict = Depends(require_admin)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if "email" in updates:
        updates["email"] = updates["email"].strip().lower()
        existing = await db.users.find_one({"email": updates["email"]})
        if existing and str(existing["_id"]) != user_id:
            raise HTTPException(status_code=400, detail="البريد الإلكتروني مستخدم مسبقاً")
    if "password" in updates:
        updates["password_hash"] = hash_password(updates.pop("password"))
    if "role" in updates and updates["role"] not in ROLES:
        raise HTTPException(status_code=400, detail="دور غير صالح")
    if not updates:
        raise HTTPException(status_code=400, detail="لا توجد تغييرات")
    await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": updates})
    doc = await db.users.find_one({"_id": ObjectId(user_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    return await attach_user_formation(doc)


@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    target = await db.users.find_one({"_id": ObjectId(user_id)})
    if not target:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if target.get("role") == "admin":
        raise HTTPException(status_code=400, detail="لا يمكن حذف مدير النظام")
    await db.users.delete_one({"_id": ObjectId(user_id)})
    return {"success": True}


# ---------------------------------------------------------------------------
# Dashboard stats
# ---------------------------------------------------------------------------
@api_router.get("/admin/stats")
async def admin_stats(user: dict = Depends(require_admin)):
    formations = await db.formations.count_documents({})
    types = await db.complaint_types.count_documents({})
    users = await db.users.count_documents({})
    managers = await db.users.count_documents({"role": "formation_manager"})
    employees = await db.users.count_documents({"role": "employee"})
    return {
        "formations": formations,
        "complaint_types": types,
        "users": users,
        "managers": managers,
        "employees": employees,
    }


# ---------------------------------------------------------------------------
# Complaints (Phase 2)
# ---------------------------------------------------------------------------
class AttachmentRef(BaseModel):
    file_id: str
    filename: str
    path: str
    content_type: str


class ComplaintCreate(BaseModel):
    formation_id: str
    type_id: str
    details: str
    is_confidential: bool = False
    attachments: List[AttachmentRef] = []


async def next_complaint_number() -> str:
    year = datetime.now(timezone.utc).year
    doc = await db.counters.find_one_and_update(
        {"_id": f"complaint_{year}"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=True,
    )
    seq = doc["seq"] if doc else 1
    return f"CMP-{year}-{seq:04d}"


def require_employee(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in ("employee", "admin"):
        raise HTTPException(status_code=403, detail="تقديم الشكاوى متاح للموظفين فقط")
    return user


@api_router.post("/complaints/upload")
async def upload_attachment(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    ext = (file.filename.rsplit(".", 1)[-1] if "." in file.filename else "").lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=400, detail="نوع الملف غير مدعوم. المسموح: صور أو PDF")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="حجم الملف يتجاوز 10 ميغابايت")
    content_type = MIME_TYPES.get(ext, file.content_type or "application/octet-stream")
    file_id = str(uuid.uuid4())
    path = f"{APP_NAME}/uploads/{str(user['_id'])}/{file_id}.{ext}"
    try:
        result = put_object(path, data, content_type)
    except Exception as e:
        logger.error("Upload failed: %s", e)
        raise HTTPException(status_code=502, detail="تعذر رفع الملف، حاول مرة أخرى")
    await db.files.insert_one({
        "file_id": file_id,
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": str(user["_id"]),
        "is_deleted": False,
        "created_at": now_utc().isoformat(),
    })
    return {"file_id": file_id, "filename": file.filename, "path": result["path"], "content_type": content_type}


@api_router.get("/files/{path:path}")
async def download_file(path: str, authorization: str = Header(None), auth: str = Query(None)):
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(status_code=401, detail="غير مصرح")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="رمز غير صالح")
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(status_code=404, detail="الملف غير موجود")

    uid, role = payload.get("sub"), payload.get("role")
    if role not in ("admin", "minister_office") and record.get("uploaded_by") != uid:
        # allow formation managers to view non-confidential attachments of their formation
        allowed = False
        me = await db.users.find_one({"_id": ObjectId(uid)}) if uid else None
        if me and me.get("role") == "formation_manager":
            comp = await db.complaints.find_one({"attachments.path": path})
            if comp and not comp.get("is_confidential") and comp.get("formation_id") == me.get("formation_id"):
                allowed = True
        if not allowed:
            raise HTTPException(status_code=403, detail="غير مصرح بالوصول لهذا الملف")

    data, ctype = get_object(path)
    return Response(content=data, media_type=record.get("content_type", ctype))


@api_router.post("/complaints")
async def create_complaint(payload: ComplaintCreate, user: dict = Depends(require_employee)):
    formation = await db.formations.find_one({"_id": ObjectId(payload.formation_id)})
    if not formation:
        raise HTTPException(status_code=400, detail="التشكيل غير موجود")
    ctype = await db.complaint_types.find_one({"_id": ObjectId(payload.type_id)})
    if not ctype:
        raise HTTPException(status_code=400, detail="نوع الشكوى غير موجود")
    if not payload.details.strip():
        raise HTTPException(status_code=400, detail="تفاصيل الشكوى مطلوبة")
    number = await next_complaint_number()
    doc = {
        "complaint_number": number,
        "formation_id": payload.formation_id,
        "formation_name": formation["name"],
        "type_id": payload.type_id,
        "type_name": ctype["name"],
        "details": payload.details.strip(),
        "is_confidential": payload.is_confidential,
        "destination": "minister_office" if payload.is_confidential else "formation",
        "status": "new",
        "attachments": [a.model_dump() for a in payload.attachments],
        "created_by": str(user["_id"]),
        "created_by_name": user["name"],
        "created_at": now_utc(),
    }
    res = await db.complaints.insert_one(doc)
    return serialize(await db.complaints.find_one({"_id": res.inserted_id}))


@api_router.get("/complaints")
async def list_complaints(user: dict = Depends(get_current_user)):
    role = user.get("role")
    if role == "admin":
        query = {}
    elif role == "minister_office":
        query = {}
    elif role == "formation_manager":
        query = {"formation_id": user.get("formation_id"), "is_confidential": False}
    elif role == "section_head":
        query = {"assigned_to": str(user["_id"])}
    else:  # employee / citizen -> own submissions
        query = {"created_by": str(user["_id"])}
    docs = await db.complaints.find(query).sort("created_at", -1).to_list(1000)
    return [serialize(d) for d in docs]


@api_router.get("/complaints/{complaint_id}")
async def get_complaint(complaint_id: str, user: dict = Depends(get_current_user)):
    doc = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="الشكوى غير موجودة")
    role = user.get("role")
    if role == "employee" and doc.get("created_by") != str(user["_id"]):
        raise HTTPException(status_code=403, detail="غير مصرح")
    if role == "formation_manager" and (doc.get("is_confidential") or doc.get("formation_id") != user.get("formation_id")):
        raise HTTPException(status_code=403, detail="غير مصرح")
    if role == "section_head" and doc.get("assigned_to") != str(user["_id"]):
        raise HTTPException(status_code=403, detail="غير مصرح")
    return serialize(doc)


class ComplaintProcessReq(BaseModel):
    status: Optional[str] = None
    response: Optional[str] = None
    note: Optional[str] = None


MANAGER_STATUSES = {"in_progress", "closed", "rejected"}
MINISTER_STATUSES = {"in_progress", "under_investigation", "closed", "rejected"}


@api_router.put("/complaints/{complaint_id}/process")
async def process_complaint(complaint_id: str, payload: ComplaintProcessReq, user: dict = Depends(get_current_user)):
    doc = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="الشكوى غير موجودة")
    role = user.get("role")

    if role == "admin":
        allowed = MINISTER_STATUSES
    elif role == "minister_office":
        allowed = MINISTER_STATUSES
    elif role == "formation_manager":
        if doc.get("is_confidential") or doc.get("formation_id") != user.get("formation_id"):
            raise HTTPException(status_code=403, detail="غير مصرح بمعالجة هذه الشكوى")
        allowed = MANAGER_STATUSES
    elif role == "section_head":
        if doc.get("assigned_to") != str(user["_id"]):
            raise HTTPException(status_code=403, detail="غير مصرح بمعالجة هذه الشكوى")
        allowed = MANAGER_STATUSES
    else:
        raise HTTPException(status_code=403, detail="غير مصرح")

    if doc.get("status") in ("closed", "rejected"):
        raise HTTPException(status_code=400, detail="الشكوى مغلقة ولا يمكن تعديلها")

    if payload.status and payload.status not in allowed:
        raise HTTPException(status_code=400, detail="حالة غير مسموحة لهذا الدور")

    updates = {"updated_at": now_utc()}
    if payload.response is not None:
        updates["response"] = payload.response.strip()
    if payload.status:
        updates["status"] = payload.status

    entry = {
        "by": str(user["_id"]),
        "by_name": user["name"],
        "role": role,
        "status": payload.status,
        "note": (payload.note or "").strip() or None,
        "response": (payload.response or "").strip() or None,
        "at": now_utc().isoformat(),
    }
    await db.complaints.update_one(
        {"_id": ObjectId(complaint_id)},
        {"$set": updates, "$push": {"actions": entry}},
    )
    updated = await db.complaints.find_one({"_id": ObjectId(complaint_id)})

    new_status = updates.get("status")
    if new_status in ("closed", "rejected") and doc.get("created_by"):
        result_text = updates.get("response") or doc.get("response") or ""
        status_ar = "مغلقة" if new_status == "closed" else "مرفوضة"
        title = "تم إغلاق شكواك" if new_status == "closed" else "تم البت في شكواك"
        message = f"شكواك رقم {doc.get('complaint_number')} أصبحت {status_ar}."
        if result_text:
            message += f" النتيجة: {result_text}"
        await create_notification(doc["created_by"], updated, title, message)

    return serialize(updated)


# ---------------------------------------------------------------------------
# Reports (Phase 4)
# ---------------------------------------------------------------------------
@api_router.get("/reports/overview")
async def reports_overview(user: dict = Depends(get_current_user)):
    if user.get("role") not in ("admin", "minister_office"):
        raise HTTPException(status_code=403, detail="التقارير متاحة لمكتب الوزير ومدير النظام فقط")

    complaints = await db.complaints.find().to_list(5000)
    total = len(complaints)
    closed_statuses = {"closed", "rejected"}

    by_status: dict = {}
    by_type: dict = {}
    by_formation: dict = {}
    confidential = 0
    resolution_seconds: list = []

    for c in complaints:
        st = c.get("status", "new")
        by_status[st] = by_status.get(st, 0) + 1
        tn = c.get("type_name", "غير محدد")
        by_type[tn] = by_type.get(tn, 0) + 1
        fn = c.get("formation_name", "غير محدد")
        by_formation[fn] = by_formation.get(fn, 0) + 1
        if c.get("is_confidential"):
            confidential += 1
        if st in closed_statuses and c.get("updated_at") and c.get("created_at"):
            try:
                delta = (c["updated_at"] - c["created_at"]).total_seconds()
                if delta >= 0:
                    resolution_seconds.append(delta)
            except Exception:
                pass

    closed_count = sum(by_status.get(s, 0) for s in closed_statuses)
    resolution_rate = round((closed_count / total) * 100, 1) if total else 0
    avg_hours = round((sum(resolution_seconds) / len(resolution_seconds)) / 3600, 1) if resolution_seconds else 0

    return {
        "total": total,
        "confidential": confidential,
        "closed_count": closed_count,
        "open_count": total - closed_count,
        "resolution_rate": resolution_rate,
        "avg_resolution_hours": avg_hours,
        "by_status": [{"key": k, "count": v} for k, v in by_status.items()],
        "by_type": sorted([{"name": k, "count": v} for k, v in by_type.items()], key=lambda x: -x["count"]),
        "by_formation": sorted([{"name": k, "count": v} for k, v in by_formation.items()], key=lambda x: -x["count"])[:8],
        "generated_at": now_utc().isoformat(),
    }


def compute_kpis(complaints: list) -> dict:
    total = len(complaints)
    closed_statuses = {"closed", "rejected"}
    by_status: dict = {}
    by_type: dict = {}
    res_seconds: list = []
    resolved = 0
    for c in complaints:
        st = c.get("status", "new")
        by_status[st] = by_status.get(st, 0) + 1
        tn = c.get("type_name", "غير محدد")
        by_type[tn] = by_type.get(tn, 0) + 1
        if st in closed_statuses:
            resolved += 1
            if c.get("updated_at") and c.get("created_at"):
                try:
                    d = (c["updated_at"] - c["created_at"]).total_seconds()
                    if d >= 0:
                        res_seconds.append(d)
                except Exception:
                    pass
    resolution_rate = round((resolved / total) * 100, 1) if total else 0
    avg_hours = round((sum(res_seconds) / len(res_seconds)) / 3600, 1) if res_seconds else 0
    return {
        "total": total,
        "resolved": resolved,
        "open": total - resolved,
        "resolution_rate": resolution_rate,
        "avg_resolution_hours": avg_hours,
        "by_status": [{"key": k, "count": v} for k, v in by_status.items()],
        "by_type": sorted([{"name": k, "count": v} for k, v in by_type.items()], key=lambda x: -x["count"]),
    }


@api_router.get("/reports/my-performance")
async def my_performance(user: dict = Depends(get_current_user)):
    role = user.get("role")
    if role == "formation_manager":
        fid = user.get("formation_id")
        if not fid:
            raise HTTPException(status_code=400, detail="لا يوجد تشكيل مرتبط بحسابك")
        complaints = await db.complaints.find({"formation_id": fid, "is_confidential": False}).to_list(5000)
        f = await db.formations.find_one({"_id": ObjectId(fid)})
        fname = f["name"] if f else "تشكيلي"
    elif role in ("admin", "minister_office"):
        complaints = await db.complaints.find().to_list(5000)
        fname = "جميع التشكيلات"
    else:
        raise HTTPException(status_code=403, detail="غير مصرح")
    return {"formation_name": fname, **compute_kpis(complaints)}


@api_router.get("/reports/formation-performance")
async def formation_performance(user: dict = Depends(get_current_user)):
    if user.get("role") not in ("admin", "minister_office"):
        raise HTTPException(status_code=403, detail="غير مصرح")
    formations = await db.formations.find().to_list(1000)
    all_c = await db.complaints.find().to_list(5000)
    result = []
    for f in formations:
        fid = str(f["_id"])
        fc = [c for c in all_c if c.get("formation_id") == fid]
        k = compute_kpis(fc)
        result.append({
            "id": fid, "name": f["name"], "code": f.get("code"),
            "total": k["total"], "resolved": k["resolved"], "open": k["open"],
            "resolution_rate": k["resolution_rate"], "avg_resolution_hours": k["avg_resolution_hours"],
        })
    result.sort(key=lambda x: -x["total"])
    return {"overall": compute_kpis(all_c), "formations": result}


# ---------------------------------------------------------------------------
# Section heads + transfer (managed by formation_manager)
# ---------------------------------------------------------------------------
class SectionHeadCreate(BaseModel):
    name: str
    username: str
    password: str
    phone: Optional[str] = None


class TransferReq(BaseModel):
    assignee_id: str


async def require_manager(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in ("formation_manager", "admin"):
        raise HTTPException(status_code=403, detail="هذه العملية متاحة لمدير التشكيل فقط")
    return user


@api_router.post("/section-heads")
async def create_section_head(payload: SectionHeadCreate, user: dict = Depends(require_manager)):
    fid = user.get("formation_id")
    if user.get("role") == "formation_manager" and not fid:
        raise HTTPException(status_code=400, detail="لا يوجد تشكيل مرتبط بحسابك")
    uname = payload.username.strip().lower()
    if await db.users.find_one({"username": uname}):
        raise HTTPException(status_code=400, detail="اسم المستخدم مستخدم مسبقاً")
    doc = {
        "name": payload.name,
        "username": uname,
        "password_hash": hash_password(payload.password),
        "role": "section_head",
        "formation_id": fid,
        "phone": payload.phone,
        "active": True,
        "created_at": now_utc(),
    }
    res = await db.users.insert_one(doc)
    return await attach_user_formation(await db.users.find_one({"_id": res.inserted_id}))


@api_router.get("/section-heads")
async def list_section_heads(user: dict = Depends(require_manager)):
    query = {"role": "section_head"}
    if user.get("role") == "formation_manager":
        query["formation_id"] = user.get("formation_id")
    docs = await db.users.find(query).sort("created_at", -1).to_list(1000)
    return [await attach_user_formation(d) for d in docs]


@api_router.delete("/section-heads/{sid}")
async def delete_section_head(sid: str, user: dict = Depends(require_manager)):
    target = await db.users.find_one({"_id": ObjectId(sid)})
    if not target or target.get("role") != "section_head":
        raise HTTPException(status_code=404, detail="مدير القسم غير موجود")
    if user.get("role") == "formation_manager" and target.get("formation_id") != user.get("formation_id"):
        raise HTTPException(status_code=403, detail="غير مصرح")
    await db.users.delete_one({"_id": ObjectId(sid)})
    return {"success": True}


@api_router.put("/complaints/{complaint_id}/transfer")
async def transfer_complaint(complaint_id: str, payload: TransferReq, user: dict = Depends(require_manager)):
    doc = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="الشكوى غير موجودة")
    if user.get("role") == "formation_manager" and (doc.get("is_confidential") or doc.get("formation_id") != user.get("formation_id")):
        raise HTTPException(status_code=403, detail="غير مصرح بتحويل هذه الشكوى")
    if doc.get("status") in ("closed", "rejected"):
        raise HTTPException(status_code=400, detail="الشكوى مغلقة ولا يمكن تحويلها")
    assignee = await db.users.find_one({"_id": ObjectId(payload.assignee_id)})
    if not assignee or assignee.get("role") != "section_head":
        raise HTTPException(status_code=400, detail="مدير القسم غير موجود")
    if user.get("role") == "formation_manager" and assignee.get("formation_id") != user.get("formation_id"):
        raise HTTPException(status_code=400, detail="مدير القسم لا ينتمي لتشكيلك")
    entry = {
        "by": str(user["_id"]), "by_name": user["name"], "role": user.get("role"),
        "status": "transferred", "note": f"تحويل الشكوى إلى القسم: {assignee['name']}",
        "response": None, "at": now_utc().isoformat(),
    }
    await db.complaints.update_one(
        {"_id": ObjectId(complaint_id)},
        {"$set": {"assigned_to": str(assignee["_id"]), "assigned_to_name": assignee["name"],
                  "status": "transferred", "updated_at": now_utc()},
         "$push": {"actions": entry}},
    )
    updated = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    await create_notification(str(assignee["_id"]), updated, "شكوى محوّلة إليك",
                              f"تم تحويل الشكوى رقم {doc.get('complaint_number')} إليك لحلها.")
    return serialize(updated)


# ---------------------------------------------------------------------------
# Notifications (Phase 5)
# ---------------------------------------------------------------------------
async def create_notification(user_id: str, complaint: dict, title: str, message: str):
    if not user_id:
        return
    await db.notifications.insert_one({
        "user_id": user_id,
        "complaint_id": str(complaint["_id"]),
        "complaint_number": complaint.get("complaint_number"),
        "title": title,
        "message": message,
        "is_read": False,
        "created_at": now_utc(),
    })


@api_router.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    docs = await db.notifications.find({"user_id": str(user["_id"])}).sort("created_at", -1).to_list(100)
    return [serialize(d) for d in docs]


@api_router.get("/notifications/unread-count")
async def unread_count(user: dict = Depends(get_current_user)):
    n = await db.notifications.count_documents({"user_id": str(user["_id"]), "is_read": False})
    return {"count": n}


@api_router.put("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": str(user["_id"]), "is_read": False}, {"$set": {"is_read": True}})
    return {"success": True}


@api_router.put("/notifications/{nid}/read")
async def mark_read(nid: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"_id": ObjectId(nid), "user_id": str(user["_id"])}, {"$set": {"is_read": True}})
    return {"success": True}


# ---------------------------------------------------------------------------
# Startup: seed admin + default complaint types
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup():
    try:
        init_storage()
        logger.info("Storage initialized")
    except Exception as e:
        logger.error("Storage init failed: %s", e)
    # Ensure email index is sparse-unique so users without email (section_head) don't collide on null
    try:
        existing_indexes = await db.users.index_information()
        if "email_1" in existing_indexes and not existing_indexes["email_1"].get("sparse"):
            await db.users.drop_index("email_1")
    except Exception as e:
        logger.warning("Could not inspect/drop email index: %s", e)
    await db.users.create_index("email", unique=True, sparse=True)
    await db.users.create_index("username", unique=True, sparse=True)

    admin_username = os.environ.get("ADMIN_USERNAME", "admin").strip().lower()
    admin_email = os.environ["ADMIN_EMAIL"].strip().lower()
    admin_password = os.environ["ADMIN_PASSWORD"]
    admin_name = os.environ.get("ADMIN_NAME", "مدير النظام")
    existing = await db.users.find_one({"$or": [{"username": admin_username}, {"email": admin_email}]})
    if existing is None:
        await db.users.insert_one({
            "name": admin_name,
            "username": admin_username,
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "formation_id": None,
            "phone": None,
            "active": True,
            "created_at": now_utc(),
        })
        logger.info("Seeded admin user %s", admin_username)
    else:
        updates = {}
        if not existing.get("username"):
            updates["username"] = admin_username
        if not verify_password(admin_password, existing["password_hash"]):
            updates["password_hash"] = hash_password(admin_password)
        if updates:
            await db.users.update_one({"_id": existing["_id"]}, {"$set": updates})

    if await db.complaint_types.count_documents({}) == 0:
        defaults = [
            {"name": "إدارية", "description": "الشكاوى المتعلقة بالمعاملات والتأخير الإداري والترقيات", "sla_days": 5, "priority": "متوسطة"},
            {"name": "ظلم", "description": "شكاوى التظلم الوظيفي والعقوبات غير المنصفة والنقل التعسفي", "sla_days": 3, "priority": "عالية"},
            {"name": "فساد", "description": "بلاغات الفساد المالي والإداري وتجاوز الصلاحيات الرسمية", "sla_days": 2, "priority": "عاجلة جداً"},
            {"name": "خدمات", "description": "شكاوى سوء الخدمات المقدمة للمواطنين في مرافق النقل", "sla_days": 7, "priority": "اعتيادية"},
            {"name": "أخرى", "description": "المقترحات والشكاوى المتنوعة غير المندرجة تحت تصنيف محدد", "sla_days": 10, "priority": "منخفضة"},
        ]
        for d in defaults:
            d.update({"active": True, "created_at": now_utc()})
        await db.complaint_types.insert_many(defaults)
        logger.info("Seeded default complaint types")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


@api_router.get("/")
async def root():
    return {"message": "نظام الشكاوي المركزي - وزارة النقل العراقية"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
