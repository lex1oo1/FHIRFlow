import os

import pytest

from app.schemas import ProtocolExtractionSchema, build_fhir_care_plan
from app.services.llm_parser import extract_fallback_heuristic, parse_clinical_protocol
from app.services.pii_redactor import anonymize_clinical_text
from tests.samples import SAMPLE_GERMAN_RAW


def test_heuristic_schema_extraction():
    """Tests deterministic heuristic extraction into ProtocolExtractionSchema."""
    anonymized = anonymize_clinical_text(SAMPLE_GERMAN_RAW)
    extracted = extract_fallback_heuristic(anonymized)

    assert isinstance(extracted, ProtocolExtractionSchema)
    assert extracted.condition_code == "M23.2"
    assert extracted.rehab_phase in {"Acute", "Subacute"}
    assert len(extracted.exercises) >= 2 and len(extracted.red_flags) >= 1


def test_fhir_care_plan_builder():
    """Tests HL7 FHIR R4 CarePlan generation from an extracted protocol."""
    extracted = extract_fallback_heuristic(anonymize_clinical_text(SAMPLE_GERMAN_RAW))
    fhir_plan = build_fhir_care_plan(
        protocol_id=1,
        tenant_slug="berlin-reha",
        title=extracted.title,
        condition_code=extracted.condition_code,
        rehab_phase=extracted.rehab_phase,
        duration_weeks=extracted.duration_weeks,
        exercises=[ex.model_dump() for ex in extracted.exercises],
        red_flags=extracted.red_flags,
    )

    assert {
        "resourceType": fhir_plan["resourceType"],
        "status": fhir_plan["status"],
        "duration": fhir_plan["period"]["duration"],
        "condition_ref": fhir_plan["addresses"][0]["reference"],
    } == {
        "resourceType": "CarePlan",
        "status": "active",
        "duration": extracted.duration_weeks,
        "condition_ref": "Condition/icd10-M23.2",
    }
    assert len(fhir_plan["activity"]) >= 2
    assert "Clinical Safety Red Flags" in fhir_plan["note"][0]["text"]


@pytest.mark.skipif(
    not os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") == "your_gemini_api_key_here",
    reason="Live Gemini API key required for live eval",
)
@pytest.mark.asyncio
async def test_live_gemini_extraction_eval():
    """Live LLM eval: verifies that contraindications and red flags are preserved accurately."""
    anonymized = anonymize_clinical_text(SAMPLE_GERMAN_RAW)
    extracted = await parse_clinical_protocol(anonymized)

    assert isinstance(extracted, ProtocolExtractionSchema) and "M23" in extracted.condition_code
    assert len(extracted.exercises) >= 2 and extracted.red_flags
    assert any(ex.contraindications for ex in extracted.exercises), "Gemini should extract contraindications"
