import json
from typing import Any

import pytest

from app.services.compliance_events import compliance_bus
from tests.samples import SAMPLE_ENGLISH_RAW, SAMPLE_GERMAN_RAW, assert_redaction


def _parse_sse_frames(body: str) -> list[tuple[str, dict[str, Any]]]:
    frames: list[tuple[str, dict[str, Any]]] = []
    for raw_frame in body.strip().split("\n\n"):
        if not raw_frame.strip():
            continue
        event_name = "message"
        data_lines: list[str] = []
        for line in raw_frame.splitlines():
            if line.startswith("event:"):
                event_name = line.removeprefix("event:").strip()
            elif line.startswith("data:"):
                data_lines.append(line.removeprefix("data:").strip())
        frames.append((event_name, json.loads("\n".join(data_lines))))
    return frames


@pytest.mark.asyncio
async def test_e2e_sse_stream_ingest_redaction_persistence_and_isolation(client):
    """E2E: SSE stream parse -> verify DSGVO receipt & 4 stages -> read persisted FHIR protocol -> verify compliance event & 404 isolation."""
    compliance_bus.clear()
    response = await client.post(
        "/api/tenants/berlin-reha/protocols/parse/stream",
        json={"raw_text": SAMPLE_GERMAN_RAW},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert "no-transform" in response.headers["cache-control"]

    frames = _parse_sse_frames(response.text)
    assert [payload["stage"] for _, payload in frames] == [
        "redacted",
        "extracting",
        "fhir_mapped",
        "complete",
    ]

    redacted_payload = frames[0][1]
    assert redacted_payload["total_redacted"] >= 5
    assert_redaction(
        redacted_payload["sanitized_preview"],
        forbidden=("Thomas Müller", "A123456789", "Hauptstraße 42"),
        preserved=("M23.2",),
    )

    created = frames[-1][1]["protocol"]
    assert created["tenant_slug"] == "berlin-reha"
    assert created["fhir_care_plan"]["resourceType"] == "CarePlan"

    fetched_own = await client.get(f"/api/tenants/berlin-reha/protocols/{created['slug']}")
    assert fetched_own.status_code == 200
    assert fetched_own.json()["id"] == created["id"]

    fetched_other = await client.get(f"/api/tenants/alpen-klinik/protocols/{created['slug']}")
    assert fetched_other.status_code == 404

    audit = await client.get("/api/admin/compliance/recent")
    assert audit.status_code == 200 and audit.json()["summary"]["total_ingestions"] == 1


@pytest.mark.asyncio
async def test_e2e_sse_stream_english_address_and_phase_catalog(client):
    """E2E: stream English note with address -> verify redaction -> confirm protocol appears in phase-filtered catalog."""
    raw = SAMPLE_ENGLISH_RAW + "\nAddress: 452 Alpine Way, Suite 3, 83646 Bad Tölz\n"
    response = await client.post(
        "/api/tenants/alpen-klinik/protocols/parse/stream",
        json={"raw_text": raw},
    )
    assert response.status_code == 200
    frames = _parse_sse_frames(response.text)

    assert_redaction(
        frames[0][1]["sanitized_preview"],
        forbidden=("Sarah Jenkins", "Z987654321", "452 Alpine Way", "Bad Tölz"),
        preserved=("I69.3",),
    )
    created_slug = frames[-1][1]["protocol"]["slug"]

    catalog = await client.get("/api/tenants/alpen-klinik/protocols?phase=subacute")
    assert catalog.status_code == 200
    assert created_slug in {p["slug"] for p in catalog.json()}


@pytest.mark.asyncio
async def test_sse_stream_rejects_unknown_tenant_and_short_input(client):
    """Verifies 404 for unknown tenant and 422 for short clinical text before streaming."""
    missing = await client.post(
        "/api/tenants/nonexistent-clinic/protocols/parse/stream",
        json={"raw_text": SAMPLE_GERMAN_RAW},
    )
    assert missing.status_code == 404

    too_short = await client.post(
        "/api/tenants/berlin-reha/protocols/parse/stream",
        json={"raw_text": "short note"},
    )
    assert too_short.status_code == 422
