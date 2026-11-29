from app.services.pii_redactor import anonymize_clinical_text, inspect_pii_entities
from tests.samples import SAMPLE_ENGLISH_RAW, SAMPLE_GERMAN_RAW, assert_redaction


def test_pii_redaction_german():
    """Verifies that German PII (honorifics, names, KV-Nr, DOB, address, phone, email) is sanitized."""
    anonymized = anonymize_clinical_text(SAMPLE_GERMAN_RAW)
    assert_redaction(
        anonymized,
        forbidden=(
            "Thomas Müller",
            "Herr Dr. med.",
            "A123456789",
            "14.05.1978",
            "Hauptstraße 42",
            "10115 Berlin",
            "030-12345678",
            "dr.mueller@klinik-berlin.de",
        ),
        preserved=(
            "vorderen Kreuzbandes",
            "M23.2",
            "Isometrisches Quad-Training",
            "Warnzeichen / Red Flags",
        ),
    )


def test_pii_redaction_english():
    """Verifies that English names, dates, addresses, phone numbers, and emails are properly masked."""
    english_with_address = (
        SAMPLE_ENGLISH_RAW
        + "\nAddress: 452 Alpine Way, Suite 3, 83646 Bad Tölz\n"
        + "Patient: John Doe\n"
        + "Operated am 12.10.\n"
    )
    anonymized = anonymize_clinical_text(english_with_address)
    assert_redaction(
        anonymized,
        forbidden=(
            "Sarah Jenkins",
            "Mrs.",
            "John Doe",
            "1985-09-22",
            "12.10.",
            "452 Alpine Way",
            "Bad Tölz",
            "Z987654321",
            "+1-555-019-2834",
            "s.jenkins@healthmail.com",
        ),
        preserved=("hemiparesis", "I69.3", "CIMT Reach Training"),
    )


def test_pii_inspection_metrics():
    """Verifies that entity inspection accurately counts PII items."""
    metrics = inspect_pii_entities(SAMPLE_GERMAN_RAW)
    expected_categories = (
        "names_with_titles",
        "insurance_ids",
        "birthdates",
        "phone_numbers",
        "emails",
        "addresses",
    )
    missing = [category for category in expected_categories if metrics[category] < 1]
    assert not missing, f"Expected PII counts >= 1 for categories: {missing}"
