import json
import logging
import re

from app.config import settings
from app.schemas import ExerciseSchema, ProtocolExtractionSchema

logger = logging.getLogger("rehabridge.llm_parser")

SYSTEM_PROMPT = """You are a senior clinical rehabilitation specialist, physical therapist, and expert medical coder.
Your task is to parse unstructured clinical rehabilitation notes, progress reports, or post-operative discharge summaries.
Extract a structured rehabilitation protocol adhering strictly to the provided JSON schema:
1. title: High-level clinical descriptive title of the protocol.
2. condition_code: Primary ICD-10 code (e.g. M23.2 for ACL/meniscus tear, I69.3 for stroke hemiparesis, M75.1 for rotator cuff tear, M51.2 for lumbar disc displacement, Z96.65 for knee arthroplasty).
3. rehab_phase: Current clinical phase (strictly one of: 'Acute', 'Subacute', 'Return-to-Sport', 'Maintenance').
4. duration_weeks: Estimated duration in weeks for this rehab phase.
5. exercises: List of prescribed physical exercises, including name, frequency (e.g. '2x daily'), sets/reps (e.g. '3 sets x 10 reps', '3 x 30s'), and specific contraindications (e.g. 'No active flexion beyond 90 degrees', 'Avoid weight bearing').
6. red_flags: List of clinical danger signs / contraindications requiring immediate medical attention or session termination (e.g. 'Sudden calf pain or swelling indicating DVT', 'Fever > 38.5C', 'Progressive numbness or loss of motor control').

All patient identifying information has already been masked with [REDACTED]. Return only valid JSON conforming strictly to the response_schema.
"""

BULLET_PREFIX_RE = re.compile(r"^[•\-\*\d\.\)\s]+")

CONDITION_RULES: tuple[tuple[tuple[str, ...], str, str], ...] = (
    (
        ("kreuzband", "acl", "vordere kreuzbandruptur", "ligamentum cruciatum"),
        "M23.2",
        "ACL Reconstruction Rehabilitation Protocol (VKB-Ruptur)",
    ),
    (
        ("schlaganfall", "stroke", "apoplex", "hemiparese", "hemiparesis"),
        "I69.3",
        "Post-Stroke Neurological Motor Recovery Protocol",
    ),
    (
        ("rotatorenmanschette", "rotator cuff", "supraspinatus"),
        "M75.1",
        "Rotator Cuff Repair Post-Op Protocol",
    ),
    (
        ("bandscheibenvorfall", "lumbar", "lendenwirbelsäule", "lws", "diskusprolaps"),
        "M51.2",
        "Lumbar Disc Herniation Conservative Protocol",
    ),
    (
        ("knie-tep", "knee replacement", "arthroplasty", "knieendoprothese"),
        "Z96.65",
        "Total Knee Arthroplasty (Knie-TEP) Rapid Recovery Protocol",
    ),
    (
        ("hüft-tep", "hip replacement", "hüftendoprothese"),
        "Z96.64",
        "Total Hip Arthroplasty (Hüft-TEP) Rehabilitation",
    ),
)
DEFAULT_CONDITION = ("M25.5", "General Musculoskeletal Rehabilitation Protocol")

PHASE_RULES: tuple[tuple[tuple[str, ...], str, int], ...] = (
    (("subakut", "subacute"), "Subacute", 8),
    (("akut", "acute", "frühphase", "phase 1", "woche 1", "week 1"), "Acute", 4),
    (("return to sport", "rückkehr zum sport", "spätphase", "phase 3", "wettkampf"), "Return-to-Sport", 12),
    (("erhalt", "maintenance", "konsolidierung", "langzeit"), "Maintenance", 24),
)
DEFAULT_PHASE = ("Subacute", 8)

EXERCISE_KEYWORDS = (
    "übung",
    "exercise",
    "training",
    "mobilisation",
    "isometrisch",
    "dehnung",
    "kräftigung",
    "gangschule",
    "quadriceps",
    "balance",
    "propriozeption",
)
CONTRAINDICATION_KEYWORDS = ("keine", "vermeiden", "no", "avoid", "schmerz")
RED_FLAG_KEYWORDS = (
    "red flag",
    "warnzeichen",
    "kontraindikation",
    "notfall",
    "abbruch",
    "fieber",
    "thrombose",
    "dvt",
    "infektion",
    "taubheit",
)

FREQUENCY_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("tag", "daily"), "2x daily"),
    (("woche", "week"), "3x weekly"),
)
SETS_REPS_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("sek", "sec"), "3 x 30s holds"),
    (("wiederhol", "rep"), "3 sets x 12-15 reps"),
)

DEFAULT_EXERCISES_BY_CONDITION: dict[str, tuple[ExerciseSchema, ...]] = {
    "M23.2": (
        ExerciseSchema(
            name="Isometric Quadriceps Sets (Quad-Sets)",
            frequency="3x daily",
            sets_reps="3 sets x 15 reps (5s hold)",
            contraindications="Do not perform if acute anterior effusion increases",
        ),
        ExerciseSchema(
            name="Straight Leg Raises (SLR) with Brace",
            frequency="2x daily",
            sets_reps="3 sets x 10 reps",
            contraindications="Avoid extension lag > 5 degrees",
        ),
        ExerciseSchema(
            name="Passive Knee Extension & Heel Slides",
            frequency="2x daily",
            sets_reps="2 sets x 10 reps (max 90 deg flexion)",
            contraindications="Strictly avoid active open-chain knee extension 0-30°",
        ),
    ),
    "I69.3": (
        ExerciseSchema(
            name="Paretic Limb Task-Oriented Upper Extremity Reach",
            frequency="2x daily",
            sets_reps="4 sets x 10 reach cycles",
            contraindications="Discontinue if abnormal spastic synergy patterns dominate",
        ),
        ExerciseSchema(
            name="Dynamic Weight Bearing & Stepping Transfer",
            frequency="1x daily",
            sets_reps="3 sets x 8 repetitions",
            contraindications="Always perform under therapist spotting; avoid hip drop",
        ),
        ExerciseSchema(
            name="Proprioceptive Mirror Therapy",
            frequency="1x daily",
            sets_reps="15 minutes continuous",
            contraindications="Limit visual glare or excessive cognitive fatigue",
        ),
    ),
}
FALLBACK_EXERCISES: tuple[ExerciseSchema, ...] = (
    ExerciseSchema(
        name="Therapeutic Targeted Mobilization",
        frequency="2x daily",
        sets_reps="3 sets x 12 reps",
        contraindications="Avoid provocative loading into symptomatic pain zone",
    ),
    ExerciseSchema(
        name="Postural Core Stabilization",
        frequency="1x daily",
        sets_reps="3 sets x 30s hold",
        contraindications="Avoid breath holding (Valsalva maneuver)",
    ),
)

DEFAULT_RED_FLAGS_BY_CONDITION: dict[str, tuple[str, ...]] = {
    "M23.2": (
        "Sudden acute calf pain or localized warmth (DVT risk)",
        "Persistent knee joint effusion or temperature increase > 38°C",
        "Severe sudden loss of passive terminal extension",
    ),
    "I69.3": (
        "Sudden new neurological deficits or speech disturbance (FAST criteria)",
        "Uncontrolled postural drop / acute syncope risk",
        "Severe shoulder subluxation pain in hemiparetic arm",
    ),
}
FALLBACK_RED_FLAGS: tuple[str, ...] = (
    "Unremitting night pain or unexplained swelling",
    "Systemic signs of infection (fever > 38.5°C, erythema)",
    "Rapidly progressive motor weakness or sensory loss",
)


def _contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    return any(keyword in text for keyword in keywords)


def _match_value(
    text: str,
    rules: tuple[tuple[tuple[str, ...], str], ...],
    default: str,
) -> str:
    return next((value for keywords, value in rules if _contains_any(text, keywords)), default)


def _detect_condition(text_lower: str) -> tuple[str, str]:
    return next(
        ((code, title) for keywords, code, title in CONDITION_RULES if _contains_any(text_lower, keywords)),
        DEFAULT_CONDITION,
    )


def _detect_phase(text_lower: str) -> tuple[str, int]:
    return next(
        ((phase, weeks) for keywords, phase, weeks in PHASE_RULES if _contains_any(text_lower, keywords)),
        DEFAULT_PHASE,
    )


def _parse_exercise_line(line: str) -> ExerciseSchema | None:
    cleaned = BULLET_PREFIX_RE.sub("", line).strip()
    lowered = cleaned.lower()
    if not _contains_any(lowered, EXERCISE_KEYWORDS):
        return None

    name = cleaned.split(":", 1)[0].strip() if ":" in cleaned else cleaned[:60].strip()
    contraindications = (
        "Avoid hyper-extension and sharp joint pain"
        if _contains_any(lowered, CONTRAINDICATION_KEYWORDS)
        else ""
    )
    return ExerciseSchema(
        name=name,
        frequency=_match_value(lowered, FREQUENCY_RULES, "1-2x daily"),
        sets_reps=_match_value(lowered, SETS_REPS_RULES, "3 sets x 10-12 reps"),
        contraindications=contraindications,
    )


def _extract_exercises(lines: list[str], condition_code: str) -> list[ExerciseSchema]:
    parsed = [ex for line in lines if (ex := _parse_exercise_line(line)) is not None]
    if parsed:
        return parsed
    defaults = DEFAULT_EXERCISES_BY_CONDITION.get(condition_code, FALLBACK_EXERCISES)
    return [exercise.model_copy() for exercise in defaults]


def _extract_red_flags(lines: list[str], condition_code: str) -> list[str]:
    parsed = [
        BULLET_PREFIX_RE.sub("", line).strip()
        for line in lines
        if _contains_any(line.lower(), RED_FLAG_KEYWORDS)
    ]
    if parsed:
        return parsed
    return list(DEFAULT_RED_FLAGS_BY_CONDITION.get(condition_code, FALLBACK_RED_FLAGS))


def extract_fallback_heuristic(raw_text: str) -> ProtocolExtractionSchema:
    """
    Deterministic rule-based clinical parser used as fallback when MOCK_LLM=true
    or when no Google Gemini API key is configured.
    Accurately classifies German and English clinical rehabilitation texts.
    """
    text_lower = raw_text.lower()
    lines = [line.strip() for line in raw_text.split("\n") if line.strip()]

    condition_code, title = _detect_condition(text_lower)
    rehab_phase, duration_weeks = _detect_phase(text_lower)

    return ProtocolExtractionSchema(
        title=title,
        condition_code=condition_code,
        rehab_phase=rehab_phase,
        duration_weeks=duration_weeks,
        exercises=_extract_exercises(lines, condition_code),
        red_flags=_extract_red_flags(lines, condition_code),
    )


async def parse_clinical_protocol(anonymized_text: str) -> ProtocolExtractionSchema:
    """
    Parses anonymized clinical text into a structured ProtocolExtractionSchema.
    Employs Google GenAI SDK (Gemini 2.5 Flash) with JSON Schema enforcement,
    falling back to deterministic clinical heuristic extraction when in mock mode.
    """
    if settings.is_mock_mode:
        logger.info("Parsing via deterministic clinical heuristic parser (MOCK_LLM mode enabled).")
        return extract_fallback_heuristic(anonymized_text)

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)

        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ProtocolExtractionSchema,
            temperature=0.1,
            system_instruction=SYSTEM_PROMPT,
        )

        response = await client.aio.models.generate_content(
            model="gemini-2.5-flash",
            contents=anonymized_text,
            config=config,
        )

        if response.text:
            parsed_data = json.loads(response.text)
            return ProtocolExtractionSchema(**parsed_data)

        logger.warning("Empty response from Gemini API; falling back to heuristic parser.")
        return extract_fallback_heuristic(anonymized_text)

    except Exception as e:  # noqa: BLE001 — fallback to heuristic parser on any LLM/API/network error
        logger.error("Error calling Gemini 2.5 Flash API: %s. Falling back to heuristic parser.", e)
        return extract_fallback_heuristic(anonymized_text)
