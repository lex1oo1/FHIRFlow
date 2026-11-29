import asyncio
from collections import Counter, deque
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field


class ComplianceAuditEvent(BaseModel):
    """
    Strictly zero-PII operational telemetry emitted after clinical note ingestion.
    Contains ONLY aggregate counts and pipeline metadata — never clinical text,
    patient identifiers, diagnosis narratives, or protocol titles (DSGVO Art. 32).
    """

    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(default_factory=lambda: f"evt_{uuid4().hex[:8]}")
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    tenant_slug: str
    parser_engine: str
    pii_entities_redacted: dict[str, int]
    total_pii_redacted: int
    exercise_count: int
    red_flag_count: int
    latency_ms: int
    status: str = "completed"


class ComplianceSummary(BaseModel):
    total_ingestions: int
    total_pii_redacted: int
    gemini_count: int
    heuristic_count: int
    avg_latency_ms: int
    total_red_flags: int
    by_tenant: dict[str, int]


def _aggregate_totals(events: list[ComplianceAuditEvent]) -> tuple[int, int, int, int]:
    pii = gemini = latency = red_flags = 0
    for ev in events:
        pii += ev.total_pii_redacted
        gemini += int(ev.parser_engine == "gemini-2.5-flash")
        latency += ev.latency_ms
        red_flags += ev.red_flag_count
    return pii, gemini, latency, red_flags


class ComplianceEventBus:
    """In-memory async pub/sub event bus with bounded ring buffer for compliance SSE."""

    def __init__(self, max_history: int = 50) -> None:
        self._history: deque[ComplianceAuditEvent] = deque(maxlen=max_history)
        self._subscribers: set[asyncio.Queue[ComplianceAuditEvent]] = set()

    def publish(self, event: ComplianceAuditEvent) -> None:
        self._history.appendleft(event)
        for queue in list(self._subscribers):
            if queue.full():
                queue.get_nowait()
            queue.put_nowait(event)

    def recent(self, limit: int = 50) -> list[ComplianceAuditEvent]:
        return list(self._history)[:limit]

    def summary(self) -> ComplianceSummary:
        events = list(self._history)
        total = len(events)
        if not total:
            return ComplianceSummary(
                total_ingestions=0,
                total_pii_redacted=0,
                gemini_count=0,
                heuristic_count=0,
                avg_latency_ms=0,
                total_red_flags=0,
                by_tenant={},
            )

        total_pii, gemini_count, total_latency, total_red_flags = _aggregate_totals(events)
        by_tenant = dict(Counter(ev.tenant_slug for ev in events))
        return ComplianceSummary(
            total_ingestions=total,
            total_pii_redacted=total_pii,
            gemini_count=gemini_count,
            heuristic_count=total - gemini_count,
            avg_latency_ms=round(total_latency / total),
            total_red_flags=total_red_flags,
            by_tenant=by_tenant,
        )

    def clear(self) -> None:
        self._history.clear()

    async def subscribe(
        self,
        heartbeat_seconds: float = 15.0,
    ) -> AsyncGenerator[ComplianceAuditEvent | None, None]:
        queue: asyncio.Queue[ComplianceAuditEvent] = asyncio.Queue(maxsize=100)
        self._subscribers.add(queue)
        try:
            while True:
                try:
                    yield await asyncio.wait_for(queue.get(), timeout=heartbeat_seconds)
                except TimeoutError:
                    yield None
        finally:
            self._subscribers.discard(queue)


compliance_bus = ComplianceEventBus()
