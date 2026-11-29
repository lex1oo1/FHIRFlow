import re

# Regex Patterns for DSGVO / GDPR PII Sanitization

# 1. Emails
EMAIL_PATTERN = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,7}\b", re.IGNORECASE
)

# 2. German Health Insurance Number (Versichertennummer: 1 capital letter + 9 digits)
# Example: A123456789, or explicitly labeled "Versichertennummer: ...", "KV-Nr: ..."
INSURANCE_ID_PATTERN = re.compile(
    r"(?:(?:Versicherten(?:nummer|-Nr\.?)|KV-Nr\.?|Krankenversicherungsnummer|Insurance\s*ID)[:\s]*)?"
    r"\b[A-Z][0-9]{9}\b",
    re.IGNORECASE,
)

# 3. Dates of Birth & Clinical Event Dates (DD.MM.YYYY, YYYY-MM-DD, and partial "am DD.MM.")
# Examples: 14.05.1982, 14/05/1982, 1982-05-14, DOB: 1985-09-22, am 12.10.
DOB_PATTERN = re.compile(
    r"(?:(?:geb\.?|Geburtsdatum|DOB|Date\s*of\s*Birth|Born)[:\s]*)?"
    r"(?:"
    r"\b(?:0?[1-9]|[12][0-9]|3[01])[./-](?:0?[1-9]|1[0-2])[./-](?:19[0-9]{2}|20[0-9]{2})\b"
    r"|\b(?:19[0-9]{2}|20[0-9]{2})[./-](?:0?[1-9]|1[0-2])[./-](?:0?[1-9]|[12][0-9]|3[01])\b"
    r")"
    r"|(?<=\bam\s)(?:0?[1-9]|[12][0-9]|3[01])\.(?:0?[1-9]|1[0-2])\.(?!\d)",
    re.IGNORECASE,
)

# 4. Phone Numbers (German & International formats)
# Examples: +49 30 1234567, 030/1234567, 0171-9876543, +1-555-123-4567
PHONE_PATTERN = re.compile(
    r"(?:(?:Tel\.?|Telefon|Phone|Mobile|Mobil)[:\s]*)?"
    r"(?:\+?[0-9]{1,3}[-.\s]?)?\(?[0-9]{2,5}\)?[-.\s]?[0-9]{3,5}[-.\s]?[0-9]{3,6}\b"
)

# 5. Patient Names with German and English honorifics or explicit Patient/Patientin labels
# Examples: "Herr Müller", "Frau Dr. Schmidt", "Prof. Dr. Weber", "Patient: John Doe", "Patientin Anna Meyer"
NAME_PATTERN = re.compile(
    r"\b(?:(?:Patient(?:in)?:?|Herr(?:n)?|Frau|Mr\.?|Ms\.?|Mrs\.?|Dr\.?(?:\s*med\.?)?|Prof\.?(?:\s*Dr\.?)?)\s+)+"
    r"[A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?\b"
)

# 6. Street Addresses (German & English formats, plus explicitly labeled Address/Adresse lines)
# Examples: "Hauptstraße 42, 10115 Berlin", "Musterweg 12a", "Address: 452 Alpine Way, Suite 3, 83646 Bad Tölz"
ADDRESS_PATTERN = re.compile(
    r"(?:(?:Adresse|Address|Anschrift|Wohnort):\s*[^\n]+)"
    r"|(?:\b[A-ZÄÖÜ][a-zäöüß]+(?:straße|str\.|weg|platz|allee|gasse|damm|chaussee|ring)\s+\d+[a-zA-Z]?"
    r"(?:,\s*\d{5}\s+[A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)?\b)"
    r"|(?:\b\d{1,5}\s+[A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)*\s+"
    r"(?:Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Way|Lane|Ln\.?|Drive|Dr\.?|Boulevard|Blvd\.?|Court|Ct\.?)"
    r"(?:,\s*(?:Suite|Ste\.?|Apt\.?|Unit)\s*[A-Za-z0-9-]+)?"
    r"(?:,\s*\d{5}\s+[A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)?\b)",
    re.IGNORECASE,
)

# 7. Isolated 5-digit German postal codes following "PLZ" or city context
POSTAL_CODE_PATTERN = re.compile(r"(?:PLZ|Postleitzahl)[:\s]*\b\d{5}\b", re.IGNORECASE)

REDACTION_TOKEN = "[REDACTED]"


def anonymize_clinical_text(text: str) -> str:
    """
    Sanitizes raw clinical text by redacting common Personally Identifiable Information (PII)
    before LLM extraction and storage (DSGVO / GDPR data minimization pre-filter).
    Replaces matched PII entities with `[REDACTED]`.
    """
    if not text:
        return ""

    sanitized = text

    # Apply redactions in prioritized sequence
    sanitized = EMAIL_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = INSURANCE_ID_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = DOB_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = PHONE_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = NAME_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = ADDRESS_PATTERN.sub(REDACTION_TOKEN, sanitized)
    sanitized = POSTAL_CODE_PATTERN.sub(REDACTION_TOKEN, sanitized)

    # Collapse consecutive redaction tokens on the same line without collapsing newlines
    sanitized = re.sub(
        r"(\[REDACTED\](?:[ \t]*,[ \t]*|[ \t]+)?){2,}", "[REDACTED] ", sanitized
    )
    sanitized = re.sub(r"[ \t]+\n", "\n", sanitized).strip()

    return sanitized


def inspect_pii_entities(text: str) -> dict[str, int]:
    """Returns the count of detected PII entities across categories for compliance auditing."""
    return {
        "emails": len(EMAIL_PATTERN.findall(text)),
        "insurance_ids": len(INSURANCE_ID_PATTERN.findall(text)),
        "birthdates": len(DOB_PATTERN.findall(text)),
        "phone_numbers": len(PHONE_PATTERN.findall(text)),
        "names_with_titles": len(NAME_PATTERN.findall(text)),
        "addresses": len(ADDRESS_PATTERN.findall(text)),
        "postal_codes": len(POSTAL_CODE_PATTERN.findall(text)),
    }
