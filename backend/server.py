from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, UploadFile, File, Form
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
import base64
import secrets

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'mgb_maler_multicompany_db')]

# JWT Configuration - JWT_SECRET is required for security
JWT_SECRET = os.environ.get('JWT_SECRET')
if not JWT_SECRET:
    raise ValueError("JWT_SECRET environment variable must be set")
SECRET_KEY = JWT_SECRET
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Security
security = HTTPBearer()

app = FastAPI(title="Multi-Company Employee Management")
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

# Auth & User Models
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
    role: str  # 'admin' or 'employee'
    company_id: Optional[str] = None
    company_name: Optional[str] = None
    profile_photo: Optional[str] = None
    phone: Optional[str] = None
    position: Optional[str] = None
    assigned_car_id: Optional[str] = None
    assigned_car_info: Optional[str] = None
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    position: Optional[str] = None
    profile_photo: Optional[str] = None  # base64

# Company Models
class CompanyCreate(BaseModel):
    name: str
    industry: Optional[str] = None
    logo: Optional[str] = None  # base64

class CompanyResponse(BaseModel):
    id: str
    name: str
    industry: Optional[str] = None
    logo: Optional[str] = None
    admin_id: str
    created_at: datetime
    employee_count: int = 0

# Invitation Models
class InvitationCreate(BaseModel):
    email: EmailStr
    name: str
    position: Optional[str] = "Employee"

class InvitationResponse(BaseModel):
    id: str
    email: str
    name: str
    position: str
    company_id: str
    company_name: str
    invite_code: str
    status: str  # 'pending', 'accepted', 'expired'
    created_at: datetime

class AcceptInvitation(BaseModel):
    invite_code: str
    password: str

# Company Car Models
class CarCreate(BaseModel):
    name: str  # e.g., "VW Transporter"
    plate_number: str
    assigned_to: Optional[str] = None  # employee user_id

class CarUpdate(BaseModel):
    name: Optional[str] = None
    plate_number: Optional[str] = None
    assigned_to: Optional[str] = None

class CarResponse(BaseModel):
    id: str
    company_id: str
    name: str
    plate_number: str
    assigned_to: Optional[str] = None
    assigned_to_name: Optional[str] = None
    created_at: datetime

# Time Entry Models
class TimeEntryCreate(BaseModel):
    work_location: str = ""
    notes: Optional[str] = None

class TimeEntryClockOut(BaseModel):
    notes: Optional[str] = None

class TimeEntryResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    company_id: str
    clock_in: datetime
    clock_out: Optional[datetime] = None
    work_location: str
    notes: Optional[str] = None
    hours_worked: Optional[float] = None

# Schedule Models
class ScheduleCreate(BaseModel):
    user_id: str
    date: str  # YYYY-MM-DD
    status: str  # "working", "free_day", "sick", "vacation"
    work_location: Optional[str] = None
    notes: Optional[str] = None

class ScheduleResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    company_id: str
    date: str
    status: str
    work_location: Optional[str] = None
    notes: Optional[str] = None

# Material Models
class MaterialCreate(BaseModel):
    material_name: str
    quantity: float
    unit: str = "pieces"
    project_location: Optional[str] = None
    notes: Optional[str] = None

class MaterialResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    company_id: str
    material_name: str
    quantity: float
    unit: str
    date_used: str
    project_location: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime

# Work Photo Models
class WorkPhotoCreate(BaseModel):
    photo: str  # base64
    description: Optional[str] = None
    project_location: Optional[str] = None

class WorkPhotoResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    company_id: str
    photo: str
    description: Optional[str] = None
    project_location: Optional[str] = None
    created_at: datetime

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

async def get_user_response(user: dict) -> UserResponse:
    company_name = None
    assigned_car_info = None
    
    if user.get("company_id"):
        company = await db.companies.find_one({"_id": ObjectId(user["company_id"])})
        if company:
            company_name = company["name"]
    
    if user.get("assigned_car_id"):
        car = await db.cars.find_one({"_id": ObjectId(user["assigned_car_id"])})
        if car:
            assigned_car_info = f"{car['name']} ({car['plate_number']})"
    
    return UserResponse(
        id=str(user["_id"]),
        email=user["email"],
        name=user["name"],
        role=user.get("role", "employee"),
        company_id=user.get("company_id"),
        company_name=company_name,
        profile_photo=user.get("profile_photo"),
        phone=user.get("phone"),
        position=user.get("position"),
        assigned_car_id=user.get("assigned_car_id"),
        assigned_car_info=assigned_car_info,
        created_at=user["created_at"]
    )

# ==================== AUTH ENDPOINTS ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    """Register as a new admin (will need to create company next)"""
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_dict = {
        "email": user_data.email,
        "password": get_password_hash(user_data.password),
        "name": user_data.name,
        "role": "admin",  # New registrations are admins
        "company_id": None,
        "profile_photo": None,
        "phone": None,
        "position": "Administrator",
        "assigned_car_id": None,
        "created_at": datetime.utcnow()
    }
    result = await db.users.insert_one(user_dict)
    user_dict["_id"] = result.inserted_id
    
    token = create_access_token({"sub": str(result.inserted_id)})
    user_response = await get_user_response(user_dict)
    return TokenResponse(access_token=token, user=user_response)

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(user_data: UserLogin):
    user = await db.users.find_one({"email": user_data.email})
    if not user or not verify_password(user_data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    token = create_access_token({"sub": str(user["_id"])})
    user_response = await get_user_response(user)
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user=Depends(get_current_user)):
    return await get_user_response(current_user)

@api_router.put("/auth/me", response_model=UserResponse)
async def update_me(update_data: UserUpdate, current_user=Depends(get_current_user)):
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    if update_dict:
        await db.users.update_one({"_id": current_user["_id"]}, {"$set": update_dict})
    updated = await db.users.find_one({"_id": current_user["_id"]})
    return await get_user_response(updated)

# ==================== INVITATION ENDPOINTS ====================

@api_router.post("/auth/accept-invitation", response_model=TokenResponse)
async def accept_invitation(data: AcceptInvitation):
    """Accept invitation and create employee account"""
    invitation = await db.invitations.find_one({
        "invite_code": data.invite_code,
        "status": "pending"
    })
    if not invitation:
        raise HTTPException(status_code=404, detail="Invalid or expired invitation")
    
    # Check if email already registered
    existing = await db.users.find_one({"email": invitation["email"]})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create employee user
    user_dict = {
        "email": invitation["email"],
        "password": get_password_hash(data.password),
        "name": invitation["name"],
        "role": "employee",
        "company_id": invitation["company_id"],
        "profile_photo": None,
        "phone": None,
        "position": invitation.get("position", "Employee"),
        "assigned_car_id": None,
        "created_at": datetime.utcnow()
    }
    result = await db.users.insert_one(user_dict)
    user_dict["_id"] = result.inserted_id
    
    # Update invitation status
    await db.invitations.update_one(
        {"_id": invitation["_id"]},
        {"$set": {"status": "accepted", "accepted_at": datetime.utcnow()}}
    )
    
    token = create_access_token({"sub": str(result.inserted_id)})
    user_response = await get_user_response(user_dict)
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/invitations/check/{invite_code}")
async def check_invitation(invite_code: str):
    """Check if invitation is valid (public endpoint for join page)"""
    invitation = await db.invitations.find_one({
        "invite_code": invite_code,
        "status": "pending"
    })
    if not invitation:
        raise HTTPException(status_code=404, detail="Invalid or expired invitation")
    
    company = await db.companies.find_one({"_id": ObjectId(invitation["company_id"])})
    return {
        "valid": True,
        "email": invitation["email"],
        "name": invitation["name"],
        "company_name": company["name"] if company else "Unknown",
        "position": invitation.get("position", "Employee")
    }

# ==================== COMPANY ENDPOINTS ====================

@api_router.post("/companies", response_model=CompanyResponse)
async def create_company(company: CompanyCreate, current_user=Depends(get_current_user)):
    """Create a new company (admin only, one company per admin)"""
    if current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="You already have a company")
    
    company_dict = {
        "name": company.name,
        "industry": company.industry,
        "logo": company.logo,
        "admin_id": str(current_user["_id"]),
        "created_at": datetime.utcnow()
    }
    result = await db.companies.insert_one(company_dict)
    
    # Update user with company_id
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"company_id": str(result.inserted_id)}}
    )
    
    return CompanyResponse(
        id=str(result.inserted_id),
        name=company_dict["name"],
        industry=company_dict["industry"],
        logo=company_dict["logo"],
        admin_id=company_dict["admin_id"],
        created_at=company_dict["created_at"],
        employee_count=0
    )

@api_router.get("/companies/me", response_model=CompanyResponse)
async def get_my_company(current_user=Depends(get_current_user)):
    if not current_user.get("company_id"):
        raise HTTPException(status_code=404, detail="No company found")
    
    company = await db.companies.find_one({"_id": ObjectId(current_user["company_id"])})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    employee_count = await db.users.count_documents({"company_id": str(company["_id"])})
    
    return CompanyResponse(
        id=str(company["_id"]),
        name=company["name"],
        industry=company.get("industry"),
        logo=company.get("logo"),
        admin_id=company["admin_id"],
        created_at=company["created_at"],
        employee_count=employee_count
    )

@api_router.put("/companies/me", response_model=CompanyResponse)
async def update_my_company(update_data: CompanyCreate, current_user=Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can update company")
    if not current_user.get("company_id"):
        raise HTTPException(status_code=404, detail="No company found")
    
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    await db.companies.update_one(
        {"_id": ObjectId(current_user["company_id"])},
        {"$set": update_dict}
    )
    
    company = await db.companies.find_one({"_id": ObjectId(current_user["company_id"])})
    employee_count = await db.users.count_documents({"company_id": str(company["_id"])})
    
    return CompanyResponse(
        id=str(company["_id"]),
        name=company["name"],
        industry=company.get("industry"),
        logo=company.get("logo"),
        admin_id=company["admin_id"],
        created_at=company["created_at"],
        employee_count=employee_count
    )

# ==================== INVITATION MANAGEMENT (Admin) ====================

@api_router.post("/invitations", response_model=InvitationResponse)
async def create_invitation(invitation: InvitationCreate, current_user=Depends(get_current_user)):
    """Create invitation to join company (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can send invitations")
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Create a company first")
    
    # Check if already invited or registered
    existing_user = await db.users.find_one({"email": invitation.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="User already registered")
    
    existing_invite = await db.invitations.find_one({
        "email": invitation.email,
        "company_id": current_user["company_id"],
        "status": "pending"
    })
    if existing_invite:
        raise HTTPException(status_code=400, detail="Invitation already sent")
    
    company = await db.companies.find_one({"_id": ObjectId(current_user["company_id"])})
    
    invite_dict = {
        "email": invitation.email,
        "name": invitation.name,
        "position": invitation.position or "Employee",
        "company_id": current_user["company_id"],
        "company_name": company["name"],
        "invite_code": secrets.token_urlsafe(32),
        "status": "pending",
        "created_at": datetime.utcnow(),
        "created_by": str(current_user["_id"])
    }
    result = await db.invitations.insert_one(invite_dict)
    
    return InvitationResponse(
        id=str(result.inserted_id),
        email=invite_dict["email"],
        name=invite_dict["name"],
        position=invite_dict["position"],
        company_id=invite_dict["company_id"],
        company_name=invite_dict["company_name"],
        invite_code=invite_dict["invite_code"],
        status=invite_dict["status"],
        created_at=invite_dict["created_at"]
    )

@api_router.get("/invitations", response_model=List[InvitationResponse])
async def get_invitations(current_user=Depends(get_current_user)):
    """Get all invitations for company (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can view invitations")
    if not current_user.get("company_id"):
        return []
    
    invitations = await db.invitations.find({
        "company_id": current_user["company_id"]
    }).sort("created_at", -1).to_list(100)
    
    return [
        InvitationResponse(
            id=str(inv["_id"]),
            email=inv["email"],
            name=inv["name"],
            position=inv.get("position", "Employee"),
            company_id=inv["company_id"],
            company_name=inv["company_name"],
            invite_code=inv["invite_code"],
            status=inv["status"],
            created_at=inv["created_at"]
        ) for inv in invitations
    ]

@api_router.delete("/invitations/{invitation_id}")
async def delete_invitation(invitation_id: str, current_user=Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can delete invitations")
    
    result = await db.invitations.delete_one({
        "_id": ObjectId(invitation_id),
        "company_id": current_user["company_id"]
    })
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Invitation not found")
    return {"message": "Invitation deleted"}

# ==================== TEAM/EMPLOYEES ENDPOINTS ====================

@api_router.get("/team", response_model=List[UserResponse])
async def get_team_members(current_user=Depends(get_current_user)):
    """Get all team members in company"""
    if not current_user.get("company_id"):
        return []
    
    users = await db.users.find({"company_id": current_user["company_id"]}).to_list(100)
    return [await get_user_response(u) for u in users]

@api_router.get("/team/{user_id}", response_model=UserResponse)
async def get_team_member(user_id: str, current_user=Depends(get_current_user)):
    """Get specific team member"""
    user = await db.users.find_one({
        "_id": ObjectId(user_id),
        "company_id": current_user.get("company_id")
    })
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return await get_user_response(user)

@api_router.put("/team/{user_id}", response_model=UserResponse)
async def update_team_member(user_id: str, update_data: UserUpdate, current_user=Depends(get_current_user)):
    """Update team member (admin only, or self)"""
    is_self = str(current_user["_id"]) == user_id
    is_admin = current_user.get("role") == "admin"
    
    if not is_self and not is_admin:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    user = await db.users.find_one({
        "_id": ObjectId(user_id),
        "company_id": current_user.get("company_id")
    })
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    if update_dict:
        await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": update_dict})
    
    updated = await db.users.find_one({"_id": ObjectId(user_id)})
    return await get_user_response(updated)

@api_router.delete("/team/{user_id}")
async def remove_team_member(user_id: str, current_user=Depends(get_current_user)):
    """Remove team member from company (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can remove members")
    if str(current_user["_id"]) == user_id:
        raise HTTPException(status_code=400, detail="Cannot remove yourself")
    
    result = await db.users.delete_one({
        "_id": ObjectId(user_id),
        "company_id": current_user.get("company_id")
    })
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User removed from company"}

# ==================== COMPANY CARS ENDPOINTS ====================

@api_router.post("/cars", response_model=CarResponse)
async def create_car(car: CarCreate, current_user=Depends(get_current_user)):
    """Add company car (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can add cars")
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Create a company first")
    
    assigned_to_name = None
    if car.assigned_to:
        assignee = await db.users.find_one({"_id": ObjectId(car.assigned_to)})
        if assignee:
            assigned_to_name = assignee["name"]
            # Update user's assigned car
            await db.users.update_one(
                {"_id": ObjectId(car.assigned_to)},
                {"$set": {"assigned_car_id": None}}  # Will update after car creation
            )
    
    car_dict = {
        "company_id": current_user["company_id"],
        "name": car.name,
        "plate_number": car.plate_number,
        "assigned_to": car.assigned_to,
        "created_at": datetime.utcnow()
    }
    result = await db.cars.insert_one(car_dict)
    
    # Update user's assigned car
    if car.assigned_to:
        await db.users.update_one(
            {"_id": ObjectId(car.assigned_to)},
            {"$set": {"assigned_car_id": str(result.inserted_id)}}
        )
    
    return CarResponse(
        id=str(result.inserted_id),
        company_id=car_dict["company_id"],
        name=car_dict["name"],
        plate_number=car_dict["plate_number"],
        assigned_to=car_dict["assigned_to"],
        assigned_to_name=assigned_to_name,
        created_at=car_dict["created_at"]
    )

@api_router.get("/cars", response_model=List[CarResponse])
async def get_cars(current_user=Depends(get_current_user)):
    """Get all company cars"""
    if not current_user.get("company_id"):
        return []
    
    cars = await db.cars.find({"company_id": current_user["company_id"]}).to_list(100)
    result = []
    for car in cars:
        assigned_to_name = None
        if car.get("assigned_to"):
            assignee = await db.users.find_one({"_id": ObjectId(car["assigned_to"])})
            if assignee:
                assigned_to_name = assignee["name"]
        result.append(CarResponse(
            id=str(car["_id"]),
            company_id=car["company_id"],
            name=car["name"],
            plate_number=car["plate_number"],
            assigned_to=car.get("assigned_to"),
            assigned_to_name=assigned_to_name,
            created_at=car["created_at"]
        ))
    return result

@api_router.put("/cars/{car_id}", response_model=CarResponse)
async def update_car(car_id: str, car: CarUpdate, current_user=Depends(get_current_user)):
    """Update company car (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can update cars")
    
    existing_car = await db.cars.find_one({
        "_id": ObjectId(car_id),
        "company_id": current_user.get("company_id")
    })
    if not existing_car:
        raise HTTPException(status_code=404, detail="Car not found")
    
    update_dict = {k: v for k, v in car.dict().items() if v is not None}
    
    # Handle car assignment change
    if "assigned_to" in update_dict:
        # Remove from previous assignee
        if existing_car.get("assigned_to"):
            await db.users.update_one(
                {"_id": ObjectId(existing_car["assigned_to"])},
                {"$set": {"assigned_car_id": None}}
            )
        # Assign to new user
        if update_dict["assigned_to"]:
            await db.users.update_one(
                {"_id": ObjectId(update_dict["assigned_to"])},
                {"$set": {"assigned_car_id": car_id}}
            )
    
    if update_dict:
        await db.cars.update_one({"_id": ObjectId(car_id)}, {"$set": update_dict})
    
    updated = await db.cars.find_one({"_id": ObjectId(car_id)})
    assigned_to_name = None
    if updated.get("assigned_to"):
        assignee = await db.users.find_one({"_id": ObjectId(updated["assigned_to"])})
        if assignee:
            assigned_to_name = assignee["name"]
    
    return CarResponse(
        id=str(updated["_id"]),
        company_id=updated["company_id"],
        name=updated["name"],
        plate_number=updated["plate_number"],
        assigned_to=updated.get("assigned_to"),
        assigned_to_name=assigned_to_name,
        created_at=updated["created_at"]
    )

@api_router.delete("/cars/{car_id}")
async def delete_car(car_id: str, current_user=Depends(get_current_user)):
    """Delete company car (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can delete cars")
    
    car = await db.cars.find_one({
        "_id": ObjectId(car_id),
        "company_id": current_user.get("company_id")
    })
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    
    # Remove from assignee
    if car.get("assigned_to"):
        await db.users.update_one(
            {"_id": ObjectId(car["assigned_to"])},
            {"$set": {"assigned_car_id": None}}
        )
    
    await db.cars.delete_one({"_id": ObjectId(car_id)})
    return {"message": "Car deleted"}

# ==================== TIME ENTRY ENDPOINTS ====================

@api_router.post("/time-entries/clock-in", response_model=TimeEntryResponse)
async def clock_in(entry: TimeEntryCreate, current_user=Depends(get_current_user)):
    """Clock in (for self)"""
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Not part of a company")
    
    # Check for existing open entry
    open_entry = await db.time_entries.find_one({
        "user_id": str(current_user["_id"]),
        "clock_out": None
    })
    if open_entry:
        raise HTTPException(status_code=400, detail="Already clocked in")
    
    entry_dict = {
        "user_id": str(current_user["_id"]),
        "user_name": current_user["name"],
        "company_id": current_user["company_id"],
        "clock_in": datetime.utcnow(),
        "clock_out": None,
        "work_location": entry.work_location,
        "notes": entry.notes,
        "hours_worked": None
    }
    result = await db.time_entries.insert_one(entry_dict)
    
    return TimeEntryResponse(
        id=str(result.inserted_id),
        user_id=entry_dict["user_id"],
        user_name=entry_dict["user_name"],
        company_id=entry_dict["company_id"],
        clock_in=entry_dict["clock_in"],
        clock_out=entry_dict["clock_out"],
        work_location=entry_dict["work_location"],
        notes=entry_dict["notes"],
        hours_worked=entry_dict["hours_worked"]
    )

@api_router.post("/time-entries/{entry_id}/clock-out", response_model=TimeEntryResponse)
async def clock_out(entry_id: str, data: TimeEntryClockOut, current_user=Depends(get_current_user)):
    """Clock out"""
    entry = await db.time_entries.find_one({
        "_id": ObjectId(entry_id),
        "user_id": str(current_user["_id"])
    })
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
    if data.notes:
        update_data["notes"] = data.notes
    
    await db.time_entries.update_one({"_id": ObjectId(entry_id)}, {"$set": update_data})
    
    updated = await db.time_entries.find_one({"_id": ObjectId(entry_id)})
    return TimeEntryResponse(
        id=str(updated["_id"]),
        user_id=updated["user_id"],
        user_name=updated["user_name"],
        company_id=updated["company_id"],
        clock_in=updated["clock_in"],
        clock_out=updated["clock_out"],
        work_location=updated["work_location"],
        notes=updated.get("notes"),
        hours_worked=updated["hours_worked"]
    )

@api_router.get("/time-entries", response_model=List[TimeEntryResponse])
async def get_time_entries(
    user_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Get time entries (admins see all, employees see own)"""
    if not current_user.get("company_id"):
        return []
    
    query = {"company_id": current_user["company_id"]}
    
    # Employees can only see their own entries
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    elif user_id:
        query["user_id"] = user_id
    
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
            user_id=e["user_id"],
            user_name=e["user_name"],
            company_id=e["company_id"],
            clock_in=e["clock_in"],
            clock_out=e.get("clock_out"),
            work_location=e["work_location"],
            notes=e.get("notes"),
            hours_worked=e.get("hours_worked")
        ) for e in entries
    ]

@api_router.get("/time-entries/active", response_model=List[TimeEntryResponse])
async def get_active_entries(current_user=Depends(get_current_user)):
    """Get currently clocked-in entries"""
    if not current_user.get("company_id"):
        return []
    
    query = {"company_id": current_user["company_id"], "clock_out": None}
    
    # Employees only see own
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    
    entries = await db.time_entries.find(query).to_list(100)
    return [
        TimeEntryResponse(
            id=str(e["_id"]),
            user_id=e["user_id"],
            user_name=e["user_name"],
            company_id=e["company_id"],
            clock_in=e["clock_in"],
            clock_out=e.get("clock_out"),
            work_location=e["work_location"],
            notes=e.get("notes"),
            hours_worked=e.get("hours_worked")
        ) for e in entries
    ]

@api_router.get("/time-entries/my-active")
async def get_my_active_entry(current_user=Depends(get_current_user)):
    """Get current user's active clock-in"""
    entry = await db.time_entries.find_one({
        "user_id": str(current_user["_id"]),
        "clock_out": None
    })
    if not entry:
        return None
    return TimeEntryResponse(
        id=str(entry["_id"]),
        user_id=entry["user_id"],
        user_name=entry["user_name"],
        company_id=entry["company_id"],
        clock_in=entry["clock_in"],
        clock_out=entry.get("clock_out"),
        work_location=entry["work_location"],
        notes=entry.get("notes"),
        hours_worked=entry.get("hours_worked")
    )

# Manual time entry models for admin editing
class ManualTimeEntryCreate(BaseModel):
    user_id: str
    clock_in: str  # ISO format datetime string
    clock_out: str  # ISO format datetime string
    work_location: str
    notes: Optional[str] = None

class ManualTimeEntryUpdate(BaseModel):
    clock_in: Optional[str] = None  # ISO format datetime string
    clock_out: Optional[str] = None  # ISO format datetime string
    work_location: Optional[str] = None
    notes: Optional[str] = None

@api_router.post("/time-entries/manual", response_model=TimeEntryResponse)
async def create_manual_time_entry(entry: ManualTimeEntryCreate, current_user=Depends(get_current_user)):
    """Create a manual time entry (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can create manual entries")
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Not part of a company")
    
    # Verify user belongs to same company
    user = await db.users.find_one({"_id": ObjectId(entry.user_id)})
    if not user or user.get("company_id") != current_user["company_id"]:
        raise HTTPException(status_code=404, detail="User not found in your company")
    
    clock_in_time = datetime.fromisoformat(entry.clock_in.replace('Z', '+00:00'))
    clock_out_time = datetime.fromisoformat(entry.clock_out.replace('Z', '+00:00'))
    hours_worked = (clock_out_time - clock_in_time).total_seconds() / 3600
    
    entry_dict = {
        "user_id": entry.user_id,
        "user_name": user["name"],
        "company_id": current_user["company_id"],
        "clock_in": clock_in_time,
        "clock_out": clock_out_time,
        "work_location": entry.work_location,
        "notes": entry.notes,
        "hours_worked": round(hours_worked, 2),
        "manual_entry": True,
        "created_by": str(current_user["_id"])
    }
    result = await db.time_entries.insert_one(entry_dict)
    
    return TimeEntryResponse(
        id=str(result.inserted_id),
        user_id=entry_dict["user_id"],
        user_name=entry_dict["user_name"],
        company_id=entry_dict["company_id"],
        clock_in=entry_dict["clock_in"],
        clock_out=entry_dict["clock_out"],
        work_location=entry_dict["work_location"],
        notes=entry_dict.get("notes"),
        hours_worked=entry_dict["hours_worked"]
    )

@api_router.put("/time-entries/{entry_id}", response_model=TimeEntryResponse)
async def update_time_entry(entry_id: str, entry: ManualTimeEntryUpdate, current_user=Depends(get_current_user)):
    """Update a time entry (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can edit time entries")
    
    existing = await db.time_entries.find_one({
        "_id": ObjectId(entry_id),
        "company_id": current_user.get("company_id")
    })
    if not existing:
        raise HTTPException(status_code=404, detail="Time entry not found")
    
    update_dict = {}
    clock_in_time = existing["clock_in"]
    clock_out_time = existing.get("clock_out")
    
    if entry.clock_in:
        clock_in_time = datetime.fromisoformat(entry.clock_in.replace('Z', '+00:00'))
        update_dict["clock_in"] = clock_in_time
    if entry.clock_out:
        clock_out_time = datetime.fromisoformat(entry.clock_out.replace('Z', '+00:00'))
        update_dict["clock_out"] = clock_out_time
    if entry.work_location is not None:
        update_dict["work_location"] = entry.work_location
    if entry.notes is not None:
        update_dict["notes"] = entry.notes
    
    # Recalculate hours if both times are set
    if clock_in_time and clock_out_time:
        hours_worked = (clock_out_time - clock_in_time).total_seconds() / 3600
        update_dict["hours_worked"] = round(hours_worked, 2)
    
    if update_dict:
        update_dict["edited_by"] = str(current_user["_id"])
        update_dict["edited_at"] = datetime.utcnow()
        await db.time_entries.update_one({"_id": ObjectId(entry_id)}, {"$set": update_dict})
    
    updated = await db.time_entries.find_one({"_id": ObjectId(entry_id)})
    return TimeEntryResponse(
        id=str(updated["_id"]),
        user_id=updated["user_id"],
        user_name=updated["user_name"],
        company_id=updated["company_id"],
        clock_in=updated["clock_in"],
        clock_out=updated.get("clock_out"),
        work_location=updated["work_location"],
        notes=updated.get("notes"),
        hours_worked=updated.get("hours_worked")
    )

@api_router.delete("/time-entries/{entry_id}")
async def delete_time_entry(entry_id: str, current_user=Depends(get_current_user)):
    """Delete a time entry (admin only)"""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can delete time entries")
    
    result = await db.time_entries.delete_one({
        "_id": ObjectId(entry_id),
        "company_id": current_user.get("company_id")
    })
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Time entry not found")
    return {"message": "Time entry deleted"}

# ==================== SCHEDULE ENDPOINTS ====================

@api_router.post("/schedules", response_model=ScheduleResponse)
async def create_schedule(schedule: ScheduleCreate, current_user=Depends(get_current_user)):
    """Create/update schedule (admin can set for anyone, employee for self)"""
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Not part of a company")
    
    # Check authorization
    is_admin = current_user.get("role") == "admin"
    is_self = schedule.user_id == str(current_user["_id"])
    if not is_admin and not is_self:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    user = await db.users.find_one({"_id": ObjectId(schedule.user_id)})
    if not user or user.get("company_id") != current_user["company_id"]:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Check for existing schedule
    existing = await db.schedules.find_one({
        "user_id": schedule.user_id,
        "date": schedule.date,
        "company_id": current_user["company_id"]
    })
    if existing:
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
            user_id=updated["user_id"],
            user_name=updated["user_name"],
            company_id=updated["company_id"],
            date=updated["date"],
            status=updated["status"],
            work_location=updated.get("work_location"),
            notes=updated.get("notes")
        )
    
    schedule_dict = {
        "user_id": schedule.user_id,
        "user_name": user["name"],
        "company_id": current_user["company_id"],
        "date": schedule.date,
        "status": schedule.status,
        "work_location": schedule.work_location,
        "notes": schedule.notes
    }
    result = await db.schedules.insert_one(schedule_dict)
    
    return ScheduleResponse(
        id=str(result.inserted_id),
        user_id=schedule_dict["user_id"],
        user_name=schedule_dict["user_name"],
        company_id=schedule_dict["company_id"],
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
    user_id: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Get schedules"""
    if not current_user.get("company_id"):
        return []
    
    query = {"company_id": current_user["company_id"]}
    
    # Employees only see team schedules or their own based on context
    if user_id:
        query["user_id"] = user_id
    
    if date:
        query["date"] = date
    if start_date and end_date:
        query["date"] = {"$gte": start_date, "$lte": end_date}
    
    schedules = await db.schedules.find(query).to_list(1000)
    return [
        ScheduleResponse(
            id=str(s["_id"]),
            user_id=s["user_id"],
            user_name=s["user_name"],
            company_id=s["company_id"],
            date=s["date"],
            status=s["status"],
            work_location=s.get("work_location"),
            notes=s.get("notes")
        ) for s in schedules
    ]

@api_router.delete("/schedules/{schedule_id}")
async def delete_schedule(schedule_id: str, current_user=Depends(get_current_user)):
    schedule = await db.schedules.find_one({"_id": ObjectId(schedule_id)})
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    
    is_admin = current_user.get("role") == "admin"
    is_own = schedule["user_id"] == str(current_user["_id"])
    if not is_admin and not is_own:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.schedules.delete_one({"_id": ObjectId(schedule_id)})
    return {"message": "Schedule deleted"}

# ==================== MATERIAL ENDPOINTS ====================

@api_router.post("/materials", response_model=MaterialResponse)
async def create_material(material: MaterialCreate, current_user=Depends(get_current_user)):
    """Log material usage (for self)"""
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Not part of a company")
    
    material_dict = {
        "user_id": str(current_user["_id"]),
        "user_name": current_user["name"],
        "company_id": current_user["company_id"],
        "material_name": material.material_name,
        "quantity": material.quantity,
        "unit": material.unit,
        "date_used": datetime.utcnow().strftime("%Y-%m-%d"),
        "project_location": material.project_location,
        "notes": material.notes,
        "created_at": datetime.utcnow()
    }
    result = await db.materials.insert_one(material_dict)
    
    return MaterialResponse(
        id=str(result.inserted_id),
        user_id=material_dict["user_id"],
        user_name=material_dict["user_name"],
        company_id=material_dict["company_id"],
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
    user_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Get materials (admins see all, employees see own)"""
    if not current_user.get("company_id"):
        return []
    
    query = {"company_id": current_user["company_id"]}
    
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    elif user_id:
        query["user_id"] = user_id
    
    if start_date and end_date:
        query["date_used"] = {"$gte": start_date, "$lte": end_date}
    
    materials = await db.materials.find(query).sort("created_at", -1).to_list(1000)
    return [
        MaterialResponse(
            id=str(m["_id"]),
            user_id=m["user_id"],
            user_name=m["user_name"],
            company_id=m["company_id"],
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
async def delete_material(material_id: str, current_user=Depends(get_current_user)):
    material = await db.materials.find_one({"_id": ObjectId(material_id)})
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")
    
    is_admin = current_user.get("role") == "admin"
    is_own = material["user_id"] == str(current_user["_id"])
    if not is_admin and not is_own:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.materials.delete_one({"_id": ObjectId(material_id)})
    return {"message": "Material deleted"}

# ==================== WORK PHOTOS ENDPOINTS ====================

@api_router.post("/photos", response_model=WorkPhotoResponse)
async def create_photo(photo: WorkPhotoCreate, current_user=Depends(get_current_user)):
    """Upload work photo (for self)"""
    if not current_user.get("company_id"):
        raise HTTPException(status_code=400, detail="Not part of a company")
    
    photo_dict = {
        "user_id": str(current_user["_id"]),
        "user_name": current_user["name"],
        "company_id": current_user["company_id"],
        "photo": photo.photo,
        "description": photo.description,
        "project_location": photo.project_location,
        "created_at": datetime.utcnow()
    }
    result = await db.work_photos.insert_one(photo_dict)
    
    return WorkPhotoResponse(
        id=str(result.inserted_id),
        user_id=photo_dict["user_id"],
        user_name=photo_dict["user_name"],
        company_id=photo_dict["company_id"],
        photo=photo_dict["photo"],
        description=photo_dict.get("description"),
        project_location=photo_dict.get("project_location"),
        created_at=photo_dict["created_at"]
    )

@api_router.get("/photos", response_model=List[WorkPhotoResponse])
async def get_photos(
    user_id: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Get work photos (admins see all, employees see own)"""
    if not current_user.get("company_id"):
        return []
    
    query = {"company_id": current_user["company_id"]}
    
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    elif user_id:
        query["user_id"] = user_id
    
    photos = await db.work_photos.find(query).sort("created_at", -1).to_list(100)
    return [
        WorkPhotoResponse(
            id=str(p["_id"]),
            user_id=p["user_id"],
            user_name=p["user_name"],
            company_id=p["company_id"],
            photo=p["photo"],
            description=p.get("description"),
            project_location=p.get("project_location"),
            created_at=p["created_at"]
        ) for p in photos
    ]

@api_router.delete("/photos/{photo_id}")
async def delete_photo(photo_id: str, current_user=Depends(get_current_user)):
    photo = await db.work_photos.find_one({"_id": ObjectId(photo_id)})
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    is_admin = current_user.get("role") == "admin"
    is_own = photo["user_id"] == str(current_user["_id"])
    if not is_admin and not is_own:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.work_photos.delete_one({"_id": ObjectId(photo_id)})
    return {"message": "Photo deleted"}

# ==================== REPORTS ENDPOINTS ====================

@api_router.get("/reports/hours")
async def get_hours_report(
    start_date: str,
    end_date: str,
    user_id: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    if not current_user.get("company_id"):
        return []
    
    query = {
        "company_id": current_user["company_id"],
        "clock_in": {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date) + timedelta(days=1)
        }
    }
    
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    elif user_id:
        query["user_id"] = user_id
    
    entries = await db.time_entries.find(query).to_list(1000)
    
    reports = {}
    for entry in entries:
        uid = entry["user_id"]
        if uid not in reports:
            reports[uid] = {
                "user_id": uid,
                "user_name": entry["user_name"],
                "total_hours": 0,
                "total_days_worked": set(),
                "entries": []
            }
        if entry.get("hours_worked"):
            reports[uid]["total_hours"] += entry["hours_worked"]
        reports[uid]["total_days_worked"].add(entry["clock_in"].strftime("%Y-%m-%d"))
        reports[uid]["entries"].append({
            "date": entry["clock_in"].strftime("%Y-%m-%d"),
            "clock_in": entry["clock_in"].isoformat(),
            "clock_out": entry["clock_out"].isoformat() if entry.get("clock_out") else None,
            "hours_worked": entry.get("hours_worked"),
            "work_location": entry["work_location"]
        })
    
    return [
        {
            "user_id": data["user_id"],
            "user_name": data["user_name"],
            "total_hours": round(data["total_hours"], 2),
            "total_days_worked": len(data["total_days_worked"]),
            "entries": data["entries"]
        }
        for data in reports.values()
    ]

@api_router.get("/reports/materials")
async def get_materials_report(
    start_date: str,
    end_date: str,
    user_id: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    if not current_user.get("company_id"):
        return {"materials": [], "details": []}
    
    query = {
        "company_id": current_user["company_id"],
        "date_used": {"$gte": start_date, "$lte": end_date}
    }
    
    if current_user.get("role") != "admin":
        query["user_id"] = str(current_user["_id"])
    elif user_id:
        query["user_id"] = user_id
    
    materials = await db.materials.find(query).to_list(1000)
    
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
                "user_name": m["user_name"],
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
    return {"message": "Multi-Company Employee Management API", "status": "running"}

# Include router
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
