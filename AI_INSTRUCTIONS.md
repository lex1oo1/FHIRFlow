# AI & Engineering Instructions — RehaBridge

## 1. Domain Context & Core Mission
**RehaBridge** is a production-grade multi-tenant clinical protocol parser and FHIR Hub designed for rehabilitation clinics.
Its mission:
1. Ingest raw, unstructured clinical rehabilitation protocols, progress notes, and discharge summaries.
2. Anonymize Personally Identifiable Information (PII) before transmission to external APIs using deterministic German/EU DSGVO-compliant sanitization rules.
3. Extract structured FHIR-aligned JSON protocols via Google Gemini 2.5 Flash (`google-genai` SDK) with robust fallback to deterministic parsing when `MOCK_LLM=true` or when no API key is configured.
4. Render SEO-ready, multi-tenant clinic portals and protocol pages via Next.js App Router (SSR/ISR) with rapid on-demand revalidation via Server Actions.

---

## 2. Tech Stack & Package Tooling
- **Backend:** Python 3.12+, managed exclusively via **`uv`** (`pyproject.toml` + `uv.lock`).
  - Core: FastAPI, Pydantic v2, SQLAlchemy (async), `aiosqlite`, `pydantic-settings`.
  - AI SDK: Official Google GenAI SDK (`google-genai`), targeting `gemini-2.5-flash` with structured outputs (`response_mime_type="application/json"` and `response_schema`).
  - Testing & Evals: Pytest (`pytest`, `pytest-asyncio`, `httpx`).
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, managed exclusively via **`bun`** (`package.json` + `bun.lock`).
- **Infrastructure:** Multi-stage Docker + `docker-compose.yml` (`api` on 8000 using official `ghcr.io/astral-sh/uv:python3.12-bookworm-slim`, `web` on 3000 using `oven/bun:1-slim`).

---

## 3. Architecture & Multi-Tenant Isolation
- **Tenant Partitioning:** Every protocol is owned by a `tenant_slug` (e.g., `berlin-reha`, `alpen-klinik`). All database queries and API endpoints must isolate protocols strictly by `tenant_slug`.
- **DSGVO / GDPR PII Sanitization Rules:**
  - All detected PII entities are uniformly replaced with `[REDACTED]` before LLM extraction or persistence:
    - Patient names (e.g., "Herr Schmidt", "Frau Dr. Weber", "Patient: John Doe") -> `[REDACTED]`
    - German social health insurance ID (*Versichertennummer*, 1 uppercase letter followed by 9 digits, e.g. `A123456789`) -> `[REDACTED]`
    - Birthdates and clinical event dates (`DD.MM.YYYY`, `YYYY-MM-DD`, `am DD.MM.`) -> `[REDACTED]`
    - Phone numbers, email addresses, and German/English postal addresses -> `[REDACTED]`
  - Raw unredacted clinical notes are never persisted or transmitted outside the server.
- **FHIR Alignment:**
  - Extracted protocols align with HL7 FHIR R4 `CarePlan` resource concepts:
    - `condition_code`: ICD-10 diagnosis coding (e.g., `M23.2` Tear of meniscus, `I69.3` Stroke hemiparesis).
    - `rehab_phase`: Clinical progression phase (`Acute`, `Subacute`, `Return-to-Sport`, `Maintenance`).
    - `exercises`: Structured interventions with dosage, frequency, sets/reps, and contraindications.
    - `red_flags`: Clinical safety warnings requiring physician notification or immediate cessation.

---

## 4. Next.js App Router Architecture
- **Server Components:**
  - `/` — Landing page and strictly isolated tenant directory (no cross-tenant protocol feed).
  - `/clinics/[tenant]` — Clinic-scoped protocol catalog with phase filtering.
  - `/clinics/[tenant]/protocols/[slug]` — Dynamic SSR/ISR protocol view with FHIR card, exercise breakdown, contraindications, and sanitized source text.
  - `generateMetadata` implemented on `[slug]` for clinical OpenGraph / SEO metadata.
- **Client Components (`'use client'`):**
  - Interactive tab switches, copy-to-clipboard FHIR JSON drawer, and sample note selectors.
- **Server Actions & Cache Invalidation:**
  - `/clinics/[tenant]/ingest` submits via Next.js Server Action invoking the FastAPI parser.
  - Server Action triggers `revalidatePath` so newly parsed protocols immediately populate clinic listings.

---

## 5. Development & Verification Commands

### Backend (`/backend`)
```bash
# Install dependencies with uv
uv sync

# Run tests & LLM evals
uv run pytest tests/ -v

# Start development server
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend (`/frontend`)
```bash
# Install dependencies with bun
bun install

# Run build check
bun run build

# Start development server
bun run dev
```

### Docker Compose
```bash
docker compose up --build
```
