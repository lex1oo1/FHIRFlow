import logging
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any, TypedDict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.config import settings
from app.database import AsyncSessionLocal, init_db
from app.models import Protocol, Tenant
from app.routers import compliance, protocols

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("rehabridge")


class SeedTenant(TypedDict):
    slug: str
    name: str
    specialty: str
    description: str


class SeedProtocol(TypedDict):
    tenant_slug: str
    slug: str
    title: str
    condition_code: str
    rehab_phase: str
    duration_weeks: int
    exercises: list[dict[str, Any]]
    red_flags: list[str]
    raw_anonymized_text: str


SEED_TENANTS: list[SeedTenant] = [
    {
        "slug": "berlin-reha",
        "name": "Berlin Reha-Zentrum Mitte",
        "specialty": "Orthopedics & Sports Medicine",
        "description": "Leading rehabilitation center specializing in athletic knee ligament reconstructions, joint replacements, and return-to-sport protocols."
    },
    {
        "slug": "alpen-klinik",
        "name": "Alpen Reha-Klinik Bad Tölz",
        "specialty": "Neurology & Complex Musculoskeletal",
        "description": "Bavarian specialist clinic dedicated to post-stroke neurological rehabilitation, spine therapy, and specialized occupational retraining."
    }
]

SEED_PROTOCOLS: list[SeedProtocol] = [
    {
        "tenant_slug": "berlin-reha",
        "slug": "acl-reconstruction-post-op",
        "title": "ACL Reconstruction Post-Op Protocol (VKB-Ruptur)",
        "condition_code": "M23.2",
        "rehab_phase": "Subacute",
        "duration_weeks": 12,
        "exercises": [
            {
                "name": "Patellar Mobilization & Scar Tissue Friction",
                "frequency": "3x daily",
                "sets_reps": "5 minutes per session",
                "contraindications": "Avoid excessive force if graft tenderness persists"
            },
            {
                "name": "Closed-Chain Leg Press (0-60° Flexion)",
                "frequency": "3x weekly",
                "sets_reps": "4 sets x 12 reps @ 40% 1RM",
                "contraindications": "Strictly no knee valgus collapse or open-chain knee extension"
            },
            {
                "name": "Proprioceptive Perturbation on Balance Pad",
                "frequency": "2x daily",
                "sets_reps": "3 sets x 45 seconds each leg",
                "contraindications": "Avoid uncontrolled pivot shifts"
            }
        ],
        "red_flags": [
            "Sudden severe calf pain, unilateral warmth or swelling (Rule out Deep Vein Thrombosis)",
            "Active persistent joint effusion with temperature > 38.0°C (Infection risk)",
            "Mechanical joint blockage or sudden inability to achieve 0° full extension"
        ],
        "raw_anonymized_text": (
            "Entlassungsbericht [REDACTED], Alter [REDACTED]. Postoperativer Zustand nach VKB-Plastik (Hamstring-Sehnen-Transplantat) rechts am [REDACTED] "
            "Reha-Phase: Subakut. Wundverhältnisse reizlos, Beugung derzeit 0/10/95 Grad. "
            "Verordnete Physiotherapie: Patellarmobilisation 3x täglich, Beinpresse im geschlossenen System 0-60 Grad 3x wöchentlich, "
            "Propriozeptives Training auf Schaumstoffkissen 2x täglich. "
            "Warnhinweise: Bei akutem Wadenschmerz, Überwärmung oder Fieber sofortige ärztliche Wiedervorstellung zwecks TVT-Ausschluss."
        )
    },
    {
        "tenant_slug": "berlin-reha",
        "slug": "rotator-cuff-repair-post-op",
        "title": "Rotatorenmanschetten-Rekonstruktion Post-OP Phase I",
        "condition_code": "M75.1",
        "rehab_phase": "Acute",
        "duration_weeks": 6,
        "exercises": [
            {
                "name": "Pendelübungen nach Codman (Passive Pendulum)",
                "frequency": "3x daily",
                "sets_reps": "3 sets x 60 seconds",
                "contraindications": "No active shoulder elevation or abduction"
            },
            {
                "name": "Passive Schmerzfreie Außenrotation bis 20°",
                "frequency": "2x daily",
                "sets_reps": "2 sets x 10 reps (therapist assisted)",
                "contraindications": "Do not exceed neutral rotation limit in first 4 weeks"
            },
            {
                "name": "Scapula Retraction & Depressor Activation",
                "frequency": "2x daily",
                "sets_reps": "3 sets x 12 reps (sitting)",
                "contraindications": "Avoid shrugging or compensatory upper trapezius dominance"
            }
        ],
        "red_flags": [
            "Sudden acute tearing sensation with persistent loss of passive abduction",
            "Wound dehiscence or seropurulent discharge from arthroscopic portals",
            "Cervical radiating pain or distal sensorimotor deficits"
        ],
        "raw_anonymized_text": (
            "Operativer Bericht [REDACTED], Versichertennummer [REDACTED]. Zustand nach arthroskopischer Supraspinatussehnen-Refixation links. "
            "Ruhigstellung in Abduktionsorthese für 4 Wochen. Akutphase Rehabilitation: Passive Pendelübungen nach Codman 3x täglich je 60 Sek., "
            "therapeutisch geführte passive Außenrotation bis 20 Grad 2x täglich, Skapulamobilisation im Sitz. "
            "Strikte Kontraindikation: Keine aktive Abduktion oder Anteversion vor der 6. postoperativen Woche."
        )
    },
    {
        "tenant_slug": "alpen-klinik",
        "slug": "post-stroke-hemiparesis-motor-recovery",
        "title": "Post-Stroke Hemiparesis Motor Recovery Protocol",
        "condition_code": "I69.3",
        "rehab_phase": "Subacute",
        "duration_weeks": 16,
        "exercises": [
            {
                "name": "Constraint-Induced Movement Therapy (CIMT) Reach Training",
                "frequency": "5x weekly",
                "sets_reps": "2 sessions x 45 minutes daily",
                "contraindications": "Halt if abnormal spastic synergy patterns exceed Modified Ashworth Scale 3"
            },
            {
                "name": "Body-Weight Supported Treadmill Gait Training",
                "frequency": "3x weekly",
                "sets_reps": "20 minutes continuous @ 1.2 - 2.0 km/h",
                "contraindications": "Maintain harness safety; stop if systolic blood pressure exceeds 180 mmHg"
            },
            {
                "name": "Mirror Therapy & Proprioceptive Hand Orientation",
                "frequency": "1x daily",
                "sets_reps": "15 minutes focused bilateral synchronization",
                "contraindications": "Limit excessive visual fatigue; monitor for cognitive overwhelm"
            }
        ],
        "red_flags": [
            "New onset facial droop, acute slurred speech, or unilateral motor deterioration (FAST warning)",
            "Symptomatic orthostatic hypotension or syncopal episode upon standing",
            "Acute hemiparetic shoulder subluxation pain (pain scale > 6/10)"
        ],
        "raw_anonymized_text": (
            "Clinical Discharge Summary: Patient [REDACTED], DOB [REDACTED], admitted following right MCA ischemic stroke with left hemiparesis. "
            "Rehab Phase: Subacute motor retraining. Prescribed therapy includes: CIMT reach training 5x weekly (2x 45 min), "
            "body-weight supported gait training on treadmill 3x weekly, and mirror visual feedback therapy daily. "
            "Red flags: Recurrent stroke signs, syncopal episodes, and excessive spasticity increase."
        )
    }
]

async def seed_data():
    """Seeds default tenants and clinical protocols if not already populated."""
    async with AsyncSessionLocal() as session:
        for t_data in SEED_TENANTS:
            res = await session.execute(select(Tenant).where(Tenant.slug == t_data["slug"]))
            existing = res.scalar_one_or_none()
            if not existing:
                tenant = Tenant(
                    slug=t_data["slug"],
                    name=t_data["name"],
                    specialty=t_data["specialty"],
                    description=t_data["description"]
                )
                session.add(tenant)
                logger.info(f"Seeded tenant: {tenant.name} ({tenant.slug})")

        await session.commit()

        for p_data in SEED_PROTOCOLS:
            res = await session.execute(
                select(Protocol).where(
                    Protocol.tenant_slug == p_data["tenant_slug"],
                    Protocol.slug == p_data["slug"]
                )
            )
            existing = res.scalar_one_or_none()
            if not existing:
                protocol = Protocol(
                    tenant_slug=p_data["tenant_slug"],
                    slug=p_data["slug"],
                    title=p_data["title"],
                    condition_code=p_data["condition_code"],
                    rehab_phase=p_data["rehab_phase"],
                    duration_weeks=p_data["duration_weeks"],
                    raw_anonymized_text=p_data["raw_anonymized_text"],
                    created_at=datetime.now(UTC)
                )
                protocol.exercises = p_data["exercises"]
                protocol.red_flags = p_data["red_flags"]
                session.add(protocol)
                logger.info(f"Seeded protocol: {protocol.title} for {protocol.tenant_slug}")

        await session.commit()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite tables
    await init_db()
    # Seed default clinic tenants and protocols
    await seed_data()
    yield

app = FastAPI(
    title="RehaBridge API — Multi-Tenant Clinical Protocol Parser & FHIR Hub",
    description="Production-grade API for clinical protocol extraction, DSGVO PII anonymization, and FHIR CarePlan mappings.",
    version="1.0.0",
    lifespan=lifespan
)

# CORS setup (explicit origin & method allow-list; never pair wildcard origin with credentials)
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip() and o.strip() != "*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(protocols.router)
app.include_router(compliance.router)

@app.get("/api/health", tags=["System"])
async def health_check():
    """Service health and mock status check."""
    return {
        "status": "healthy",
        "service": "RehaBridge API",
        "mock_llm": settings.is_mock_mode,
        "database": "sqlite_async",
        "gemini_configured": bool(settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here")
    }
