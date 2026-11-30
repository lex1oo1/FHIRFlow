# RehaBridge — Multi-Tenant Clinical Protocol Parser & FHIR Hub

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%3E%3D0.110-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2015.1%20App%20Router-black.svg?logo=next.js)](https://nextjs.org)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-blue.svg?logo=python)](https://python.org)
[![uv](https://img.shields.io/badge/Package_Manager-uv-blueviolet.svg)](https://github.com/astral-sh/uv)
[![bun](https://img.shields.io/badge/Runtime-Bun%201.3-FBF0DF.svg?logo=bun)](https://bun.sh)
[![Google GenAI](https://img.shields.io/badge/AI-Gemini%202.5%20Flash-4285F4.svg?logo=google)](https://ai.google.dev/)
[![FHIR R4](https://img.shields.io/badge/Standard-HL7%20FHIR%20R4%20CarePlan-E02424.svg)](https://hl7.org/fhir/R4/)
[![DSGVO / GDPR](https://img.shields.io/badge/Privacy-DSGVO%20%2F%20GDPR%20Sanitized-10B981.svg)](https://gdpr.eu/)

> Production-grade multi-tenant clinical application that ingests unstructured rehabilitation notes and discharge summaries, deterministically redacts Personally Identifiable Information (PII) for EU DSGVO compliance, extracts structured JSON protocols via Google Gemini 2.5 Flash (or deterministic fallback), and renders SEO-ready SSR/ISR pages in Next.js across multiple clinic tenants.

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Client["Next.js App Router (Frontend — Bun)"]
        A["Landing / Directory (/)"]
        B["Clinic Catalog (/clinics/[tenant])"]
        C["Protocol Detail SSR/ISR (/clinics/[tenant]/protocols/[slug])"]
        D["Ingest Form (/clinics/[tenant]/ingest)"]
        E["Server Action & revalidatePath"]
    end

    subgraph Backend["FastAPI Backend (uv & Python 3.12)"]
        F["POST /api/tenants/{tenant}/protocols/parse"]
        G["services/pii_redactor.py\n(DSGVO Sanitizer: Herr/Frau, DOB, KV-Nr, Phone)"]
        H{"LLM Extraction Mode"}
        I["services/llm_parser.py\n(Google Gemini 2.5 Flash\nresponse_mime_type='application/json')"]
        J["Deterministic Heuristic Fallback\n(MOCK_LLM=true)"]
        K["Database Layer\n(SQLite + SQLAlchemy Async)"]
        L["FHIR R4 CarePlan Generator"]
    end

    D -->|"Submit Note"| E
    E -->|"POST Raw Text"| F
    F --> G
    G -->|"Sanitized [REDACTED] Text"| H
    H -->|"GEMINI_API_KEY Available"| I
    H -->|"Mock / Fallback"| J
    I --> L
    J --> L
    L -->|"CarePlan Resource"| K
    K -->|"Persisted Protocol"| E
    E -->|"Revalidate & Redirect"| C
    B -->|"Read Tenant Protocols"| K
    A -->|"Read All Clinics"| K
```

---

## 2. Core Features & Capabilities

| Feature | Implementation | Medical / Engineering Impact |
| :--- | :--- | :--- |
| **DSGVO / GDPR Redaction** | `services/pii_redactor.py` | Masks German titles (`Herr`, `Frau`, `Dr.`), names, dates of birth, *Versichertennummer* (`A123456789`), phones, emails, and street addresses before any AI call. |
| **Gemini 2.5 Flash Pipeline** | `services/llm_parser.py` | Official `google-genai` SDK using `gemini-2.5-flash` with `response_schema=ProtocolExtractionSchema` and zero-shot clinical system prompts. |
| **Deterministic Fallback** | `services/llm_parser.py` | Built-in heuristic clinical parser enabled when `MOCK_LLM=true` or when no API key is set, guaranteeing zero-setup out-of-the-box operation. |
| **HL7 FHIR Hub** | `schemas.py::build_fhir_care_plan` | Automatically transforms structured extractions into standard-compliant HL7 FHIR R4 `CarePlan` resources with SNOMED-CT exercise interventions and contraindications. |
| **Multi-Tenant Isolation** | `models.py` & `protocols.py` | Strict partitioning by `tenant_slug` (`berlin-reha`, `alpen-klinik`) ensuring data boundaries across clinics. |
| **Next.js App Router Showcase** | Next.js 15, SSR/ISR, Server Actions | Dynamic SEO metadata generation, on-demand cache revalidation (`revalidatePath`), and interactive FHIR drawer. |
| **One-Click Ingest Samples** | `components/IngestForm.tsx` | One-click test notes in German (ACL knee reconstruction) and English (Post-stroke neurological recovery) with full PII sets. |

---

## 3. Tech Stack

- **Backend:** Python 3.12+, **`uv`** package manager, FastAPI, Pydantic v2, SQLAlchemy (async), `aiosqlite`, official `google-genai` SDK, `pytest`, `httpx`.
- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, **`bun`** runtime, Lucide React.
- **Infrastructure:** Multi-stage `Dockerfile` and `docker-compose.yml` (`api` on 8000 using `ghcr.io/astral-sh/uv:python3.12-bookworm-slim`, `web` on 3000 using `oven/bun:1-slim`).

---

## 4. Quickstart Guide

### Option A: Run with Docker Compose (Recommended)

1. Clone and configure environment:
   ```bash
   cp .env.example .env
   # Optionally set GEMINI_API_KEY in .env, or leave empty to use built-in heuristic fallback
   ```

2. Launch services:
   ```bash
   make up
   # or directly:
   docker compose up --build
   ```

3. Open:
   - **Frontend Web UI:** [http://localhost:3000](http://localhost:3000)
   - **FastAPI Interactive Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
   - **API Health Endpoint:** [http://localhost:8000/api/health](http://localhost:8000/api/health)

### Option C: Deploy to Coolify (Production)
Use [docker-compose.coolify.yml](docker-compose.coolify.yml) in Coolify (**New Resource → Git Repository → Docker Compose**, set Compose Location to `/docker-compose.coolify.yml`):
- Attach your public HTTPS domain to the **`web`** service (port `3000`); keep **`api`** private inside the Docker network.
- Configure environment variables in Coolify: `GEMINI_API_KEY` (or `MOCK_LLM=true`), `REVALIDATION_SECRET`, and `ADMIN_API_TOKEN`.

---

### Option B: Local Development with `uv` & `bun`

Start both the FastAPI backend (`127.0.0.1:8000`) and Next.js frontend (`127.0.0.1:3000`) with a single command (loads `.env` if present and stops both cleanly on `Ctrl+C`):
```bash
make dev
# or directly:
./scripts/dev.sh
```

Or run services individually:

#### 1. Backend (`/backend`)
```bash
cd backend

# Sync dependencies using uv
uv sync

# Run tests and PII / LLM eval checks
uv run pytest tests/ -v

# Start development server
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### 2. Frontend (`/frontend`)
```bash
cd frontend

# Install dependencies using bun
bun install

# Verify production build
bun run build

# Start development server
bun run dev
```

---

## 5. Verification & Testing

Run all quality checks (Ruff lint, `ty` + TypeScript type checks, Pytest, Radon complexity, and Next.js build) with one command from the repository root:
```bash
make check
```
Individual targets are also available (`make lint`, `make typecheck`, `make test`, `make test-e2e`, `make complexity`, `make build`, `make help`).

### Full-Stack Browser E2E Suite (Playwright + Chromium)
Runs an isolated FastAPI (`127.0.0.1:8100`) + Next.js (`127.0.0.1:3100`) stack against a fresh temporary SQLite database and verifies every user journey in Chromium:
```bash
make test-e2e
```
E2E spec coverage (`frontend/e2e/`):
- `01-directory-and-isolation.spec.ts`: Clinic directory, zero cross-tenant feed on `/`, HTTP security headers, phase filters, `Subacute` blue badge, and cross-tenant `404` isolation.
- `02-protocol-detail-and-fhir.spec.ts`: Protocol card, Red Flags, exercise table, sanitized source note, FHIR R4 CarePlan drawer, and JSON download validation.
- `03-sse-streaming-ingest.spec.ts`: Client validation (`<15` chars), German & English live 4-stage SSE ingestion, DSGVO Redaction Receipt, address masking, and ISR catalog revalidation.
- `04-sse-compliance-console-realtime.spec.ts`: Multi-tab live SSE synergy (`/admin` updates in real time without reload when a clinic ingests a note) + strict zero-PII DOM assertion.
- `05-docs-and-mermaid-diagrams.spec.ts`: `/docs` 3-level progressive disclosure, all 6 C4/UML Mermaid diagrams rendered as clean SVGs (zero fallback / zero `<script>`), Source/Diagram toggle.
- `06-api-security-and-bff.spec.ts`: `/api/revalidate` secret & path checks, `X-Admin-Token` guard, BFF slug allow-list (`400`) & payload validation (`422`), and `/api/health`.

The backend includes domain-focused test suites (`tests/test_pii_redactor.py`, `tests/test_parser_fhir.py`, `tests/test_api_protocols.py`, `tests/test_sse_ingest.py`, `tests/test_sse_compliance.py`):
```bash
cd backend && uv run pytest -v
```
Verified test coverage:
- `test_pii_redaction_german`: Validates masking of German honorifics, names, KV insurance numbers, and Berlin addresses.
- `test_pii_redaction_english`: Validates masking of English names, addresses, partial dates, phone numbers, and emails.
- `test_pii_inspection_metrics`: Confirms audit counts for sanitized entity categories.
- `test_heuristic_schema_extraction` & `test_fhir_care_plan_builder`: Verifies Pydantic v2 validation and HL7 FHIR R4 `CarePlan` serialization.
- `test_api_health`: Confirms service health and mock configuration.
- `test_api_list_tenants`: Verifies multi-tenant directory seeding (`berlin-reha`, `alpen-klinik`).
- `test_api_list_protocols_with_phase_filter`: Tests tenant protocol isolation and `?phase=` filtering.
- `test_api_parse_and_create_protocol`: End-to-end test of ingestion, PII redaction, extraction, and database persistence.
- `test_api_tenant_isolation_and_min_length`: Confirms cross-tenant protocol isolation (404 across clinics) and `min_length=15` input validation.
- `test_e2e_sse_stream_ingest_redaction_persistence_and_isolation`: End-to-end SSE ingestion verifying 4 streaming stages, DSGVO redaction receipt, DB persistence, compliance telemetry publication, and cross-tenant 404 isolation.
- `test_e2e_sse_stream_english_address_and_phase_catalog`: End-to-end English SSE ingestion verifying address redaction and phase-filtered clinic catalog visibility.
- `test_sse_stream_rejects_unknown_tenant_and_short_input`: Confirms 404/422 validation before opening SSE stream.
- `test_e2e_ingest_to_compliance_audit_and_tenant_isolation`: End-to-end test verifying zero-PII compliance audit publication and strict cross-tenant isolation.
- `test_e2e_sse_compliance_stream_snapshot_and_live_event`: End-to-end HTTP SSE test verifying `snapshot` hydration and live `audit` streaming with zero PII leakage.
- `test_e2e_compliance_admin_token_guard`: Verifies `X-Admin-Token` authentication (`401`/`200`) on `/recent` and `/stream`.
- `test_live_gemini_extraction_eval`: Live Gemini 2.5 Flash eval (automatically skipped if `GEMINI_API_KEY` is not present).

---

## 6. Seed Data & Endpoints

### Default Seed Tenants
- `berlin-reha`: **Berlin Reha-Zentrum Mitte** (Specialty: Orthopedics & Sports Medicine)
  - Pre-seeded: *ACL Reconstruction Post-Op Protocol (VKB-Ruptur)* (ICD-10 `M23.2`)
  - Pre-seeded: *Rotatorenmanschetten-Rekonstruktion Post-OP Phase I* (ICD-10 `M75.1`)
- `alpen-klinik`: **Alpen Reha-Klinik Bad Tölz** (Specialty: Neurology & Complex Musculoskeletal)
  - Pre-seeded: *Post-Stroke Hemiparesis Motor Recovery Protocol* (ICD-10 `I69.3`)

### API Route Overview
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health status, database check, and mock status |
| `GET` | `/api/tenants` | List all clinic tenants with protocol counts |
| `GET` | `/api/tenants/{tenant}` | Get single clinic details |
| `GET` | `/api/tenants/{tenant}/protocols` | List protocols for a clinic (supports `?phase=`) |
| `GET` | `/api/tenants/{tenant}/protocols/{slug}` | Get single protocol with full FHIR `CarePlan` |
| `POST` | `/api/tenants/{tenant}/protocols/parse` | Anonymize PII, parse via Gemini 2.5 Flash, save protocol & emit zero-PII audit event |
| `POST` | `/api/tenants/{tenant}/protocols/parse/stream` | Stream live SSE ingestion stages (`redacted`, `extracting`, `fhir_mapped`, `complete`) & emit zero-PII audit event |
| `POST` | `/api/clinics/{tenant}/ingest-stream` | Next.js BFF SSE proxy for streaming clinical note ingestion |
| `GET` | `/api/admin/compliance/recent` | Fetch recent zero-PII DSGVO compliance audit events & KPIs |
| `GET` | `/api/admin/compliance/stream` | Stream live zero-PII compliance telemetry via Server-Sent Events |
| `GET` | `/api/admin/compliance-stream` | Next.js BFF SSE proxy for the `/admin` compliance console |
| `POST` | `/api/revalidate` | On-demand cache revalidation route handler |
