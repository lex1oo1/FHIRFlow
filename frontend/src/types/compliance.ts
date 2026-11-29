export interface ComplianceAuditEvent {
  event_id: string;
  timestamp: string;
  tenant_slug: string;
  parser_engine: string;
  pii_entities_redacted: Record<string, number>;
  total_pii_redacted: number;
  exercise_count: number;
  red_flag_count: number;
  latency_ms: number;
  status: string;
}

export interface ComplianceSummary {
  total_ingestions: number;
  total_pii_redacted: number;
  gemini_count: number;
  heuristic_count: number;
  avg_latency_ms: number;
  total_red_flags: number;
  by_tenant: Record<string, number>;
}

export interface ComplianceSnapshot {
  summary: ComplianceSummary;
  events: ComplianceAuditEvent[];
}
