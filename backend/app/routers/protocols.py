import logging
import time
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from slugify import slugify
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import Protocol, Tenant
from app.schemas import (
    ExerciseSchema,
    ParseProtocolRequest,
    ProtocolExtractionSchema,
    ProtocolResponse,
    TenantResponse,
    build_fhir_care_plan,
)
from app.services.compliance_events import ComplianceAuditEvent, compliance_bus
from app.services.llm_parser import parse_clinical_protocol
from app.services.pii_redactor import anonymize_clinical_text, inspect_pii_entities
from app.services.sse import SSE_HEADERS, format_sse

logger = logging.getLogger("rehabridge.protocols")
router = APIRouter(prefix="/api", tags=["Protocols & Tenants"])
DbSession = Annotated[AsyncSession, Depends(get_db)]


async def get_existing_tenant(tenant_slug: str, db: DbSession) -> Tenant:
    """Resolves a clinic tenant by slug or raises 404."""
    result = await db.execute(select(Tenant).where(Tenant.slug == tenant_slug))
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Clinic tenant '{tenant_slug}' not found",
        )
    return tenant


CurrentTenant = Annotated[Tenant, Depends(get_existing_tenant)]


def generate_unique_slug(title: str, existing_slugs: set[str]) -> str:
    base = slugify(title) or "protocol"
    slug = base
    counter = 1
    while slug in existing_slugs:
        slug = f"{base}-{counter}"
        counter += 1
    return slug


def _to_protocol_response(protocol: Protocol) -> ProtocolResponse:
    fhir_plan = build_fhir_care_plan(
        protocol_id=protocol.id,
        tenant_slug=protocol.tenant_slug,
        title=protocol.title,
        condition_code=protocol.condition_code,
        rehab_phase=protocol.rehab_phase,
        duration_weeks=protocol.duration_weeks,
        exercises=protocol.exercises,
        red_flags=protocol.red_flags,
    )
    return ProtocolResponse(
        id=protocol.id,
        tenant_slug=protocol.tenant_slug,
        slug=protocol.slug,
        title=protocol.title,
        condition_code=protocol.condition_code,
        rehab_phase=protocol.rehab_phase,
        duration_weeks=protocol.duration_weeks,
        exercises=[ExerciseSchema.model_validate(ex) for ex in protocol.exercises],
        red_flags=protocol.red_flags,
        raw_anonymized_text=protocol.raw_anonymized_text,
        created_at=protocol.created_at,
        fhir_care_plan=fhir_plan,
    )


async def _persist_extracted_protocol(
    db: AsyncSession,
    tenant_slug: str,
    anonymized_text: str,
    extracted: ProtocolExtractionSchema,
) -> Protocol:
    existing_slugs_res = await db.execute(
        select(Protocol.slug).where(Protocol.tenant_slug == tenant_slug)
    )
    existing_slugs = set(existing_slugs_res.scalars().all())
    slug = generate_unique_slug(extracted.title, existing_slugs)

    protocol = Protocol(
        tenant_slug=tenant_slug,
        slug=slug,
        title=extracted.title,
        condition_code=extracted.condition_code,
        rehab_phase=extracted.rehab_phase,
        duration_weeks=extracted.duration_weeks,
        raw_anonymized_text=anonymized_text,
        created_at=datetime.now(UTC),
    )
    protocol.exercises = [ex.model_dump() for ex in extracted.exercises]
    protocol.red_flags = extracted.red_flags

    db.add(protocol)
    await db.commit()
    await db.refresh(protocol)
    return protocol


def _publish_compliance_audit(
    tenant_slug: str,
    parser_engine: str,
    pii_audit: dict[str, int],
    extracted: ProtocolExtractionSchema,
    latency_ms: int,
) -> None:
    compliance_bus.publish(
        ComplianceAuditEvent(
            tenant_slug=tenant_slug,
            parser_engine=parser_engine,
            pii_entities_redacted=pii_audit,
            total_pii_redacted=sum(pii_audit.values()),
            exercise_count=len(extracted.exercises),
            red_flag_count=len(extracted.red_flags),
            latency_ms=latency_ms,
        )
    )


async def _stream_parse_pipeline(
    tenant_slug: str,
    raw_text: str,
    db: AsyncSession,
) -> AsyncGenerator[str, None]:
    started = time.perf_counter()
    try:
        pii_audit = inspect_pii_entities(raw_text)
        anonymized_text = anonymize_clinical_text(raw_text)
        yield format_sse(
            "stage",
            {
                "stage": "redacted",
                "pii_audit": pii_audit,
                "total_redacted": sum(pii_audit.values()),
                "sanitized_preview": anonymized_text[:400],
            },
        )

        parser_engine = "heuristic-fallback" if settings.is_mock_mode else "gemini-2.5-flash"
        yield format_sse("stage", {"stage": "extracting", "parser_engine": parser_engine})
        extracted = await parse_clinical_protocol(anonymized_text)

        yield format_sse(
            "stage",
            {
                "stage": "fhir_mapped",
                "title": extracted.title,
                "condition_code": extracted.condition_code,
                "rehab_phase": extracted.rehab_phase,
                "duration_weeks": extracted.duration_weeks,
                "exercise_count": len(extracted.exercises),
                "red_flag_count": len(extracted.red_flags),
            },
        )

        protocol = await _persist_extracted_protocol(db, tenant_slug, anonymized_text, extracted)
        response = _to_protocol_response(protocol)
        latency_ms = round((time.perf_counter() - started) * 1000)
        _publish_compliance_audit(tenant_slug, parser_engine, pii_audit, extracted, latency_ms)
        yield format_sse(
            "complete",
            {
                "stage": "complete",
                "latency_ms": latency_ms,
                "protocol": response.model_dump(mode="json"),
            },
        )
    except Exception:  # noqa: BLE001 — surface generic error frame without leaking internals
        logger.exception("Streaming ingestion failed for tenant '%s'", tenant_slug)
        yield format_sse("error", {"message": "Failed to process clinical protocol. Please try again."})


@router.get("/tenants", response_model=list[TenantResponse])
async def list_tenants(db: DbSession):
    """Lists all registered rehabilitation clinic tenants with protocol counts."""
    result = await db.execute(select(Tenant).order_by(Tenant.name))
    tenants = result.scalars().all()

    counts_result = await db.execute(
        select(Protocol.tenant_slug, func.count(Protocol.id)).group_by(Protocol.tenant_slug)
    )
    counts_by_tenant = dict(counts_result.all())

    return [
        TenantResponse(
            id=t.id,
            slug=t.slug,
            name=t.name,
            specialty=t.specialty,
            description=t.description,
            protocol_count=counts_by_tenant.get(t.slug, 0),
            created_at=t.created_at,
        )
        for t in tenants
    ]


@router.get("/tenants/{tenant_slug}", response_model=TenantResponse)
async def get_tenant(tenant: CurrentTenant, db: DbSession):
    """Retrieves a single tenant clinic by slug."""
    count_query = select(func.count(Protocol.id)).where(Protocol.tenant_slug == tenant.slug)
    count_res = await db.execute(count_query)
    protocol_count = count_res.scalar_one_or_none() or 0

    return TenantResponse(
        id=tenant.id,
        slug=tenant.slug,
        name=tenant.name,
        specialty=tenant.specialty,
        description=tenant.description,
        protocol_count=protocol_count,
        created_at=tenant.created_at,
    )


@router.get("/tenants/{tenant_slug}/protocols", response_model=list[ProtocolResponse])
async def list_protocols(
    tenant: CurrentTenant,
    db: DbSession,
    phase: Annotated[
        str | None,
        Query(description="Filter protocols by rehabilitation phase"),
    ] = None,
):
    """Lists all protocols belonging to a specific clinic tenant with optional phase filtering."""
    query = select(Protocol).where(Protocol.tenant_slug == tenant.slug)
    if phase:
        query = query.where(func.lower(Protocol.rehab_phase) == phase.lower())
    query = query.order_by(Protocol.created_at.desc())

    result = await db.execute(query)
    protocols = result.scalars().all()

    return [_to_protocol_response(p) for p in protocols]


@router.get("/tenants/{tenant_slug}/protocols/{slug}", response_model=ProtocolResponse)
async def get_protocol(tenant_slug: str, slug: str, db: DbSession):
    """Retrieves a single protocol for a tenant by slug."""
    query = select(Protocol).where(
        Protocol.tenant_slug == tenant_slug,
        Protocol.slug == slug,
    )
    result = await db.execute(query)
    protocol = result.scalar_one_or_none()
    if not protocol:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Protocol '{slug}' not found for tenant '{tenant_slug}'",
        )

    return _to_protocol_response(protocol)


@router.post(
    "/tenants/{tenant_slug}/protocols/parse",
    response_model=ProtocolResponse,
    status_code=status.HTTP_201_CREATED,
)
async def parse_and_create_protocol(
    tenant: CurrentTenant,
    payload: ParseProtocolRequest,
    db: DbSession,
):
    """
    Ingests raw clinical text, redacts PII in accordance with EU DSGVO,
    extracts structured FHIR fields via Gemini 2.5 Flash / heuristic fallback,
    saves the protocol, publishes a zero-PII compliance audit event, and returns the record.
    """
    started = time.perf_counter()
    pii_audit = inspect_pii_entities(payload.raw_text)
    anonymized_text = anonymize_clinical_text(payload.raw_text)
    parser_engine = "heuristic-fallback" if settings.is_mock_mode else "gemini-2.5-flash"
    extracted = await parse_clinical_protocol(anonymized_text)
    protocol = await _persist_extracted_protocol(db, tenant.slug, anonymized_text, extracted)
    latency_ms = round((time.perf_counter() - started) * 1000)
    _publish_compliance_audit(tenant.slug, parser_engine, pii_audit, extracted, latency_ms)
    return _to_protocol_response(protocol)


@router.post("/tenants/{tenant_slug}/protocols/parse/stream")
async def stream_parse_protocol(
    tenant: CurrentTenant,
    payload: ParseProtocolRequest,
    db: DbSession,
):
    """
    Streams real-time DSGVO PII redaction receipt, extraction progress, FHIR R4 mapping,
    and final persisted protocol as Server-Sent Events (POST body only — never query params),
    while publishing a zero-PII compliance audit event to the live /admin stream.
    """
    return StreamingResponse(
        _stream_parse_pipeline(tenant.slug, payload.raw_text, db),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )
