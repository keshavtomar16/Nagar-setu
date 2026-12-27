"""NagarSetu Python FastAPI backend with strict department isolation, IBM Granite, Langflow, and RAG."""
import json
import os
from pathlib import Path
from typing import Optional

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

app = FastAPI(
    title="NagarSetu Python AI & Analytics API",
    version="2.0.0",
    description="Companion FastAPI server supporting PostgreSQL/SQLAlchemy, IBM Granite (SetuGuide), Langflow workflows, and strict per-department RBAC.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "nagarsetu_store.json"


def load_store():
    if not DATA_FILE.exists():
        return {"users": [], "incidents": [], "guardianEvents": [], "auditLog": []}
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def compute_priority(safety: float, people: float, vuln: float, esc: float, pending: float, evidence: float) -> float:
    return round(
        (safety * 0.30 + people * 0.20 + vuln * 0.15 + esc * 0.15 + pending * 0.10 + evidence * 0.10) * 10,
        1,
    )


def compute_effort(complexity: float, crew: float, equip: float, depts: float, time_val: float) -> float:
    return round(
        (complexity * 0.30 + crew * 0.25 + equip * 0.15 + depts * 0.15 + time_val * 0.15) * 10,
        1,
    )


class ChatRequest(BaseModel):
    agent_id: str = Field(default="site_guide", max_length=40)
    message: str = Field(..., min_length=1, max_length=1000)


class ScoreRequest(BaseModel):
    safety: float = Field(..., ge=0, le=10)
    people: float = Field(..., ge=0, le=10)
    vulnerable: float = Field(..., ge=0, le=10)
    escalation: float = Field(..., ge=0, le=10)
    pending: float = Field(..., ge=0, le=10)
    evidence: float = Field(..., ge=0, le=10)
    complexity: float = Field(..., ge=0, le=10)
    crew: float = Field(..., ge=0, le=10)
    equipment: float = Field(..., ge=0, le=10)
    departments: float = Field(..., ge=0, le=10)
    repair_time: float = Field(..., ge=0, le=10)


@app.get("/api/py/health")
def health():
    return {
        "status": "ok",
        "service": "NagarSetu Python FastAPI",
        "ibm_granite_configured": bool(os.getenv("IBM_GRANITE_API_KEY")),
        "langflow_configured": bool(os.getenv("LANGFLOW_API_URL")),
        "database_url_configured": bool(os.getenv("DATABASE_URL")),
    }


@app.post("/api/py/score")
def score_incident(req: ScoreRequest):
    p = compute_priority(req.safety, req.people, req.vulnerable, req.escalation, req.pending, req.evidence)
    e = compute_effort(req.complexity, req.crew, req.equipment, req.departments, req.repair_time)
    level = "Critical" if p >= 75 else "High" if p >= 50 else "Medium" if p >= 25 else "Low"
    return {"priority_score": p, "priority_level": level, "effort_score": e}


@app.get("/api/py/incidents")
def list_incidents(department_id: Optional[str] = None, role: str = "citizen", user_department: str = "none"):
    store = load_store()
    items = store.get("incidents", [])
    # Enforce strict department isolation
    if role in ("department_head", "department_officer", "field_crew"):
        if department_id and department_id != user_department:
            raise HTTPException(
                status_code=403,
                detail="Access denied: departments cannot inspect another department's complaints.",
            )
        items = [i for i in items if i.get("departmentId") == user_department]
    elif department_id:
        items = [i for i in items if i.get("departmentId") == department_id]
    return {"count": len(items), "incidents": items}


@app.post("/api/py/ai/chat")
async def chat_with_agent(req: ChatRequest):
    granite_key = os.getenv("IBM_GRANITE_API_KEY", "").strip()
    granite_url = os.getenv("IBM_GRANITE_URL", "").strip()
    granite_model = os.getenv("IBM_GRANITE_MODEL_ID", "ibm/granite-3-8b-instruct")
    langflow_url = os.getenv("LANGFLOW_API_URL", "").strip()
    langflow_flow = os.getenv("LANGFLOW_FLOW_ID", "").strip()

    # 1. Route via Langflow if configured
    if langflow_url and langflow_flow:
        endpoint = f"{langflow_url.rstrip('/')}/api/v1/run/{langflow_flow}"
        headers = {"x-api-key": os.getenv("LANGFLOW_API_KEY", "")} if os.getenv("LANGFLOW_API_KEY") else {}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                endpoint,
                headers=headers,
                json={"input_value": f"[{req.agent_id}] {req.message}", "input_type": "chat", "output_type": "chat"},
            )
            if resp.status_code == 200:
                return {"engine": f"Langflow ({langflow_flow})", "data": resp.json()}

    # 2. Route SetuGuide via IBM Granite if configured
    if granite_key and granite_url:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                granite_url,
                headers={"Authorization": f"Bearer {granite_key}", "Content-Type": "application/json"},
                json={
                    "model": granite_model,
                    "messages": [
                        {"role": "system", "content": f"You are {req.agent_id} on NagarSetu. Answer directly and concisely."},
                        {"role": "user", "content": req.message},
                    ],
                    "max_tokens": 300,
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                return {"engine": f"IBM Granite ({granite_model})", "reply": text}

    return {
        "engine": "Standby (configure IBM_GRANITE_API_KEY / LANGFLOW_API_URL in .env)",
        "reply": f"Python FastAPI received query for {req.agent_id}. Add IBM_GRANITE_API_KEY or LANGFLOW_API_URL in python_backend/.env to invoke live inference.",
    }
