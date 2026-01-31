from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timedelta
import jwt
from passlib.context import CryptContext
from bson import ObjectId

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'mgb_maler_db')]

# JWT Configuration
SECRET_KEY = os.environ.get('JWT_SECRET', 'mgb-maler-secret-key-2024')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Security
security = HTTPBearer()

app = FastAPI(title="MGB Maler Employee Management")
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class EmployeeCreate(BaseModel):
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    position: str = "Maler"
    hourly_rate: float = 0.0

class EmployeeUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    position: Optional[str] = None
    hourly_rate: Optional[float] = None

class EmployeeResponse(BaseModel):
    id: str
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    position: str
    hourly_rate: float
    created_at: datetime
    is_active: bool = True

class TimeEntryCreate(BaseModel):
    employee_id: str
    work_location: str = ""
    notes: Optional[str] = None

class TimeEntryClockOut(BaseModel):
    notes: Optional[str] = None

class TimeEntryResponse(BaseModel):
    id: str
    employee_id: str
    employee_name: str
    clock_in: datetime
    clock_out: Optional[datetime] = None
    work_location: str
    notes: Optional[str] = None
    hours_worked: Optional[float] = None

class ScheduleCreate(BaseModel):
    employee_id: str
    date: str  # YYYY-MM-DD format
    status: str  # "working", "free_day", "sick", "vacation"
    work_location: Optional[str] = None
    notes: Optional[str] = None

class ScheduleResponse(BaseModel):
    id: str
    employee_id: str
    employee_name: str
    date: str
    status: str
    work_location: Optional[str] = None
    notes: Optional[str] = None

class MaterialCreate(BaseModel):
    employee_id: str
    material_name: str
    quantity: float
    unit: str = "pieces"  # pieces, liters, kg, meters, etc.
    date_used: Optional[str] = None  # YYYY-MM-DD
    project_location: Optional[str] = None
    notes: Optional[str] = None

class MaterialResponse(BaseModel):
    id: str
    employee_id: str
    employee_name: str
    material_name: str
    quantity: float
    unit: str
    date_used: str
    project_location: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime

class ReportResponse(BaseModel):
    employee_id: str
    employee_name: str
    total_hours: float
    total_days_worked: int
    entries: List[dict]

# ==================== AUTH HELPERS ====================

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ==================== AUTH ENDPOINTS ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_dict = {
        "email": user_data.email,
        "password": get_password_hash(user_data.password),
        "name": user_data.name,
        "created_at": datetime.utcnow()
    }
    result = await db.users.insert_one(user_dict)
    user_dict["_id"] = result.inserted_id
    
    token = create_access_token({"sub": str(result.inserted_id)})
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=str(result.inserted_id),
            email=user_dict["email"],
            name=user_dict["name"],
            created_at=user_dict["created_at"]
        )
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(user_data: UserLogin):
    user = await db.users.find_one({"email": user_data.email})
    if not user or not verify_password(user_data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    token = create_access_token({"sub": str(user["_id"])})
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=str(user["_id"]),
            email=user["email"],
            name=user["name"],
            created_at=user["created_at"]
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user = Depends(get_current_user)):
    return UserResponse(
        id=str(current_user["_id"]),
        email=current_user["email"],
        name=current_user["name"],
        created_at=current_user["created_at"]
    )

# ==================== EMPLOYEE ENDPOINTS ====================

@api_router.post("/employees", response_model=EmployeeResponse)
async def create_employee(employee: EmployeeCreate, current_user = Depends(get_current_user)):
    employee_dict = {
        "name": employee.name,
        "email": employee.email,
        "phone": employee.phone,
        "position": employee.position,
        "hourly_rate": employee.hourly_rate,
        "created_at": datetime.utcnow(),
        "is_active": True,
        "created_by": str(current_user["_id"])
    }
    result = await db.employees.insert_one(employee_dict)
    employee_dict["_id"] = result.inserted_id
    return EmployeeResponse(
        id=str(result.inserted_id),
        name=employee_dict["name"],
        email=employee_dict["email"],
        phone=employee_dict["phone"],
        position=employee_dict["position"],
        hourly_rate=employee_dict["hourly_rate"],
        created_at=employee_dict["created_at"],
        is_active=employee_dict["is_active"]
    )

@api_router.get("/employees", response_model=List[EmployeeResponse])
async def get_employees(current_user = Depends(get_current_user)):
    employees = await db.employees.find({"is_active": True}).to_list(1000)
    return [
        EmployeeResponse(
            id=str(emp["_id"]),
            name=emp["name"],
            email=emp.get("email"),
            phone=emp.get("phone"),
            position=emp["position"],
            hourly_rate=emp.get("hourly_rate", 0),
            created_at=emp["created_at"],
            is_active=emp["is_active"]
        ) for emp in employees
    ]

@api_router.get("/employees/{employee_id}", response_model=EmployeeResponse)
async def get_employee(employee_id: str, current_user = Depends(get_current_user)):
    employee = await db.employees.find_one({"_id": ObjectId(employee_id)})
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    return EmployeeResponse(
        id=str(employee["_id"]),
        name=employee["name"],
        email=employee.get("email"),
        phone=employee.get("phone"),
        position=employee["position"],
        hourly_rate=employee.get("hourly_rate", 0),
        created_at=employee["created_at"],
        is_active=employee["is_active"]
    )

@api_router.put("/employees/{employee_id}", response_model=EmployeeResponse)
async def update_employee(employee_id: str, employee: EmployeeUpdate, current_user = Depends(get_current_user)):
    update_data = {k: v for k, v in employee.dict().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No data to update")
    
    result = await db.employees.update_one(
        {"_id": ObjectId(employee_id)},
        {"$set": update_data}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Employee not found")
    
    updated = await db.employees.find_one({"_id": ObjectId(employee_id)})
    return EmployeeResponse(
        id=str(updated["_id"]),
        name=updated["name"],
        email=updated.get("email"),
        phone=updated.get("phone"),
        position=updated["position"],
        hourly_rate=updated.get("hourly_rate", 0),
        created_at=updated["created_at"],
        is_active=updated["is_active"]
    )

@api_router.delete("/employees/{employee_id}")
async def delete_employee(employee_id: str, current_user = Depends(get_current_user)):
    result = await db.employees.update_one(
        {"_id": ObjectId(employee_id)},
        {"$set": {"is_active": False}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Employee not found")
    return {"message": "Employee deleted successfully"}

# ==================== TIME ENTRY ENDPOINTS ====================

@api_router.post("/time-entries/clock-in", response_model=TimeEntryResponse)
async def clock_in(entry: TimeEntryCreate, current_user = Depends(get_current_user)):
    # Check if employee exists
    employee = await db.employees.find_one({"_id": ObjectId(entry.employee_id)})
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    
    # Check for existing open entry
    open_entry = await db.time_entries.find_one({
        "employee_id": entry.employee_id,
        "clock_out": None
    })
    if open_entry:
        raise HTTPException(status_code=400, detail="Employee already clocked in")
    
    entry_dict = {
        "employee_id": entry.employee_id,
        "employee_name": employee["name"],
        "clock_in": datetime.utcnow(),
        "clock_out": None,
        "work_location": entry.work_location,
        "notes": entry.notes,
        "hours_worked": None
    }
    result = await db.time_entries.insert_one(entry_dict)
    entry_dict["_id"] = result.inserted_id
    
    return TimeEntryResponse(
        id=str(result.inserted_id),
        employee_id=entry_dict["employee_id"],
        employee_name=entry_dict["employee_name"],
        clock_in=entry_dict["clock_in"],
        clock_out=entry_dict["clock_out"],
        work_location=entry_dict["work_location"],
        notes=entry_dict["notes"],
        hours_worked=entry_dict["hours_worked"]
    )

@api_router.post("/time-entries/{entry_id}/clock-out", response_model=TimeEntryResponse)
async def clock_out(entry_id: str, clock_out_data: TimeEntryClockOut, current_user = Depends(get_current_user)):
    entry = await db.time_entries.find_one({"_id": ObjectId(entry_id)})
    if not entry:
        raise HTTPException(status_code=404, detail="Time entry not found")
    if entry["clock_out"] is not None:
        raise HTTPException(status_code=400, detail="Already clocked out")
    
    clock_out_time = datetime.utcnow()
    hours_worked = (clock_out_time - entry["clock_in"]).total_seconds() / 3600
    
    update_data = {
        "clock_out": clock_out_time,
        "hours_worked": round(hours_worked, 2)
    }
    if clock_out_data.notes:
        update_data["notes"] = clock_out_data.notes
    
    await db.time_entries.update_one(
        {"_id": ObjectId(entry_id)},
        {"$set": update_data}
    )
    
    updated = await db.time_entries.find_one({"_id": ObjectId(entry_id)})
    return TimeEntryResponse(
        id=str(updated["_id"]),
        employee_id=updated["employee_id"],
        employee_name=updated["employee_name"],
        clock_in=updated["clock_in"],
        clock_out=updated["clock_out"],
        work_location=updated["work_location"],
        notes=updated.get("notes"),
        hours_worked=updated["hours_worked"]
    )

@api_router.get("/time-entries", response_model=List[TimeEntryResponse])
async def get_time_entries(
    employee_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    query = {}
    if employee_id:
        query["employee_id"] = employee_id
    if start_date:
        query["clock_in"] = {"$gte": datetime.fromisoformat(start_date)}
    if end_date:
        if "clock_in" in query:
            query["clock_in"]["$lte"] = datetime.fromisoformat(end_date) + timedelta(days=1)
        else:
            query["clock_in"] = {"$lte": datetime.fromisoformat(end_date) + timedelta(days=1)}
    
    entries = await db.time_entries.find(query).sort("clock_in", -1).to_list(1000)
    return [
        TimeEntryResponse(
            id=str(e["_id"]),
            employee_id=e["employee_id"],
            employee_name=e["employee_name"],
            clock_in=e["clock_in"],
            clock_out=e.get("clock_out"),
            work_location=e["work_location"],
            notes=e.get("notes"),
            hours_worked=e.get("hours_worked")
        ) for e in entries
    ]

@api_router.get("/time-entries/active", response_model=List[TimeEntryResponse])
async def get_active_entries(current_user = Depends(get_current_user)):
    entries = await db.time_entries.find({"clock_out": None}).to_list(1000)
    return [
        TimeEntryResponse(
            id=str(e["_id"]),
            employee_id=e["employee_id"],
            employee_name=e["employee_name"],
            clock_in=e["clock_in"],
            clock_out=e.get("clock_out"),
            work_location=e["work_location"],
            notes=e.get("notes"),
            hours_worked=e.get("hours_worked")
        ) for e in entries
    ]

# ==================== SCHEDULE ENDPOINTS ====================

@api_router.post("/schedules", response_model=ScheduleResponse)
async def create_schedule(schedule: ScheduleCreate, current_user = Depends(get_current_user)):
    employee = await db.employees.find_one({"_id": ObjectId(schedule.employee_id)})
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    
    # Check for existing schedule
    existing = await db.schedules.find_one({
        "employee_id": schedule.employee_id,
        "date": schedule.date
    })
    if existing:
        # Update existing schedule
        await db.schedules.update_one(
            {"_id": existing["_id"]},
            {"$set": {
                "status": schedule.status,
                "work_location": schedule.work_location,
                "notes": schedule.notes
            }}
        )
        updated = await db.schedules.find_one({"_id": existing["_id"]})
        return ScheduleResponse(
            id=str(updated["_id"]),
            employee_id=updated["employee_id"],
            employee_name=updated["employee_name"],
            date=updated["date"],
            status=updated["status"],
            work_location=updated.get("work_location"),
            notes=updated.get("notes")
        )
    
    schedule_dict = {
        "employee_id": schedule.employee_id,
        "employee_name": employee["name"],
        "date": schedule.date,
        "status": schedule.status,
        "work_location": schedule.work_location,
        "notes": schedule.notes
    }
    result = await db.schedules.insert_one(schedule_dict)
    schedule_dict["_id"] = result.inserted_id
    
    return ScheduleResponse(
        id=str(result.inserted_id),
        employee_id=schedule_dict["employee_id"],
        employee_name=schedule_dict["employee_name"],
        date=schedule_dict["date"],
        status=schedule_dict["status"],
        work_location=schedule_dict.get("work_location"),
        notes=schedule_dict.get("notes")
    )

@api_router.get("/schedules", response_model=List[ScheduleResponse])
async def get_schedules(
    date: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    employee_id: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    query = {}
    if date:
        query["date"] = date
    if employee_id:
        query["employee_id"] = employee_id
    if start_date and end_date:
        query["date"] = {"$gte": start_date, "$lte": end_date}
    
    schedules = await db.schedules.find(query).to_list(1000)
    return [
        ScheduleResponse(
            id=str(s["_id"]),
            employee_id=s["employee_id"],
            employee_name=s["employee_name"],
            date=s["date"],
            status=s["status"],
            work_location=s.get("work_location"),
            notes=s.get("notes")
        ) for s in schedules
    ]

@api_router.delete("/schedules/{schedule_id}")
async def delete_schedule(schedule_id: str, current_user = Depends(get_current_user)):
    result = await db.schedules.delete_one({"_id": ObjectId(schedule_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Schedule not found")
    return {"message": "Schedule deleted successfully"}

# ==================== MATERIAL ENDPOINTS ====================

@api_router.post("/materials", response_model=MaterialResponse)
async def create_material(material: MaterialCreate, current_user = Depends(get_current_user)):
    employee = await db.employees.find_one({"_id": ObjectId(material.employee_id)})
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    
    material_dict = {
        "employee_id": material.employee_id,
        "employee_name": employee["name"],
        "material_name": material.material_name,
        "quantity": material.quantity,
        "unit": material.unit,
        "date_used": material.date_used or datetime.utcnow().strftime("%Y-%m-%d"),
        "project_location": material.project_location,
        "notes": material.notes,
        "created_at": datetime.utcnow()
    }
    result = await db.materials.insert_one(material_dict)
    material_dict["_id"] = result.inserted_id
    
    return MaterialResponse(
        id=str(result.inserted_id),
        employee_id=material_dict["employee_id"],
        employee_name=material_dict["employee_name"],
        material_name=material_dict["material_name"],
        quantity=material_dict["quantity"],
        unit=material_dict["unit"],
        date_used=material_dict["date_used"],
        project_location=material_dict.get("project_location"),
        notes=material_dict.get("notes"),
        created_at=material_dict["created_at"]
    )

@api_router.get("/materials", response_model=List[MaterialResponse])
async def get_materials(
    employee_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    query = {}
    if employee_id:
        query["employee_id"] = employee_id
    if start_date and end_date:
        query["date_used"] = {"$gte": start_date, "$lte": end_date}
    
    materials = await db.materials.find(query).sort("created_at", -1).to_list(1000)
    return [
        MaterialResponse(
            id=str(m["_id"]),
            employee_id=m["employee_id"],
            employee_name=m["employee_name"],
            material_name=m["material_name"],
            quantity=m["quantity"],
            unit=m["unit"],
            date_used=m["date_used"],
            project_location=m.get("project_location"),
            notes=m.get("notes"),
            created_at=m["created_at"]
        ) for m in materials
    ]

@api_router.delete("/materials/{material_id}")
async def delete_material(material_id: str, current_user = Depends(get_current_user)):
    result = await db.materials.delete_one({"_id": ObjectId(material_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Material not found")
    return {"message": "Material deleted successfully"}

# ==================== REPORTS ENDPOINTS ====================

@api_router.get("/reports/hours")
async def get_hours_report(
    start_date: str,
    end_date: str,
    employee_id: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    query = {
        "clock_in": {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date) + timedelta(days=1)
        }
    }
    if employee_id:
        query["employee_id"] = employee_id
    
    entries = await db.time_entries.find(query).to_list(1000)
    
    # Group by employee
    reports = {}
    for entry in entries:
        emp_id = entry["employee_id"]
        if emp_id not in reports:
            reports[emp_id] = {
                "employee_id": emp_id,
                "employee_name": entry["employee_name"],
                "total_hours": 0,
                "total_days_worked": set(),
                "entries": []
            }
        if entry.get("hours_worked"):
            reports[emp_id]["total_hours"] += entry["hours_worked"]
        reports[emp_id]["total_days_worked"].add(entry["clock_in"].strftime("%Y-%m-%d"))
        reports[emp_id]["entries"].append({
            "date": entry["clock_in"].strftime("%Y-%m-%d"),
            "clock_in": entry["clock_in"].isoformat(),
            "clock_out": entry["clock_out"].isoformat() if entry.get("clock_out") else None,
            "hours_worked": entry.get("hours_worked"),
            "work_location": entry["work_location"]
        })
    
    result = []
    for emp_id, data in reports.items():
        result.append({
            "employee_id": data["employee_id"],
            "employee_name": data["employee_name"],
            "total_hours": round(data["total_hours"], 2),
            "total_days_worked": len(data["total_days_worked"]),
            "entries": data["entries"]
        })
    
    return result

@api_router.get("/reports/materials")
async def get_materials_report(
    start_date: str,
    end_date: str,
    employee_id: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    query = {
        "date_used": {"$gte": start_date, "$lte": end_date}
    }
    if employee_id:
        query["employee_id"] = employee_id
    
    materials = await db.materials.find(query).to_list(1000)
    
    # Group by material
    summary = {}
    for m in materials:
        key = f"{m['material_name']}_{m['unit']}"
        if key not in summary:
            summary[key] = {
                "material_name": m["material_name"],
                "unit": m["unit"],
                "total_quantity": 0,
                "usage_count": 0
            }
        summary[key]["total_quantity"] += m["quantity"]
        summary[key]["usage_count"] += 1
    
    return {
        "materials": list(summary.values()),
        "details": [
            {
                "employee_name": m["employee_name"],
                "material_name": m["material_name"],
                "quantity": m["quantity"],
                "unit": m["unit"],
                "date_used": m["date_used"],
                "project_location": m.get("project_location")
            } for m in materials
        ]
    }

@api_router.get("/")
async def root():
    return {"message": "MGB Maler API", "status": "running"}

# Include the router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
