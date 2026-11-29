"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Clock,
  Cpu,
  Radio,
  ShieldCheck,
} from "lucide-react";
import {
  ComplianceAuditEvent,
  ComplianceSnapshot,
  ComplianceSummary,
} from "@/types/compliance";

const EMPTY_SUMMARY: ComplianceSummary = {
  total_ingestions: 0,
  total_pii_redacted: 0,
  gemini_count: 0,
  heuristic_count: 0,
  avg_latency_ms: 0,
  total_red_flags: 0,
  by_tenant: {},
};

const CATEGORY_LABELS: Record<string, string> = {
  names_with_titles: "Names",
  insurance_ids: "KV-Nr",
  birthdates: "Dates",
  phone_numbers: "Phones",
  emails: "Emails",
  addresses: "Addresses",
  postal_codes: "PLZ",
};

export function ComplianceConsole() {
  const [status, setStatus] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const [summary, setSummary] = useState<ComplianceSummary>(EMPTY_SUMMARY);
  const [events, setEvents] = useState<ComplianceAuditEvent[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<string>("all");

  useEffect(() => {
    const eventSource = new EventSource("/api/admin/compliance-stream");

    eventSource.onopen = () => setStatus("live");
    eventSource.onerror = () => setStatus("reconnecting");

    eventSource.addEventListener("snapshot", (msg) => {
      const payload = JSON.parse((msg as MessageEvent).data) as ComplianceSnapshot;
      setSummary(payload.summary);
      setEvents(payload.events);
      setStatus("live");
    });

    eventSource.addEventListener("audit", (msg) => {
      const payload = JSON.parse((msg as MessageEvent).data) as {
        event: ComplianceAuditEvent;
        summary: ComplianceSummary;
      };
      setSummary(payload.summary);
      setEvents((prev) => [payload.event, ...prev].slice(0, 50));
      setStatus("live");
    });

    return () => {
      eventSource.close();
    };
  }, []);

  const tenantSlugs = Object.keys(summary.by_tenant).sort();
  const filteredEvents =
    selectedTenant === "all"
      ? events
      : events.filter((ev) => ev.tenant_slug === selectedTenant);

  return (
    <div className="space-y-6">
      {/* Connection & DSGVO Art. 32 Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-xs text-emerald-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <span>
            <strong>Zero-PII Verified (DSGVO Art. 32):</strong> This cross-tenant console streams only redaction counts and pipeline metrics — zero patient names, zero clinical notes, zero protocol text.
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            status === "live"
              ? "border-emerald-300 bg-white text-emerald-700"
              : "border-amber-300 bg-amber-50 text-amber-800"
          }`}
        >
          <Radio className={`h-3.5 w-3.5 ${status === "live" ? "text-emerald-600 animate-pulse" : "text-amber-600"}`} />
          <span>
            {status === "live" ? "SSE Live" : status === "connecting" ? "Connecting..." : "Reconnecting..."}
          </span>
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Ingestions</span>
            <Activity className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary.total_ingestions}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {tenantSlugs.length} active {tenantSlugs.length === 1 ? "clinic" : "clinics"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>PII Entities Scrubbed</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700">
            {summary.total_pii_redacted}
          </div>
          <p className="mt-1 text-xs text-slate-500">0 raw PII persisted or sent to LLM</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Parser Engine Split</span>
            <Cpu className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary.gemini_count} / {summary.heuristic_count}
          </div>
          <p className="mt-1 text-xs text-slate-500">Gemini 2.5 Flash / Heuristic Fallback</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Avg Latency · Red Flags</span>
            <Clock className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary.avg_latency_ms} ms
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary.total_red_flags} safety warnings flagged
          </p>
        </div>
      </div>

      {/* Tenant Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
          Filter Clinic:
        </span>
        <button
          type="button"
          onClick={() => setSelectedTenant("all")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            selectedTenant === "all"
              ? "bg-slate-900 text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          All ({summary.total_ingestions})
        </button>
        {tenantSlugs.map((slug) => (
          <button
            key={slug}
            type="button"
            onClick={() => setSelectedTenant(slug)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedTenant === slug
                ? "bg-teal-600 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {slug} ({summary.by_tenant[slug]})
          </button>
        ))}
      </div>

      {/* Live Audit Event Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-6 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Live Zero-PII Compliance Audit Stream
          </h2>
          <span className="text-xs font-mono text-slate-500">
            Showing {filteredEvents.length} events (ring buffer max 50)
          </span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ShieldCheck className="mx-auto h-10 w-10 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">
              Waiting for clinical note ingestions...
            </p>
            <p className="text-xs text-slate-500">
              Ingest a note in any clinic portal (e.g. /clinics/berlin-reha/ingest) to see zero-PII audit events stream here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50/50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Clinic Tenant</th>
                  <th className="px-5 py-3">PII Redacted (Pre-LLM)</th>
                  <th className="px-5 py-3">Engine</th>
                  <th className="px-5 py-3">Structure</th>
                  <th className="px-5 py-3">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredEvents.map((ev) => (
                  <tr key={ev.event_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-5 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-teal-600" />
                        <span>{ev.tenant_slug}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                          {ev.total_pii_redacted} total
                        </span>
                        {Object.entries(ev.pii_entities_redacted)
                          .filter(([, count]) => count > 0)
                          .map(([cat, count]) => (
                            <span
                              key={cat}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-600"
                            >
                              {CATEGORY_LABELS[cat] || cat}: {count}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                          ev.parser_engine === "gemini-2.5-flash"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {ev.parser_engine}
                      </span>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{ev.exercise_count} exercises</span>
                        {ev.red_flag_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            <span>{ev.red_flag_count}</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {ev.latency_ms} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
