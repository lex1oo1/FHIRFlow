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
