import pytest

from tests.samples import SAMPLE_GERMAN_RAW, assert_redaction


@pytest.mark.asyncio
async def test_api_health(client):
    response = await client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "mock_llm" in data


@pytest.mark.asyncio
async def test_api_list_tenants(client):
    response = await client.get("/api/tenants")
    assert response.status_code == 200
    slugs = {t["slug"] for t in response.json()}
    assert {"berlin-reha", "alpen-klinik"}.issubset(slugs)


@pytest.mark.asyncio
async def test_api_list_protocols_with_phase_filter(client):
    res_all = await client.get("/api/tenants/berlin-reha/protocols")
    assert res_all.status_code == 200
    assert len(res_all.json()) >= 2

    res_filtered = await client.get("/api/tenants/berlin-reha/protocols?phase=acute")
    assert res_filtered.status_code == 200
    assert all(p["rehab_phase"].lower() == "acute" for p in res_filtered.json())


@pytest.mark.asyncio
async def test_api_parse_and_create_protocol(client):
    response = await client.post(
        "/api/tenants/berlin-reha/protocols/parse",
        json={"raw_text": SAMPLE_GERMAN_RAW},
    )
    assert response.status_code == 201
    created = response.json()

    assert {
        "tenant_slug": created["tenant_slug"],
        "condition_code": created["condition_code"],
        "fhir_type": created["fhir_care_plan"]["resourceType"],
    } == {
        "tenant_slug": "berlin-reha",
        "condition_code": "M23.2",
        "fhir_type": "CarePlan",
    }
    assert_redaction(created["raw_anonymized_text"], forbidden=("Thomas Müller",), preserved=("M23.2",))
    assert created["exercises"] and created["red_flags"]


@pytest.mark.asyncio
async def test_api_tenant_isolation_and_min_length(client):
    """Verifies protocols cannot be read across tenant boundaries and enforces min_length=15."""
    cross_tenant_res = await client.get("/api/tenants/alpen-klinik/protocols/acl-reconstruction-post-op")
    assert cross_tenant_res.status_code == 404

    short_res = await client.post(
        "/api/tenants/berlin-reha/protocols/parse",
        json={"raw_text": "Too short 12"},
    )
    assert short_res.status_code == 422
