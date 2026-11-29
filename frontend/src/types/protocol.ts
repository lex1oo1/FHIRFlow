export interface Tenant {
  id: number;
  slug: string;
  name: string;
  specialty: string;
  description: string;
  protocol_count: number;
  created_at: string;
}

export interface Exercise {
  name: string;
  frequency: string;
  sets_reps: string;
  contraindications?: string;
}

export interface Protocol {
  id: number;
  tenant_slug: string;
  slug: string;
  title: string;
  condition_code: string;
  rehab_phase: string;
  duration_weeks: number;
  exercises: Exercise[];
  red_flags: string[];
  raw_anonymized_text: string;
  created_at: string;
  fhir_care_plan: Record<string, any>;
}

export interface ParseProtocolPayload {
  raw_text: string;
}

export interface PiiAuditCounts {
  emails: number;
  insurance_ids: number;
  birthdates: number;
  phone_numbers: number;
  names_with_titles: number;
  addresses: number;
  postal_codes: number;
}

export type IngestStreamStage = "redacted" | "extracting" | "fhir_mapped" | "complete";

export interface RedactedStagePayload {
  stage: "redacted";
  pii_audit: PiiAuditCounts;
  total_redacted: number;
  sanitized_preview: string;
}

export interface ExtractingStagePayload {
  stage: "extracting";
  parser_engine: string;
}

export interface FhirMappedStagePayload {
  stage: "fhir_mapped";
  title: string;
  condition_code: string;
  rehab_phase: string;
  duration_weeks: number;
  exercise_count: number;
  red_flag_count: number;
}

export interface CompleteStagePayload {
  stage: "complete";
  latency_ms: number;
  protocol: Protocol;
}

export interface ErrorStagePayload {
  message: string;
}
