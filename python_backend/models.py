"""SQLAlchemy ORM models for NagarSetu PostgreSQL database."""
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


def utcnow():
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(40), unique=True, nullable=False)
    description = Column(String(200), default="")


class User(Base):
    __tablename__ = "users"
    id = Column(String(64), primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    department_id = Column(String(40), default="none")
    email_verified = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)
    role = relationship("Role")


class Incident(Base):
    __tablename__ = "incidents"
    id = Column(String(64), primary_key=True, index=True)
    ticket_code = Column(String(40), unique=True, nullable=False)
    title = Column(String(180), nullable=False)
    description = Column(Text, nullable=False)
    department_id = Column(String(40), index=True, nullable=False)
    zone = Column(String(80), default="Central Civic")
    priority_score = Column(Float, default=0.0)
    effort_score = Column(Float, default=0.0)
    priority_level = Column(String(20), default="Low")
    status = Column(String(40), default="reported")
    life_threatening = Column(Boolean, default=False)
    has_photo_proof = Column(Boolean, default=False)
    citizen_confirmed = Column(Boolean, default=False)
    sensor_confirmed = Column(Boolean, default=False)
    reporter_id = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class PoliceWatchlist(Base):
    __tablename__ = "police_watchlist"
    id = Column(String(64), primary_key=True, index=True)
    case_code = Column(String(40), unique=True, nullable=False)
    alias_name = Column(String(120), nullable=False)
    offense_category = Column(String(140), nullable=False)
    risk_level = Column(String(20), default="Medium")
    status = Column(String(30), default="Under Watch")
    last_seen_zone = Column(String(80), default="Central Civic")
    assigned_unit = Column(String(120), default="Beat Patrol")
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow)


class AiConversation(Base):
    __tablename__ = "ai_conversations"
    id = Column(Integer, primary_key=True, autoincrement=True)
    owner_id = Column(String(64), index=True, nullable=False)
    agent_id = Column(String(40), index=True, nullable=False)
    user_message = Column(Text, nullable=False)
    agent_reply = Column(Text, nullable=False)
    engine = Column(String(80), default="IBM Granite / Langflow")
    created_at = Column(DateTime, default=utcnow)


class AgentActivityLog(Base):
    __tablename__ = "agent_activity_logs"
    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(String(40), index=True, nullable=False)
    action = Column(String(200), nullable=False)
    outcome = Column(String(40), default="Success")
    created_at = Column(DateTime, default=utcnow)
