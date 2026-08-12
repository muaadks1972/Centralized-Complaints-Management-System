from dotenv import load_dotenv
from pathlib import Path
import os

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict, BeforeValidator
from typing import List, Optional, Annotated, Any
from datetime import datetime, timezone, timedelta
from bson import ObjectId
import bcrypt
import jwt
import logging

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
ROLES = ["admin", "formation_manager", "minister_office", "employee", "citizen"]


class LoginRequest(BaseModel):
    email: str
    password: str


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str
    formation_id: Optional[str] = None
    phone: Optional[str] = None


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
    email = payload.email.strip().lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="الحساب غير مفعّل")
    token = create_access_token(str(user["_id"]), user["email"], user["role"])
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
# Startup: seed admin + default complaint types
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)

    admin_email = os.environ["ADMIN_EMAIL"].strip().lower()
    admin_password = os.environ["ADMIN_PASSWORD"]
    admin_name = os.environ.get("ADMIN_NAME", "مدير النظام")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "name": admin_name,
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "formation_id": None,
            "phone": None,
            "active": True,
            "created_at": now_utc(),
        })
        logger.info("Seeded admin user %s", admin_email)
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )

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
