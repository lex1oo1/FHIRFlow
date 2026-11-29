import asyncio
import json
from typing import Any

import pytest

from app.config import settings
from app.main import app
from app.services.compliance_events import compliance_bus
from tests.samples import SAMPLE_ENGLISH_RAW, SAMPLE_GERMAN_RAW, assert_redaction


def _assert_zero_pii_event(event: dict[str, Any], forbidden: tuple[str, ...]) -> None:
    serialized = json.dumps(event)
    leaked = [term for term in forbidden if term in serialized]
    assert not leaked, f"Sensitive or clinical field leaked into compliance telemetry: {leaked}"


def _parse_sse_chunk(chunk: bytes) -> tuple[str, dict[str, Any]]:
    text = chunk.decode("utf-8").strip()
    event_name = "message"
    data_lines: list[str] = []
    for line in text.splitlines():
        if line.startswith("event:"):
            event_name = line.removeprefix("event:").strip()
        elif line.startswith("data:"):
            data_lines.append(line.removeprefix("data:").strip())
    return event_name, json.loads("\n".join(data_lines))


@pytest.mark.asyncio
async def test_e2e_ingest_to_compliance_audit_and_tenant_isolation(client):
    """E2E: parse note -> read isolated FHIR protocol -> block cross-tenant read -> verify zero-PII audit."""
    compliance_bus.clear()

    create_res = await client.post(
        "/api/tenants/berlin-reha/protocols/parse",
        json={"raw_text": SAMPLE_GERMAN_RAW},
    )
    assert create_res.status_code == 201
    created = create_res.json()

    read_own = await client.get(f"/api/tenants/berlin-reha/protocols/{created['slug']}")
    assert read_own.status_code == 200
    assert_redaction(read_own.json()["raw_anonymized_text"], ("Thomas Müller", "A123456789"), ("M23.2",))

    read_other = await client.get(f"/api/tenants/alpen-klinik/protocols/{created['slug']}")
    assert read_other.status_code == 404

    audit_res = await client.get("/api/admin/compliance/recent")
    assert audit_res.status_code == 200
    body = audit_res.json()
    assert body["summary"]["total_ingestions"] == 1 and body["summary"]["total_pii_redacted"] >= 5
    _assert_zero_pii_event(
        body["events"][0],
        ("Thomas Müller", "A123456789", "raw_anonymized_text", "Hauptstraße", "exercises"),
    )


@pytest.mark.asyncio
async def test_e2e_sse_compliance_stream_snapshot_and_live_event(client):
    """E2E ASGI SSE: open /api/admin/compliance/stream -> receive snapshot -> ingest -> receive live audit."""
    compliance_bus.clear()
    disconnect = asyncio.Event()
    sent: asyncio.Queue[dict[str, Any]] = asyncio.Queue()

    async def receive() -> dict[str, Any]:
        await disconnect.wait()
        return {"type": "http.disconnect"}

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/api/admin/compliance/stream",
        "raw_path": b"/api/admin/compliance/stream",
        "query_string": b"",
        "headers": [(b"accept", b"text/event-stream")],
        "client": ("127.0.0.1", 0),
        "server": ("127.0.0.1", 8000),
    }
    sse_task = asyncio.create_task(app(scope, receive, sent.put))

    start_msg = await asyncio.wait_for(sent.get(), timeout=2.0)
    headers = {k.decode().lower(): v.decode() for k, v in start_msg["headers"]}
    assert start_msg["status"] == 200 and headers["content-type"].startswith("text/event-stream")

    snap_msg = await asyncio.wait_for(sent.get(), timeout=2.0)
    snap_event, snap_data = _parse_sse_chunk(snap_msg["body"])
    assert snap_event == "snapshot" and snap_data["summary"]["total_ingestions"] == 0

    ingest_res = await client.post(
        "/api/tenants/alpen-klinik/protocols/parse",
        json={"raw_text": SAMPLE_ENGLISH_RAW},
    )
    assert ingest_res.status_code == 201

    live_msg = await asyncio.wait_for(sent.get(), timeout=2.0)
    live_event, live_data = _parse_sse_chunk(live_msg["body"])
    assert live_event == "audit" and live_data["event"]["tenant_slug"] == "alpen-klinik"
    _assert_zero_pii_event(live_data["event"], ("Sarah Jenkins", "Z987654321", "raw_anonymized_text"))

    disconnect.set()
    sse_task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await sse_task


@pytest.mark.asyncio
async def test_e2e_compliance_admin_token_guard(client, monkeypatch):
    """E2E security: enforces X-Admin-Token on both /recent and /stream when configured."""
    monkeypatch.setattr(settings, "admin_api_token", "super-secret-compliance-token")

    assert (await client.get("/api/admin/compliance/recent")).status_code == 401
    assert (await client.get("/api/admin/compliance/stream")).status_code == 401
    assert (
        await client.get("/api/admin/compliance/recent", headers={"X-Admin-Token": "wrong"})
    ).status_code == 401
    assert (
        await client.get(
            "/api/admin/compliance/recent",
            headers={"X-Admin-Token": "super-secret-compliance-token"},
        )
    ).status_code == 200
