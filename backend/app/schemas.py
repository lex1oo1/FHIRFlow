from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ExerciseSchema(BaseModel):
    name: str = Field(description="Name of the rehabilitation exercise or intervention")
    frequency: str = Field(description="Frequency (e.g., '2x daily', '3x per week')")
    sets_reps: str = Field(description="Sets, repetitions, or hold duration (e.g., '3 sets x 10 reps', '3 x 30s')")
    contraindications: str | None = Field(default="", description="Movements, angles, or symptoms to avoid during this exercise")


class ProtocolExtractionSchema(BaseModel):
    title: str = Field(description="Descriptive medical protocol title")
    condition_code: str = Field(description="Primary ICD-10 diagnosis code (e.g., 'M23.2', 'I69.3', 'M75.1')")
    rehab_phase: str = Field(description="Clinical recovery phase (e.g., 'Acute', 'Subacute', 'Return-to-Sport', 'Maintenance')")
    duration_weeks: int = Field(default=6, description="Estimated total rehabilitation duration in weeks")
    exercises: list[ExerciseSchema] = Field(default_factory=list, description="Prescribed exercises and physical therapy interventions")
    red_flags: list[str] = Field(default_factory=list, description="Clinical warning symptoms requiring medical intervention or therapy halt")


class ParseProtocolRequest(BaseModel):
    raw_text: str = Field(..., min_length=15, description="Raw unstructured clinical note or discharge summary")


class ProtocolResponse(BaseModel):
    id: int
    tenant_slug: str
    slug: str
    title: str
    condition_code: str
    rehab_phase: str
    duration_weeks: int
    exercises: list[ExerciseSchema]
    red_flags: list[str]
    raw_anonymized_text: str
    created_at: datetime
    fhir_care_plan: dict[str, Any] = Field(default_factory=dict, description="HL7 FHIR R4 CarePlan representation")

    model_config = ConfigDict(from_attributes=True)


class TenantResponse(BaseModel):
    id: int
    slug: str
    name: str
    specialty: str
    description: str
    protocol_count: int = 0
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


def build_fhir_care_plan(
    protocol_id: int,
    tenant_slug: str,
    title: str,
    condition_code: str,
    rehab_phase: str,
    duration_weeks: int,
    exercises: list[dict[str, Any]],
    red_flags: list[str],
) -> dict[str, Any]:
    """Generates a standard-compliant HL7 FHIR R4 CarePlan JSON resource."""
    activities = []
    for ex in exercises:
        contra = ex.get("contraindications", "")
        activity_note = f"Dosage: {ex.get('sets_reps', '')} | Freq: {ex.get('frequency', '')}"
        if contra:
            activity_note += f" | Contraindicated: {contra}"

        activities.append({
            "detail": {
                "kind": "ServiceRequest",
                "code": {
                    "coding": [
                        {
                            "system": "http://snomed.info/sct",
                            "code": "229164007",
                            "display": "Rehabilitation exercise"
                        }
                    ],
                    "text": ex.get("name", "Rehabilitation Exercise")
                },
                "status": "in-progress",
                "doNotPerform": False,
                "description": activity_note
            }
        })

    return {
        "resourceType": "CarePlan",
        "id": f"rehabridge-cp-{tenant_slug}-{protocol_id}",
        "status": "active",
        "intent": "plan",
        "category": [
            {
                "coding": [
                    {
                        "system": "http://snomed.info/sct",
                        "code": "734163000",
                        "display": "Rehabilitation care plan"
                    }
                ],
                "text": f"Rehabilitation Protocol - Phase: {rehab_phase}"
            }
        ],
        "title": title,
        "period": {
            "duration": duration_weeks,
            "durationUnit": "wk"
        },
        "addresses": [
            {
                "reference": f"Condition/icd10-{condition_code}",
                "display": f"ICD-10 Diagnosis: {condition_code}"
            }
        ],
        "activity": activities,
        "note": [
            {
                "text": f"Clinical Safety Red Flags: {', '.join(red_flags) if red_flags else 'None reported'}"
            }
        ]
    }
