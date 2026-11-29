# Shared raw clinical note samples and redaction assertions for backend tests

SAMPLE_GERMAN_RAW = """
Klinischer Entlassungsbericht:
Patient: Herr Dr. med. Thomas Müller
Geburtsdatum: 14.05.1978
Versichertennummer: A123456789
Adresse: Hauptstraße 42, 10115 Berlin
Telefon: 030-12345678
E-Mail: dr.mueller@klinik-berlin.de

Diagnose: Ruptur des vorderen Kreuzbandes (VKB), Zustand nach arthroskopischer Rekonstruktion (M23.2).
Reha-Phase: Akutphase (Woche 1-4).
Therapieplan:
- Isometrisches Quad-Training: 3x täglich, 3 Sätze à 15 Wiederholungen (5 Sek. Halten). Kontraindikation: Nicht bei akuter Schwellungszunahme.
- Heel Slides mit passiver Beugung bis 90 Grad: 2x täglich, 2 Sätze à 10 Wiederholungen. Strikte Vermeidung von aktiver Kniestreckung 0-30 Grad.
- Gangschule mit Unterarmgehstützen: 2x täglich à 15 Minuten.

Warnzeichen / Red Flags:
- Akute Überwärmung oder Schwellung der Wade mit Druckschmerz (Verdacht auf TVT).
- Anhaltendes Kniegelenkserguss mit Fieber > 38.5°C.
- Plötzlicher Verlust der passiven Kniestreckung.
"""

SAMPLE_ENGLISH_RAW = """
Clinical Progress Note:
Patient: Mrs. Sarah Jenkins
DOB: 1985-09-22
Insurance ID: Z987654321
Phone: +1-555-019-2834
Email: s.jenkins@healthmail.com

Diagnosis: Post-stroke hemiparesis affecting left upper and lower extremity (I69.3).
Rehabilitation Phase: Subacute neurological retraining (Week 6-12).
Prescribed Interventions:
- CIMT Reach Training: 2x daily, 3 sets x 10 reach cycles. Avoid abnormal spastic posturing.
- Body-weight supported gait retraining: 3x weekly, 20 minutes continuous.
- Mirror visual feedback therapy: 1x daily, 15 minutes bilateral movement.

Red Flags:
- Sudden facial droop or acute dysarthria.
- Severe hemiparetic shoulder subluxation pain (> 6/10).
- Postural dizziness or syncopal symptoms upon standing.
"""


def assert_no_leaks(anonymized: str, forbidden: tuple[str, ...]) -> None:
    leaked = [item for item in forbidden if item in anonymized]
    assert not leaked, f"Sensitive PII leaked: {leaked}"


def assert_clinical_terms_preserved(anonymized: str, preserved: tuple[str, ...]) -> None:
    missing = [item for item in preserved if item not in anonymized]
    assert not missing, f"Clinical content unexpectedly stripped: {missing}"


def assert_redaction(
    anonymized: str,
    forbidden: tuple[str, ...],
    preserved: tuple[str, ...],
) -> None:
    assert_no_leaks(anonymized, forbidden)
    assert "[REDACTED]" in anonymized
    assert_clinical_terms_preserved(anonymized, preserved)
