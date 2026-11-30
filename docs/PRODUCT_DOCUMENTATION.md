# RehaBridge — Product, Domain & Engineering Documentation

> **How to read this document (Progressive Disclosure Format):**
> This documentation is structured into **three depth levels** aligned with **Domain-Driven Design (DDD)** and the **C4 (Levels 1–4) + UML** modeling approach:
> - **Level 1 (Visible below):** Executive, clinical, and product overview — *what* RehaBridge does, *why* it exists, its **Ubiquitous Language**, and its **Bounded Contexts** (C4 Level 1: System Context).
> - **Level 2 (Click to expand):** Full functional specification, user journeys, product trade-offs, domain invariants, **C4 Level 2 (Containers)**, and **UML Sequence Diagram** (streaming SSE ingestion + live `/admin` compliance telemetry).
> - **Level 3 (Click to expand):** Exhaustive **Developer & Engineering Reference** — **C4 Level 3 (Components)**, **C4 Level 4 (Code: UML Class & ER Diagrams)**, API contracts, PII regex pipeline, Gemini + heuristic fallback rules, HL7 FHIR R4 mapping, security hardening, and quality gates.

---

# Level 1 — Product Overview & Ubiquitous Language

## 1.1 What RehaBridge Does & Why It Exists

Rehabilitation clinics receive dense, unstructured clinical documents every day: post-operative surgical discharge letters (*Entlassungsberichte*), neurological progress notes, and handwritten or dictated physical therapy orders. Turning those free-text notes into actionable, standardized therapy plans creates three recurring operational problems:

1. **Manual clinical overhead:** Therapists spend significant time extracting diagnosis codes (ICD-10), recovery phases, exercise dosages, contraindications, and emergency red flags from unstructured prose.
2. **EU DSGVO / German privacy barrier to AI:** Clinics cannot paste raw patient letters containing names, birthdates, addresses, or German health insurance IDs (*Versichertennummer*) directly into external cloud LLMs without violating EU GDPR (DSGVO Art. 9) and German medical secrecy (§ 203 StGB).
3. **Lack of interoperability & clinic isolation:** Clinical plans remain trapped in PDFs or clinic-specific text formats instead of structured **HL7 FHIR R4** resources, while multi-clinic platforms must guarantee strict tenant partitioning (*Mandantentrennung*) so one clinic's protocols never bleed into another's workspace.

**RehaBridge** solves all three in a single workflow:
- **Sanitizes PII deterministically** on the server *before* any external AI call or database write.
- **Extracts structured clinical protocols** via Google Gemini 2.5 Flash (with an automatic, zero-downtime deterministic clinical fallback when offline or in mock mode).
- **Maps every protocol to HL7 FHIR R4 `CarePlan` JSON** with SNOMED-CT terminology for downstream EHR integration.
- **Delivers strictly tenant-isolated clinic portals** built with Next.js App Router (SSR/ISR) and instant cache revalidation.

## 1.2 Core Capabilities at a Glance

| Capability | User Value | Key Guarantee |
| :--- | :--- | :--- |
| **Multi-Tenant Clinic Directory** | Clear entry point for each independent rehabilitation clinic. | Strict *Mandantentrennung*: no cross-clinic protocol feeds or shared queries. |
| **Isolated Clinic Catalog & Phase Filters** | Therapists browse protocols scoped strictly to their clinic and filter by clinical phase (`Acute`, `Subacute`, `Return-to-Sport`, `Maintenance`). | Database- and route-level tenant scoping (`tenant_slug`). |
| **Pre-LLM DSGVO PII Sanitization (Live SSE)** | Clinicians paste raw German or English clinical notes and watch an immediate DSGVO Redaction Receipt stream live before AI extraction. | Deterministic regex scrubbing strips PII into `[REDACTED]` over a `POST` SSE stream (never query params) before LLM calls or storage. |
| **Structured Clinical Extraction** | Converts free text into ICD-10 code, rehab phase, duration, exercise table (dosage + contraindications), and red-flag warnings. | Gemini 2.5 Flash JSON-schema extraction with seamless rule-based fallback. |
| **HL7 FHIR R4 `CarePlan` Export** | Enables immediate interoperability with hospital EHRs and therapy software. | One-click inspect, copy, and `.json` download with SNOMED-CT coding. |
| **Instant Portal Publication** | Newly parsed protocols appear in the clinic catalog immediately. | Next.js Server Actions trigger targeted on-demand ISR cache revalidation. |
| **Zero-PII Compliance Console (`/admin`)** | Platform operators monitor DSGVO Art. 32 PII-scrubbing proof, LLM vs. fallback usage, and pipeline latency live across clinics. | Streams **only** aggregate counts & metadata via SSE — zero patient data or clinical text ever crosses tenant boundaries. |

## 1.3 Ubiquitous Language (DDD Glossary)

All stakeholders — clinicians, product managers, compliance officers, and engineers — use these exact terms consistently across UI labels, API routes, database models, and tests:

| Term | Domain Definition | Codebase Anchor |
| :--- | :--- | :--- |
| **Clinic Tenant** (`Tenant`) | An independent rehabilitation institution (e.g., *Berlin Reha-Zentrum Mitte*, *Alpen Reha-Klinik Bad Tölz*) acting as its own DSGVO Data Controller. Identified by a unique `tenant_slug`. | `Tenant`, `/clinics/[tenant]` |
| **Mandantentrennung** (Tenant Isolation) | The strict architectural and legal boundary ensuring protocols belonging to one `Clinic Tenant` cannot be queried, listed, or resolved under another tenant's scope. | `CurrentTenant`, `UniqueConstraint(tenant_slug, slug)` |
| **Raw Clinical Note** | Unstructured medical text (discharge summary, progress report, therapy order) submitted during ingestion. **Transient only** — never persisted or transmitted raw. | `ParseProtocolRequest.raw_text` |
| **PII-Sanitized Note** | The clinical note after deterministic DSGVO redaction replaces detected personal identifiers with `[REDACTED]`. Safe to send to the extraction engine and store for auditability. | `Protocol.raw_anonymized_text`, `anonymize_clinical_text()` |
| **Clinical Protocol** (`Protocol`) | The core domain aggregate: a structured, tenant-scoped rehabilitation plan extracted from a sanitized note, containing diagnosis coding, phase, duration, interventions, and safety warnings. | `Protocol`, `ProtocolResponse` |
| **Condition Code** | Primary ICD-10 diagnosis identifier classifying the underlying pathology (e.g., `M23.2` ACL/meniscus tear, `I69.3` post-stroke hemiparesis, `M75.1` rotator cuff tear). | `Protocol.condition_code` |
| **Rehab Phase** | One of four canonical stages of rehabilitation progression: `Acute`, `Subacute`, `Return-to-Sport`, or `Maintenance`. | `Protocol.rehab_phase` |
| **Exercise Intervention** | A structured physical therapy activity prescribing *what* to do (`name`), *how often* (`frequency`), *how much* (`sets_reps`), and *what to avoid* (`contraindications`). | `ExerciseSchema`, `ExerciseTable` |
| **Clinical Red Flag** | A high-severity safety warning (e.g., DVT signs, fever > 38.5°C, FAST stroke symptoms) requiring immediate therapy cessation or physician notification. | `Protocol.red_flags`, `RedFlagsAlert` |
| **FHIR CarePlan** | An HL7 FHIR R4 `CarePlan` JSON representation of a `Clinical Protocol` using SNOMED-CT activity and category codes for EHR interoperability. | `build_fhir_care_plan()`, `FhirDrawer` |
| **Heuristic Fallback** | The deterministic German/English clinical rule engine that takes over automatically when `MOCK_LLM=true`, no API key is configured, or the Gemini API fails. | `extract_fallback_heuristic()` |

## 1.4 Bounded Contexts (Strategic DDD)

RehaBridge is organized around **five cohesive Bounded Contexts**:

1. **Clinic Tenancy Context:** Manages clinic identities (`Tenant`), specialties, tenant existence validation, and strict partition boundaries (`tenant_slug`).
2. **Privacy & PII Sanitization Context:** Owns deterministic German/English PII detection, `[REDACTED]` masking, and entity audit counting (`inspect_pii_entities`) prior to any external processing.
3. **Clinical Extraction Context:** Translates sanitized prose into structured rehabilitation protocols using either Google Gemini 2.5 Flash (structured JSON output) or the deterministic clinical heuristic rule engine, streamed live over `POST` SSE.
4. **FHIR Interoperability & Portal Delivery Context:** Projects stored protocols into HL7 FHIR R4 `CarePlan` resources and serves SEO-ready, tenant-scoped clinic catalogs and protocol views via Next.js SSR/ISR.
5. **Zero-PII Compliance Telemetry Context:** Publishes strictly aggregate, `extra="forbid"` operational audit metrics (`ComplianceAuditEvent`) to an async pub/sub event bus powering the live `/admin` DSGVO Art. 32 compliance console via SSE.

## 1.5 System Context (C4 — Level 1)

```mermaid
flowchart LR
    Clinician["Clinician / Physical Therapist\n(Submits notes via SSE, reviews protocols & red flags)"]
    ComplianceAdmin["Compliance Officer / Platform Admin\n(Monitors live zero-PII DSGVO telemetry on /admin)"]
    EHR["Downstream EHR / Clinical System\n(Consumes HL7 FHIR R4 CarePlan JSON)"]
    Gemini["Google Gemini 2.5 Flash API\n(External LLM — receives ONLY PII-sanitized text)"]

    RehaBridge["RehaBridge Platform\n(Multi-Tenant Clinical Protocol Parser & FHIR Hub)"]

    Clinician -->|"Browses isolated clinic catalog,\nstreams clinical notes (HTTPS / POST SSE)"| RehaBridge
    ComplianceAdmin -->|"Subscribes to zero-PII telemetry\n(/admin EventSource SSE)"| RehaBridge
    RehaBridge -->|"Sends [REDACTED] sanitized text,\nreceives structured JSON"| Gemini
    RehaBridge -->|"Exports FHIR R4 CarePlan JSON\n(Copy / Download)"| EHR
```

---

<details>
<summary><strong>Level 2 — Product Specification, User Journeys, DDD Invariants &amp; C4 Container View (Click to expand)</strong></summary>

## 2.1 Feature Catalog & Product Rationale (*What & Why*)

### Feature 1: Multi-Tenant Clinic Directory (`/`)
- **What it does:** Displays the RehaBridge landing hero and a directory of all registered rehabilitation clinics (`Tenant`) with each clinic's specialty, description, protocol count, and direct links to **Parse Note** and **View Isolated Catalog**.
- **Why designed this way:** Earlier iterations could easily tempt teams to place a "Recently Parsed Protocols Across All Clinics" feed on `/`. RehaBridge **intentionally prohibits cross-tenant protocol feeds** to uphold DSGVO *Mandantentrennung* (Art. 28 / Art. 32) and prevent indirect cross-clinic disclosure of clinical cases. Each clinic's protocols are only accessible inside its own `/clinics/[tenant]` boundary.

### Feature 2: Isolated Clinic Protocol Catalog & Phase Filtering (`/clinics/[tenant]`)
- **What it does:** Renders a single clinic's protocol library with:
  - Clinic metadata header and direct **Ingest Clinical Protocol** action.
  - Phase filter tabs: **All Phases**, **Acute**, **Subacute**, **Return-to-Sport**, and **Maintenance** (synced via URL query `?phase=...` for shareable, bookmarkable views).
  - Protocol cards displaying ICD-10 badge, color-coded phase badge (`Acute` = rose, `Subacute` = blue, `Return-to-Sport` = emerald, `Maintenance` = amber), duration in weeks, exercise count, and a highlighted preview of the primary clinical **Red Flag**.
- **Why designed this way:** Physical therapists triage workloads by recovery stage (e.g., acute post-op restrictions differ dramatically from return-to-sport loading). Surfacing the first Red Flag directly on catalog cards makes critical safety constraints visible before a session starts.

### Feature 3: Clinical Note Ingestion & DSGVO Pre-LLM Sanitization (`/clinics/[tenant]/ingest`)
- **What it does:** Provides a clinical note submission workspace scoped to the active clinic:
  - **One-Click Test Samples:** Pre-built German (ACL reconstruction / *VKB-Ruptur*) and English (Post-stroke MCA hemiparesis) discharge summaries loaded with realistic PII (honorifics, names, *Versichertennummer*, birthdates, German & English street addresses, phone numbers, emails) so evaluators can immediately verify end-to-end redaction and extraction.
  - **Live Character Validation:** Requires at least **15 characters** (enforced consistently in the browser form, Next.js Server Action, and FastAPI Pydantic schema) to prevent empty or noisy LLM calls.
  - **Live SSE Streaming Pipeline & Redaction Receipt:** Submitting opens a `POST` Server-Sent Events stream through the Next.js BFF proxy (`/api/clinics/[tenant]/ingest-stream` → FastAPI `POST /api/tenants/{tenant_slug}/protocols/parse/stream`), streaming four real-time stages:
    1. `redacted` — Immediate **DSGVO PII Redaction Receipt** (`pii_audit` counts per entity category + `[REDACTED]` preview) *before* extraction starts.
    2. `extracting` — Announces the active engine (`gemini-2.5-flash` or `heuristic-fallback`).
    3. `fhir_mapped` — Reports extracted ICD-10 code, rehab phase, exercise count, and red-flag count.
    4. `complete` — Delivers the persisted `ProtocolResponse` + latency (`latency_ms`) and triggers on-demand ISR cache revalidation (`revalidateProtocolCachesAction`).
- **Why designed this way:**
  - **Privacy by Design (DSGVO Art. 25):** Redaction happens deterministically on the backend *before* calling Gemini and *before* writing to SQLite — and raw notes are sent exclusively in a `POST` JSON body (never in `GET EventSource` URL query parameters that get logged by reverse proxies).
  - **Resilience by Design:** Clinics cannot tolerate ingestion downtime when an external LLM API key is missing, rate-limited, or unreachable. The deterministic heuristic fallback guarantees 100% availability and predictable behavior in offline/demo/CI environments.

### Feature 4: Structured Clinical Protocol Detail Page (`/clinics/[tenant]/protocols/[slug]`)
- **What it does:** Presents a single clinical protocol as a clean, printable/shareable SSR/ISR clinical card:
  1. **Header & Badges:** ICD-10 diagnosis badge, Rehab Phase badge, Duration badge, `DSGVO Sanitized` indicator, clinic name, and parse date.
  2. **Clinical Safety Warnings & Red Flags Banner (`RedFlagsAlert`):** Prominent crimson alert box listing every danger sign requiring immediate pause or physician escalation.
  3. **Structured Physical Therapy Interventions Table (`ExerciseTable`):** Numbered list of exercises showing name, dosage (`sets_reps`), frequency, and highlighted amber contraindication callouts.
  4. **Interactive HL7 FHIR R4 Drawer (`FhirDrawer`):** Expandable JSON viewer with one-click copy and `.json` file download.
  5. **PII-Sanitized Source Note Panel:** Transparent side-by-side audit view showing the exact `[REDACTED]` text that was sent to Gemini and persisted.
  6. **Dynamic Clinical SEO / OpenGraph Metadata (`generateMetadata`):** Generates title and summary metadata per protocol (`<Title> (<ICD-10>) — RehaBridge`).
- **Why designed this way:** Clinical AI must never be an opaque black box. Showing the sanitized source note directly beneath the structured protocol allows therapists to verify that no exercise dosage or contraindication was hallucinated or dropped, while confirming to compliance reviewers that PII was stripped pre-LLM.

### Feature 5: HL7 FHIR R4 `CarePlan` Interoperability (`FhirDrawer`)
- **What it does:** Serializes every protocol dynamically into a standards-aligned HL7 FHIR R4 `CarePlan` resource featuring SNOMED-CT category (`734163000` — *Rehabilitation care plan*) and activity (`229164007` — *Rehabilitation exercise*) codes, ICD-10 `Condition` reference, duration period, exercise dosage/contraindication descriptions, and Red Flags in `note`.
- **Why designed this way:** Generating the FHIR projection deterministically from structured domain fields ensures the FHIR payload is always in sync with the displayed clinical UI without storing redundant JSON blobs.

### Feature 6: On-Demand Cache Revalidation
- **What it does:** After ingestion, the Server Action immediately invalidates Next.js ISR caches for `/`, `/clinics/[tenant]`, `/clinics/[tenant]/protocols/[slug]`, and the `protocols-[tenant]` tag. A secured webhook endpoint (`POST /api/revalidate`) also allows external systems to trigger targeted path or tag invalidation.
- **Why designed this way:** Combines fast SSR/ISR page loads (`revalidate: 60s` for lists, `300s` for protocol pages) with zero-lag updates whenever clinicians publish a new protocol.

### Feature 7: Zero-PII Cross-Tenant Compliance & Pipeline Console (`/admin`)
- **What it does:** Provides a real-time operations dashboard connected via `EventSource` to `/api/admin/compliance-stream` (proxied by Next.js BFF to FastAPI `GET /api/admin/compliance/stream`):
  - Hydrates immediately on connect with a `snapshot` frame (last 50 events + aggregate KPIs) and receives live `audit` frames whenever any clinic ingests a note.
  - Displays live KPIs (Total Ingestions, PII Entities Scrubbed, Gemini vs. Heuristic Split, Avg Latency & Red-Flag Count), clinic filters, and a live Zero-PII Audit Log.
- **Why designed this way:** Under DSGVO Art. 9 / Art. 28 / § 203 StGB, platform admins must **never** view patient clinical narratives across clinic tenants. `ComplianceAuditEvent` enforces `extra="forbid"` and carries strictly numeric/operational telemetry (`pii_entities_redacted`, `parser_engine`, `exercise_count`, `red_flag_count`, `latency_ms`), turning compliance into an auditable Art. 32 control without violating *Mandantentrennung*.

---

## 2.2 Tactical DDD Model & Domain Invariants

### Aggregates & Value Objects
- **`Clinic Tenant` (Aggregate Root):** Owns its identity (`slug`), clinical profile (`name`, `specialty`, `description`), and the partition boundary for all child `Clinical Protocol` records.
- **`Clinical Protocol` (Aggregate Root within Tenant Partition):** Owned exclusively by one `tenant_slug`, uniquely addressable by `(tenant_slug, slug)`. Composes immutable Value Objects:
  - `ICD-10 Condition Code`
  - `Rehab Phase` (`Acute` | `Subacute` | `Return-to-Sport` | `Maintenance`)
  - `Exercise Intervention[]` (`name`, `frequency`, `sets_reps`, `contraindications`)
  - `Clinical Red Flag[]`
  - `FHIR CarePlan` (read-model projection)

### Non-Negotiable Domain Invariants
1. **No Unsanitized Persistence or Egress:** Raw clinical text MUST pass through `anonymize_clinical_text()` before LLM invocation and before database persistence.
2. **Strict Tenant Ownership:** Every protocol belongs to an existing `Tenant`; querying a protocol slug under a different `tenant_slug` MUST return `404 Not Found`.
3. **Tenant-Scoped Slug Uniqueness:** Protocol slugs are unique within a clinic (`UNIQUE(tenant_slug, slug)`), with deterministic collision suffixes (`-1`, `-2`, …), while two different clinics may independently own the same slug.
4. **Canonical Rehab Phases:** Extraction targets exactly four phases (`Acute`, `Subacute`, `Return-to-Sport`, `Maintenance`) matching the catalog filter vocabulary.
5. **Minimum Clinical Signal:** Raw notes shorter than 15 characters are rejected across UI, Server Action, and API (`422 Unprocessable Entity`).
6. **Graceful Extraction Fallback:** Failure or absence of the external LLM MUST NOT block ingestion; the deterministic heuristic parser produces a valid `ProtocolExtractionSchema`.
7. **Fail-Closed Cache Control:** External cache invalidation (`POST /api/revalidate`) MUST reject requests when `REVALIDATION_SECRET` is unconfigured (`503`) or invalid (`401`).

---

## 2.3 Container Architecture (C4 — Level 2)

```mermaid
flowchart TD
    User["Clinician Browser"]
    Admin["Compliance Officer Browser"]

    subgraph Frontend["Next.js 15 App Router Container (Bun, Port 3000)"]
        SSR["SSR / ISR Pages\n(/, /clinics/[tenant], /protocols/[slug], /docs)"]
        AdminUI["Compliance Console UI\n(/admin — EventSource Client)"]
        IngestBFF["Ingest SSE BFF Proxy\n(POST /api/clinics/[tenant]/ingest-stream)"]
        AdminBFF["Compliance SSE BFF Proxy\n(GET /api/admin/compliance-stream)"]
        Action["Server Actions\n(revalidateProtocolCachesAction, ingestProtocolAction)"]
        RevalAPI["Route Handler\n(POST /api/revalidate)"]
    end

    subgraph Backend["FastAPI Backend Container (Python 3.12 + uv, Port 8000)"]
        API["Protocols REST & SSE Router\n(/api/tenants, /parse, /parse/stream)"]
        ComplianceAPI["Compliance Telemetry Router\n(/api/admin/compliance/recent & /stream)"]
        ComplianceBus["In-Memory Pub/Sub Bus\n(ComplianceEventBus, max 50 events)"]
        Redactor["DSGVO PII Sanitizer\n(pii_redactor.py)"]
        Parser["Extraction Service\n(llm_parser.py)"]
        FhirMapper["FHIR R4 CarePlan Builder\n(schemas.py)"]
    end

    DB[("SQLite Async DB\n(/app/data/rehabridge.db)")]
    Gemini["Google Gemini 2.5 Flash API\n(External HTTPS)"]

    User -->|"HTTPS Page Requests"| SSR
    User -->|"POST Raw Note (SSE Stream)"| IngestBFF
    User -->|"Post-Stream Cache Invalidation"| Action
    Admin -->|"GET EventSource (/admin)"| AdminUI
    AdminUI -->|"SSE Subscription"| AdminBFF

    SSR -->|"GET /api/tenants/... (INTERNAL_API_URL)"| API
    IngestBFF -->|"POST /parse/stream (SSE)"| API
    AdminBFF -->|"GET /api/admin/compliance/stream + X-Admin-Token"| ComplianceAPI
    Action -.->|"revalidatePath & revalidateTag"| SSR
    RevalAPI -.->|"Secret-Protected Revalidation"| SSR

    API --> Redactor
    Redactor -->|"Sanitized [REDACTED] Text + pii_audit"| Parser
    Parser -->|"JSON Schema Request (when API key set)"| Gemini
    API --> FhirMapper
    API -->|"SQLAlchemy 2.0 Async ORM"| DB
    API -->|"Publish Zero-PII ComplianceAuditEvent"| ComplianceBus
    ComplianceBus -->|"Broadcast live audit frames"| ComplianceAPI
```

---

## 2.4 End-to-End Streaming Ingestion & Live Compliance Sequence (UML Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor Clinician
    actor Admin as Compliance Officer (/admin)
    participant UI as IngestForm (Client)
    participant BFF as Next.js BFF (/ingest-stream & /compliance-stream)
    participant API as FastAPI Router (protocols.py)
    participant PII as PII Redactor (pii_redactor.py)
    participant LLM as Parser (llm_parser.py)
    participant Gemini as Gemini 2.5 Flash API
    participant DB as SQLite (AsyncSession)
    participant Bus as ComplianceEventBus + compliance.py

    Admin->>BFF: GET /api/admin/compliance-stream (EventSource)
    BFF->>Bus: GET /api/admin/compliance/stream (X-Admin-Token)
    Bus-->>Admin: event: snapshot (summary + recent zero-PII events)

    Clinician->>UI: Paste clinical note (or pick sample) & submit
    UI->>UI: Validate length >= 15 chars
    UI->>BFF: POST /api/clinics/{tenant}/ingest-stream (JSON body)
    BFF->>API: POST /api/tenants/{tenant}/protocols/parse/stream
    API->>DB: CurrentTenant DI resolves Tenant (404 if missing)
    API->>PII: inspect_pii_entities() + anonymize_clinical_text()
    PII-->>API: pii_audit counts + sanitized_text ([REDACTED])
    API-->>UI: event: stage (redacted — DSGVO Redaction Receipt)
    API-->>UI: event: stage (extracting — gemini-2.5-flash or heuristic-fallback)
    API->>LLM: parse_clinical_protocol(sanitized_text)
    alt GEMINI_API_KEY configured & MOCK_LLM=false
        LLM->>Gemini: generate_content(gemini-2.5-flash, response_schema)
        alt Valid JSON returned
            Gemini-->>LLM: Structured JSON payload
        else API error or empty response
            LLM->>LLM: extract_fallback_heuristic(sanitized_text)
        end
    else MOCK_LLM=true or no key
        LLM->>LLM: extract_fallback_heuristic(sanitized_text)
    end
    LLM-->>API: ProtocolExtractionSchema
    API-->>UI: event: stage (fhir_mapped — ICD-10, phase, counts)
    API->>DB: Resolve unique slug & persist Protocol (sanitized only)
    DB-->>API: Persisted Protocol
    API->>Bus: publish(ComplianceAuditEvent — zero PII, counts & latency)
    Bus-->>Admin: event: audit (live KPI + audit row update without reload)
    API-->>UI: event: complete (ProtocolResponse + FHIR CarePlan + latency_ms)
    UI->>BFF: revalidateProtocolCachesAction(tenant, slug)
    UI->>Clinician: Navigate to /clinics/{tenant}/protocols/{slug}
```

</details>

---

<details>
<summary><strong>Level 3 — Developer &amp; Engineering Reference (C4 Components, UML Class/ER, APIs, Rules &amp; Security) (Click to expand)</strong></summary>

## 3.1 Component Architecture (C4 — Level 3)

```mermaid
flowchart LR
    subgraph NextApp["frontend/src (Next.js 15 App Router)"]
        Pages["App Pages\npage.tsx, clinics/[tenant]/page.tsx,\ningest/page.tsx, protocols/[slug]/page.tsx,\nadmin/page.tsx, docs/page.tsx"]
        Components["UI Components\nNavbar, Badges, ExerciseTable, FhirDrawer,\nIngestForm, ComplianceConsole,\nMarkdownRenderer, MermaidDiagram"]
        LibApi["Data, SSE & Actions\nlib/api.ts, lib/actions.ts, lib/sse.ts,\nlib/markdown.ts, types/protocol.ts, types/compliance.ts"]
        BffRoutes["API & SSE BFF Routes\napp/api/clinics/[tenant]/ingest-stream/route.ts,\napp/api/admin/compliance-stream/route.ts,\napp/api/revalidate/route.ts"]
    end

    subgraph FastAPIApp["backend/app (FastAPI + SQLAlchemy 2.0)"]
        Main["main.py\n(FastAPI lifespan, CORS,\nseed_data, /api/health)"]
        Router["routers/protocols.py\n(DbSession, CurrentTenant,\nREST + /parse/stream SSE)"]
        ComplianceRouter["routers/compliance.py\n(AdminGuard, /recent,\n/stream SSE + heartbeats)"]
        ComplianceBus["services/compliance_events.py\n(ComplianceEventBus ring buffer,\nComplianceAuditEvent, ComplianceSummary)"]
        SseSvc["services/sse.py\n(SSE_HEADERS, SSE_HEARTBEAT,\nformat_sse)"]
        Schemas["schemas.py\n(Pydantic v2 models,\nbuild_fhir_care_plan)"]
        RedactorSvc["services/pii_redactor.py\n(7 regex sanitizers,\ninspect_pii_entities)"]
        ParserSvc["services/llm_parser.py\n(Gemini SDK client,\ndeclarative heuristic rules)"]
        Models["models.py + database.py\n(DeclarativeBase, Mapped,\nTenant, Protocol, AsyncSession)"]
        Config["config.py\n(pydantic-settings Settings)"]
    end

    Pages --> Components
    Pages --> LibApi
    Components --> LibApi
    Components --> BffRoutes
    LibApi --> Router
    BffRoutes --> Router
    BffRoutes --> ComplianceRouter
    Main --> Router
    Main --> ComplianceRouter
    Main --> Models
    Main --> Config
    Router --> Schemas
    Router --> RedactorSvc
    Router --> ParserSvc
    Router --> Models
    Router --> SseSvc
    Router --> ComplianceBus
    ComplianceRouter --> ComplianceBus
    ComplianceRouter --> SseSvc
    ComplianceRouter --> Config
    ParserSvc --> Schemas
    ParserSvc --> Config
```

---

## 3.2 Code-Level Domain, Telemetry & Persistence Models (C4 — Level 4: UML Class & ER)

### UML Class Diagram (ORM Models, Schemas & Compliance Event Bus)

```mermaid
classDiagram
    class Tenant {
        +int id
        +str slug
        +str name
        +str specialty
        +str description
        +datetime created_at
        +list~Protocol~ protocols
    }

    class Protocol {
        +int id
        +str tenant_slug
        +str slug
        +str title
        +str condition_code
        +str rehab_phase
        +int duration_weeks
        -str _exercises
        -str _red_flags
        +str raw_anonymized_text
        +datetime created_at
        +exercises() list~dict~
        +red_flags() list~str~
    }

    class ExerciseSchema {
        +str name
        +str frequency
        +str sets_reps
        +Optional~str~ contraindications
    }

    class ProtocolExtractionSchema {
        +str title
        +str condition_code
        +str rehab_phase
        +int duration_weeks
        +list~ExerciseSchema~ exercises
        +list~str~ red_flags
    }

    class ProtocolResponse {
        +int id
        +str tenant_slug
        +str slug
        +str title
        +str condition_code
        +str rehab_phase
        +int duration_weeks
        +list~ExerciseSchema~ exercises
        +list~str~ red_flags
        +str raw_anonymized_text
        +datetime created_at
        +dict fhir_care_plan
    }

    class ComplianceAuditEvent {
        +str event_id
        +datetime timestamp
        +str tenant_slug
        +str parser_engine
        +dict pii_entities_redacted
        +int total_pii_redacted
        +int exercise_count
        +int red_flag_count
        +int latency_ms
        +str status
    }

    class ComplianceSummary {
        +int total_ingestions
        +int total_pii_redacted
        +int gemini_count
        +int heuristic_count
        +int avg_latency_ms
        +int total_red_flags
        +dict by_tenant
    }

    class ComplianceEventBus {
        -deque _history
        -set _subscribers
        +publish(event) None
        +recent(limit) list~ComplianceAuditEvent~
        +summary() ComplianceSummary
        +subscribe(heartbeat_seconds) AsyncGenerator
    }

    Tenant "1" --> "0..*" Protocol : owns (cascade delete)
    Protocol ..> ProtocolResponse : projected via _to_protocol_response()
    ProtocolExtractionSchema "1" *-- "0..*" ExerciseSchema
    ProtocolResponse "1" *-- "0..*" ExerciseSchema
    ComplianceEventBus "1" o-- "0..50" ComplianceAuditEvent : buffers & broadcasts
    ComplianceEventBus ..> ComplianceSummary : aggregates KPIs
```

### Database ER Diagram (`backend/app/models.py`)

```mermaid
erDiagram
    TENANTS {
        int id PK
        varchar slug UK "varchar(64), NOT NULL, indexed"
        varchar name "varchar(128), NOT NULL"
        varchar specialty "varchar(128), NOT NULL"
        text description "default empty"
        datetime created_at "UTC"
    }

    PROTOCOLS {
        int id PK
        varchar tenant_slug FK "varchar(64), NOT NULL, UQ with slug"
        varchar slug "varchar(128), NOT NULL, UQ with tenant_slug"
        varchar title "varchar(256), NOT NULL"
        varchar condition_code "varchar(32), NOT NULL, default M23.2"
        varchar rehab_phase "varchar(64), NOT NULL, default Acute"
        int duration_weeks "NOT NULL, default 6"
        text exercises "JSON list, default []"
        text red_flags "JSON list, default []"
        text raw_anonymized_text "NOT NULL, default empty"
        datetime created_at "UTC"
    }

    TENANTS ||--o{ PROTOCOLS : "tenant_slug -> slug"
```

- **Database Engine:** SQLAlchemy 2.0 Async (`DeclarativeBase`, `Mapped[...]`, `mapped_column(...)`) with `aiosqlite`.
- **Constraint Enforcement:** `UniqueConstraint("tenant_slug", "slug", name="uq_protocol_tenant_slug")` enforces tenant-scoped slug uniqueness at the database level.
- **Directory Initialization:** `backend/app/database.py` automatically creates missing parent directories for file-backed SQLite URLs.
- **Docker Persistence:** `docker-compose.yml` mounts volume `backend-db:/app/data` and sets `DATABASE_URL=sqlite+aiosqlite:////app/data/rehabridge.db` so data survives container recreation.
- **Seed Data:** On startup (`lifespan` in `backend/app/main.py`), idempotently seeds two tenants (`berlin-reha`, `alpen-klinik`) and three sanitized protocols (`acl-reconstruction-post-op`, `rotator-cuff-repair-post-op`, `post-stroke-hemiparesis-motor-recovery`).

---

## 3.3 REST API & Next.js Route Contracts

### FastAPI Backend (`http://localhost:8000` / internal `http://api:8000`)

| Method & Route | Dependencies / Validation | Success | Error Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/health` | — | `200 OK` | — | Returns `{ status, service, mock_llm, database, gemini_configured }`. |
| `GET /api/tenants` | `DbSession` | `200 OK` (`list[TenantResponse]`) | — | Single `GROUP BY` query attaches `protocol_count` per tenant (no N+1). |
| `GET /api/tenants/{tenant_slug}` | `CurrentTenant`, `DbSession` | `200 OK` (`TenantResponse`) | `404` if tenant unknown | Uses shared `get_existing_tenant` FastAPI dependency. |
| `GET /api/tenants/{tenant_slug}/protocols` | `CurrentTenant`, `DbSession`, optional `?phase=` | `200 OK` (`list[ProtocolResponse]`) | `404` if tenant unknown | Case-insensitive `phase` filter; ordered by `created_at DESC`. |
| `GET /api/tenants/{tenant_slug}/protocols/{slug}` | `DbSession` | `200 OK` (`ProtocolResponse`) | `404` if slug missing in tenant | Enforces `tenant_slug` AND `slug` match; prevents cross-tenant reads. |
| `POST /api/tenants/{tenant_slug}/protocols/parse` | `CurrentTenant`, `ParseProtocolRequest` (`raw_text` `min_length=15`), `DbSession` | `201 Created` (`ProtocolResponse`) | `404` unknown tenant, `422` invalid payload | Synchronous JSON ingestion: PII redaction → Gemini/heuristic extraction → DB commit → zero-PII `ComplianceAuditEvent` → FHIR build. |
| `POST /api/tenants/{tenant_slug}/protocols/parse/stream` | `CurrentTenant`, `ParseProtocolRequest` (`raw_text` `min_length=15`), `DbSession` | `200 OK` (`text/event-stream`) | `404` unknown tenant, `422` invalid payload | Streams `event: stage` (`redacted`, `extracting`, `fhir_mapped`) and `event: complete` (`protocol`, `latency_ms`) while publishing a zero-PII `ComplianceAuditEvent` to `/admin`. |
| `GET /api/admin/compliance/recent` | `AdminGuard` (`X-Admin-Token` when `ADMIN_API_TOKEN` set) | `200 OK` (`ComplianceSnapshotResponse`) | `401` invalid token | Returns recent zero-PII audit events (ring buffer max 50) + aggregate KPIs. |
| `GET /api/admin/compliance/stream` | `AdminGuard` (`X-Admin-Token` when `ADMIN_API_TOKEN` set) | `200 OK` (`text/event-stream`) | `401` invalid token | Sends initial `event: snapshot`, then streams `event: audit` + `: keep-alive` heartbeats every 15s. |

### Next.js Frontend Endpoints & Server Actions (`http://localhost:3000`)

| Entry Point | File | Contract |
| :--- | :--- | :--- |
| `POST /api/clinics/[tenant]/ingest-stream` | `frontend/src/app/api/clinics/[tenant]/ingest-stream/route.ts` | BFF SSE proxy (`force-dynamic`, `nodejs`). Validates `tenant` slug (`^[a-z0-9][a-z0-9-]{0,63}$`) and `raw_text.length >= 15`, forwards `request.signal` to FastAPI `/parse/stream`, streams `text/event-stream`. |
| `GET /api/admin/compliance-stream` | `frontend/src/app/api/admin/compliance-stream/route.ts` | BFF SSE proxy (`force-dynamic`, `nodejs`). Attaches server-side `X-Admin-Token` (`ADMIN_API_TOKEN`), forwards `request.signal` to FastAPI `/api/admin/compliance/stream`, streams `text/event-stream`. |
| `revalidateProtocolCachesAction(tenantSlug, slug)` | `frontend/src/lib/actions.ts` | Server Action called after SSE `complete` to invalidate `/`, `/clinics/[tenant]`, `/clinics/[tenant]/protocols/[slug]`, and `protocols-[tenant]`. |
| `ingestProtocolAction(tenantSlug, prevState, formData)` | `frontend/src/lib/actions.ts` | Synchronous Server Action fallback invoking `POST /parse` + cache revalidation. |
| `POST /api/revalidate` | `frontend/src/app/api/revalidate/route.ts` | Expects `{ secret, tag? , path? }`. Fails closed (`503`) if `REVALIDATION_SECRET` env var is unset; compares secret via `crypto.timingSafeEqual` (`401` on mismatch); validates `path.startsWith("/")` or non-empty `tag` (`400` otherwise). |

---

## 3.4 DSGVO PII Sanitization Engine (`backend/app/services/pii_redactor.py`)

`anonymize_clinical_text(text: str) -> str` applies **7 ordered regex passes**, uniformly replacing matches with `[REDACTED]`, then collapses consecutive same-line `[REDACTED]` tokens while preserving line breaks:

| Order | Pattern Constant | What It Redacts | Examples |
| :---: | :--- | :--- | :--- |
| 1 | `EMAIL_PATTERN` | Email addresses | `dr.mueller@klinik-berlin.de` |
| 2 | `INSURANCE_ID_PATTERN` | German *Versichertennummer* (`[A-Z][0-9]{9}`) + optional `Versichertennummer`/`KV-Nr`/`Insurance ID` label | `Versichertennummer: A123456789` |
| 3 | `DOB_PATTERN` | Full dates (`DD.MM.YYYY`, `DD/MM/YYYY`, `YYYY-MM-DD`) with optional `geb.`/`Geburtsdatum`/`DOB` prefix, plus German partial clinical dates (`am DD.MM.`) | `Geburtsdatum: 14.05.1978`, `DOB: 1985-09-22`, `am 12.10.` |
| 4 | `PHONE_PATTERN` | German & international phone numbers with optional `Tel.`/`Telefon`/`Phone`/`Mobile` prefix | `+49 30 8892110`, `030-12345678`, `+1-555-019-2834` |
| 5 | `NAME_PATTERN` | Names preceded by German/English honorifics or explicit `Patient:`/`Patientin:` labels | `Herr Dr. med. Martin Bergmann`, `Mrs. Sarah Jenkins`, `Patient: John Doe` |
| 6 | `ADDRESS_PATTERN` | Explicitly labeled `Address:`/`Adresse:`/`Anschrift:`/`Wohnort:` lines, German street addresses (`-straße`, `-weg`, `-platz`, etc. + postal/city), and English street addresses (`Way`, `Street`, `Suite`, etc.) | `Hauptstraße 42, 10115 Berlin`, `Address: 452 Alpine Way, Suite 3, 83646 Bad Tölz` |
| 7 | `POSTAL_CODE_PATTERN` | Isolated German 5-digit postal codes after `PLZ` / `Postleitzahl` | `PLZ 10115` |

- **Compliance Audit Helper:** `inspect_pii_entities(text: str) -> dict[str, int]` returns per-category match counts (`emails`, `insurance_ids`, `birthdates`, `phone_numbers`, `names_with_titles`, `addresses`, `postal_codes`) without exposing any matched PII values — ready for zero-PII compliance telemetry.
- **Legal Boundary Note (DSGVO Recital 26):** Regex redaction is a **deterministic data-minimization pre-filter**, not a legal guarantee of irreversible anonymization for arbitrary free text (indirect singling-out via rare clinical combinations remains possible). Consequently, persisted notes remain strictly tenant-isolated and are never exposed cross-tenant.

---

## 3.5 AI Extraction & Deterministic Heuristic Engine (`backend/app/services/llm_parser.py`)

### Mode Selection (`Settings.is_mock_mode` in `backend/app/config.py`)
```python
return self.mock_llm or not key or key == "your_gemini_api_key_here"
```
- **Live LLM Mode:** Calls `google-genai` async client (`client.aio.models.generate_content`) targeting `gemini-2.5-flash` with:
  - `response_mime_type="application/json"`
  - `response_schema=ProtocolExtractionSchema`
  - `temperature=0.1`
  - Clinical system prompt enforcing the 4 canonical phases (`Acute`, `Subacute`, `Return-to-Sport`, `Maintenance`).
- **Fallback Guarantee:** Any empty response or runtime/network/API exception logs the error and falls back cleanly to `extract_fallback_heuristic(anonymized_text)`.

### Declarative Heuristic Rule Tables
Designed with low cyclomatic complexity (`A` across all functions, max CC = 5):
- `CONDITION_RULES`: Maps German/English diagnostic keywords to `(condition_code, title)`:
  - `M23.2` (ACL / *Kreuzband*), `I69.3` (Stroke / *Schlaganfall* / *Hemiparese*), `M75.1` (Rotator cuff / *Rotatorenmanschette*), `M51.2` (Lumbar disc / *Bandscheibenvorfall*), `Z96.65` (*Knie-TEP* / knee arthroplasty), `Z96.64` (*Hüft-TEP* / hip arthroplasty), fallback `M25.5`.
- `PHASE_RULES`: Maps phase indicators to `(rehab_phase, duration_weeks)`:
  - `Acute` (4 wk), `Return-to-Sport` (12 wk), `Maintenance` (24 wk), default `Subacute` (8 wk).
- `_parse_exercise_line()`: Strips bullet markers (`BULLET_PREFIX_RE`), matches `EXERCISE_KEYWORDS`, infers frequency (`FREQUENCY_RULES`), dosage (`SETS_REPS_RULES`), and contraindications (`CONTRAINDICATION_KEYWORDS`). Falls back to condition-specific `DEFAULT_EXERCISES_BY_CONDITION` (cloned via `.model_copy()`).
- `_extract_red_flags()`: Extracts lines matching `RED_FLAG_KEYWORDS` or falls back to `DEFAULT_RED_FLAGS_BY_CONDITION`.

---

## 3.6 HL7 FHIR R4 `CarePlan` Mapping (`backend/app/schemas.py::build_fhir_care_plan`)

| FHIR R4 Field | Value / Derivation |
| :--- | :--- |
| `resourceType` | `"CarePlan"` |
| `id` | `f"rehabridge-cp-{tenant_slug}-{protocol_id}"` |
| `status` / `intent` | `"active"` / `"plan"` |
| `category[0].coding[0]` | `system: "http://snomed.info/sct"`, `code: "734163000"`, `display: "Rehabilitation care plan"` |
| `category[0].text` | `f"Rehabilitation Protocol - Phase: {rehab_phase}"` |
| `title` | `protocol.title` |
| `period` | `{ "duration": duration_weeks, "durationUnit": "wk" }` |
| `addresses[0]` | `{ "reference": f"Condition/icd10-{condition_code}", "display": f"ICD-10 Diagnosis: {condition_code}" }` |
| `activity[].detail` | `kind: "ServiceRequest"`, SNOMED-CT `229164007` (*Rehabilitation exercise*), `code.text: exercise.name`, `status: "in-progress"`, `doNotPerform: false`, `description: "Dosage: ... \| Freq: ... \| Contraindicated: ..."` |
| `note[0].text` | `"Clinical Safety Red Flags: <comma-separated red_flags>"` |

---

## 3.7 Frontend Architecture, Caching & Networking (`frontend/src`)

- **Dual API Base URL (`lib/api.ts::getApiBaseUrl()`):**
  - Server-side (SSR/ISR/Server Actions inside Docker): uses `INTERNAL_API_URL` (`http://api:8000`) with fallback to `NEXT_PUBLIC_API_URL` / `http://localhost:8000`.
  - Client-side browser: uses `NEXT_PUBLIC_API_URL`.
- **ISR Cache Configuration:**
  - `fetchTenants()` → `revalidate: 60`, tag `["tenants"]`
  - `fetchTenant(slug)` → `revalidate: 60`, tag `[`tenant-${slug}`]`
  - `fetchProtocols(tenantSlug, phase)` → `revalidate: 60`, tag `[`protocols-${tenantSlug}`]`
  - `fetchProtocol(tenantSlug, slug)` → `revalidate: 300`, tag `[`protocol-${tenantSlug}-${slug}`]`
- **Component Boundaries:**
  - **Server Components:** `page.tsx`, `clinics/[tenant]/page.tsx`, `clinics/[tenant]/ingest/page.tsx`, `clinics/[tenant]/protocols/[slug]/page.tsx`, `admin/page.tsx`, `docs/page.tsx`, `Navbar.tsx`, `Badges.tsx`, `ExerciseTable.tsx`.
  - **Client Components (`'use client'`):** `IngestForm.tsx` (form state, sample buttons, `POST` SSE consumer via `lib/sse.ts`, DSGVO receipt timeline, `revalidateProtocolCachesAction`), `ComplianceConsole.tsx` (`EventSource` subscriber to `/api/admin/compliance-stream`, live KPIs & tenant filter), `FhirDrawer.tsx` (toggle drawer, clipboard copy, Blob download), `MarkdownRenderer.tsx`, `MermaidDiagram.tsx`.

---

## 3.8 Security Controls & Production Readiness Matrix

### Implemented Controls
| Layer | Control | Implementation |
| :--- | :--- | :--- |
| **CORS** | Explicit origin allow-list (never `*` with credentials), restricted methods (`GET`, `POST`, `OPTIONS`) and headers (`Content-Type`, `Authorization`). | `backend/app/main.py` |
| **HTTP Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`. | `frontend/next.config.ts` |
| **Webhook Security** | Fail-closed (`503` when `REVALIDATION_SECRET` unset), constant-time `crypto.timingSafeEqual` comparison, strict path/tag validation. | `frontend/src/app/api/revalidate/route.ts` |
| **SSE & Compliance BFF** | `POST`-only raw note streaming (never URL query params), regex tenant-slug allow-list (`^[a-z0-9][a-z0-9-]{0,63}$`), `extra="forbid"` zero-PII telemetry schema, and `hmac.compare_digest` `X-Admin-Token` guard. | `ingest-stream/route.ts`, `compliance-stream/route.ts`, `compliance.py`, `compliance_events.py` |
| **Input Validation** | Synchronized `min_length=15` validation across form, BFF proxy, Server Action, and Pydantic `ParseProtocolRequest`; SQLAlchemy parameterized ORM queries throughout (zero raw SQL concatenation). | `IngestForm.tsx`, `ingest-stream/route.ts`, `actions.ts`, `schemas.py` |
| **Tenant Isolation** | DB `UniqueConstraint("tenant_slug", "slug")`, `CurrentTenant` FastAPI DI, tenant-scoped queries, zero cross-tenant protocol UI feeds. | `models.py`, `protocols.py`, `page.tsx` |

### Known Gaps & Recommended Next Production Milestones
1. **Authentication & RBAC:** Clinics and `/admin` currently operate without user login. Production deployment with real patient-derived notes requires OIDC/OAuth2 authentication, HttpOnly/Secure session cookies, server-side RBAC verifying membership in `tenant_slug`, and mandatory fail-closed admin session enforcement on `/api/admin/compliance-stream` and `/api/admin/compliance/*`.
2. **Database Scaling:** Migrate SQLite to PostgreSQL with Row-Level Security (RLS) keyed on `tenant_slug` and proper Alembic migrations.
3. **Multi-Worker Telemetry Scaling:** Back `ComplianceEventBus` (currently an in-memory per-process `asyncio.Queue` + ring buffer) with Redis Pub/Sub or NATS so live `/admin` SSE streams fan out across horizontally scaled FastAPI replicas.

---

## 3.9 Developer Workflow, Tooling & Quality Gates

- **Package Managers:** Exclusively `uv` for Python 3.12+ (`backend/pyproject.toml`, `backend/uv.lock`) and `bun` for Next.js 15 (`frontend/package.json`, `frontend/bun.lock`).
- **Workspace Type-Checker Config:** Root [ty.toml](../ty.toml) and [pyrightconfig.json](../pyrightconfig.json) point monorepo editors and CI to `./backend/.venv` and source root `./backend`.
- **Unified Quality Gate ([Makefile](../Makefile)):**
  - `make check` — runs full backend + frontend verification:
    - `make lint` → `ruff check backend`
    - `make typecheck` → `ty check` + `bunx tsc --noEmit`
    - `make test` → `uv run pytest tests/ -v`
    - `make test-e2e` → `cd frontend && bun run test:e2e` (launches isolated FastAPI `127.0.0.1:8100` + Next.js `127.0.0.1:3100` and runs 6 Chromium Playwright specs in `frontend/e2e/`)
    - `make complexity` → fails if any block in `backend/app` reaches Radon CC grade `C` or worse, then prints `radon cc` & `radon mi` summary
    - `make build` → `bun run build`
- **Test Suite Structure (`backend/tests/`):**
  - `conftest.py`: Session-scoped async DB init + seeding and `httpx.AsyncClient` ASGI test fixture.
  - `samples.py`: Shared German/English clinical samples and redaction assertions.
  - `test_pii_redactor.py`: German & English PII redaction (including labeled `Address:`, bare `Patient:` names, and `am DD.MM.` dates) + `inspect_pii_entities` metrics.
  - `test_parser_fhir.py`: Heuristic schema extraction, FHIR R4 `CarePlan` builder, and optional live Gemini 2.5 Flash eval (skipped when `GEMINI_API_KEY` is absent).
  - `test_api_protocols.py`: Health check, tenant listing, phase filtering, end-to-end parse/save, cross-tenant `404` isolation, and `min_length=15` validation.
  - `test_sse_ingest.py`: End-to-end `POST` SSE streaming ingestion (`redacted`, `extracting`, `fhir_mapped`, `complete`), DSGVO receipt, compliance audit emission, and 404/422 pre-stream validation.
  - `test_sse_compliance.py`: Live ASGI SSE compliance stream (`snapshot` + real-time `audit`), strict zero-PII payload assertions, and `X-Admin-Token` authentication (`401`/`200`).

</details>
