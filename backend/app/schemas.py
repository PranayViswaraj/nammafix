from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

PHONE = r"^[+0-9 ]{10,15}$"


Gender = Literal["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"]


def _check_dob(v: date | None) -> date | None:
    if v is None:
        return v
    today = date.today()
    if v < date(1900, 1, 1) or v > today:
        raise ValueError("Enter a valid date of birth.")
    if (today.year - v.year - ((today.month, today.day) < (v.month, v.day))) < 18:
        raise ValueError("You must be at least 18 years old.")
    return v


class Model(BaseModel):
    model_config = {"extra": "forbid", "str_strip_whitespace": True}


class RegisterIn(Model):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str | None = Field(default=None, pattern=PHONE)
    date_of_birth: date | None = None
    gender: Gender | None = None

    @field_validator("date_of_birth")
    @classmethod
    def _adult(cls, v: date | None) -> date | None:
        return _check_dob(v)


class LoginIn(Model):
    email: EmailStr
    password: str = Field(max_length=128)


class RefreshIn(Model):
    refresh_token: str = Field(min_length=20, max_length=200)


class ChangePasswordIn(Model):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class ProfileIn(Model):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, pattern=PHONE)
    marketing_consent: bool | None = None
    date_of_birth: date | None = None
    gender: Gender | None = None

    @field_validator("date_of_birth")
    @classmethod
    def _adult(cls, v: date | None) -> date | None:
        return _check_dob(v)


class GoogleIn(Model):
    credential: str = Field(min_length=20, max_length=4096)


class ForgotIn(Model):
    email: EmailStr


class ResetIn(Model):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=10, max_length=128)


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class AddressIn(Model):
    label: str = Field(default="Home", max_length=40)
    line1: str = Field(min_length=3, max_length=200)
    line2: str | None = Field(default=None, max_length=200)
    landmark: str | None = Field(default=None, max_length=120)
    area_id: UUID
    pincode: str | None = Field(default=None, pattern=r"^[0-9]{6}$")
    is_default: bool = False


class BookingIn(Model):
    service_id: UUID
    address_id: UUID
    scheduled_start: datetime
    description: str | None = Field(default=None, max_length=2000)
    photo_paths: list[str] = Field(default_factory=list, max_length=5)

    @field_validator("scheduled_start")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("scheduled_start must include a timezone offset, e.g. 2026-12-20T10:00:00+05:30")
        return v


class CancelIn(Model):
    reason: str | None = Field(default=None, max_length=500)


class RescheduleIn(Model):
    scheduled_start: datetime

    @field_validator("scheduled_start")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("scheduled_start must include a timezone offset")
        return v


class ReviewIn(Model):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class DecisionIn(Model):
    approve: bool


class TechApplyIn(Model):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(pattern=PHONE)
    bio: str | None = Field(default=None, max_length=1000)
    experience_years: int | None = Field(default=None, ge=0, le=60)


class TechSettingsIn(Model):
    accepting_jobs: bool | None = None
    max_daily_jobs: int | None = Field(default=None, ge=1, le=20)
    skills: list[UUID] | None = None
    areas: list[UUID] | None = None


class AvailabilityIn(Model):
    weekday: int = Field(ge=0, le=6)
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")


class ReferenceIn(Model):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(pattern=PHONE)
    relationship: str | None = Field(default=None, max_length=80)


class DocumentIn(Model):
    doc_type: Literal["IDENTITY", "ADDRESS_PROOF", "SKILL_CERTIFICATE", "OTHER"]
    storage_path: str = Field(min_length=3, max_length=300)


class OfferResponseIn(Model):
    accept: bool


class ArrivalIn(Model):
    code: str = Field(pattern=r"^[0-9]{4}$")


class EstimateItem(Model):
    kind: Literal["LABOUR", "MATERIAL", "ADDITIONAL"]
    description: str = Field(min_length=2, max_length=200)
    amount: Decimal = Field(ge=0, max_digits=10, decimal_places=2)


class EstimateIn(Model):
    items: list[EstimateItem] = Field(min_length=1, max_length=30)
    tax: Decimal = Field(default=Decimal(0), ge=0, max_digits=10, decimal_places=2)
    valid_hours: int = Field(default=48, ge=1, le=720)
    notes: str | None = Field(default=None, max_length=1000)


class PaymentIn(Model):
    method: Literal["CASH", "UPI"]
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    txn_reference: str | None = Field(default=None, max_length=60)


class TicketIn(Model):
    kind: Literal["TICKET", "COMPLAINT"] = "TICKET"
    category: str = Field(default="GENERAL", max_length=40)
    subject: str = Field(min_length=3, max_length=150)
    body: str = Field(min_length=3, max_length=3000)
    booking_id: UUID | None = None


class MessageIn(Model):
    body: str = Field(min_length=1, max_length=3000)


# ---- admin ----
class TechStatusIn(Model):
    status: Literal["APPLICATION_SUBMITTED", "UNDER_VERIFICATION", "APPROVED", "ACTIVE", "SUSPENDED", "REJECTED"]
    phone_verified: bool | None = None
    notes: str | None = Field(default=None, max_length=1000)


class ReviewDecisionIn(Model):
    status: Literal["APPROVED", "REJECTED", "VERIFIED", "FAILED", "PASSED", "PENDING"]
    notes: str | None = Field(default=None, max_length=500)


class AssignIn(Model):
    technician_id: UUID


class VerifyPaymentIn(Model):
    approve: bool
    notes: str | None = Field(default=None, max_length=500)


class SettleIn(Model):
    reference: str = Field(min_length=3, max_length=100)


class TicketUpdateIn(Model):
    status: Literal["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]
    resolution: str | None = Field(default=None, max_length=1000)
    assigned_to: UUID | None = None


class ServiceIn(Model):
    category_id: UUID
    slug: str = Field(pattern=r"^[a-z0-9-]+$", max_length=80)
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    booking_type: Literal["FIXED_PRICE", "INSPECTION"] = "INSPECTION"


class ServicePatch(Model):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    booking_type: Literal["FIXED_PRICE", "INSPECTION"] | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    inspection_fee: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    duration_minutes: int | None = Field(default=None, ge=15, le=480)
    active: bool | None = None
    includes: list[str] | None = Field(default=None, max_length=15)
    excludes: list[str] | None = Field(default=None, max_length=15)
    prep_notes: list[str] | None = Field(default=None, max_length=15)
    warranty_note: str | None = Field(default=None, max_length=300)


class AreaPatch(Model):
    enabled: bool | None = None
    categories: list[UUID] | None = None


class SettingPatch(Model):
    value: str | bool | int | float | None


class CommissionIn(Model):
    rate_percent: Decimal = Field(ge=0, le=50, max_digits=5, decimal_places=2)


class RoleIn(Model):
    role: Literal["CUSTOMER", "TECHNICIAN", "ADMIN"]


Range = tuple[date, date]
