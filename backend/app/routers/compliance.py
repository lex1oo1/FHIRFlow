import hmac
from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.config import settings
from app.services.compliance_events import (
    ComplianceAuditEvent,
    ComplianceSummary,
    compliance_bus,
)
from app.services.sse import SSE_HEADERS, SSE_HEARTBEAT, format_sse

router = APIRouter(prefix="/api/admin/compliance", tags=["DSGVO Compliance Telemetry"])


class ComplianceSnapshotResponse(BaseModel):
    summary: ComplianceSummary
    events: list[ComplianceAuditEvent]


def verify_admin_token(
    x_admin_token: Annotated[str | None, Header()] = None,
) -> None:
    """
    Validates X-Admin-Token when ADMIN_API_TOKEN is configured.
    TODO(security): Require mandatory OIDC/RBAC platform-admin authentication
    and reject unconfigured tokens in production deployments.
    """
    expected = settings.admin_api_token.strip()
    if not expected:
        return
    if not x_admin_token or not hmac.compare_digest(x_admin_token, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing admin compliance token",
        )


AdminGuard = Annotated[None, Depends(verify_admin_token)]


async def _compliance_event_stream(request: Request) -> AsyncGenerator[str, None]:
    snapshot = ComplianceSnapshotResponse(
        summary=compliance_bus.summary(),
        events=compliance_bus.recent(),
    )
    yield format_sse("snapshot", snapshot.model_dump(mode="json"))

    async for event in compliance_bus.subscribe():
        if await request.is_disconnected():
            break
        if event is None:
            yield SSE_HEARTBEAT
            continue
        yield format_sse(
            "audit",
            {
                "event": event.model_dump(mode="json"),
                "summary": compliance_bus.summary().model_dump(mode="json"),
            },
        )


@router.get("/recent", response_model=ComplianceSnapshotResponse)
async def get_recent_compliance_events(_: AdminGuard):
    """Returns recent zero-PII DSGVO compliance audit events and aggregate KPIs."""
    return ComplianceSnapshotResponse(
        summary=compliance_bus.summary(),
        events=compliance_bus.recent(),
    )


@router.get("/stream")
async def stream_compliance_events(request: Request, _: AdminGuard):
    """Streams real-time zero-PII DSGVO redaction & pipeline telemetry via SSE."""
    return StreamingResponse(
        _compliance_event_stream(request),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )
