import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, Calendar, ShieldCheck } from "lucide-react";
import { fetchProtocol, fetchTenant } from "@/lib/api";
import { ICD10Badge, PhaseBadge, DurationBadge, RedFlagsAlert } from "@/components/Badges";
import { ExerciseTable } from "@/components/ExerciseTable";
import { FhirDrawer } from "@/components/FhirDrawer";

interface ProtocolDetailProps {
  params: Promise<{ tenant: string; slug: string }>;
}

export async function generateMetadata({ params }: ProtocolDetailProps): Promise<Metadata> {
  const { tenant: tenantSlug, slug } = await params;
  const protocol = await fetchProtocol(tenantSlug, slug);

  if (!protocol) {
    notFound();
  }

  return {
    title: `${protocol.title} (${protocol.condition_code}) — RehaBridge`,
    description: `Structured rehabilitation protocol for ${protocol.condition_code} (${protocol.rehab_phase} phase). Prescribing ${protocol.exercises.length} physical therapy exercises. DSGVO PII-sanitized and FHIR CarePlan mapped.`,
    openGraph: {
      title: `${protocol.title} | RehaBridge FHIR Hub`,
      description: `ICD-10 ${protocol.condition_code} - ${protocol.rehab_phase} Phase - ${protocol.duration_weeks} Weeks`,
      type: "article",
    },
  };
}

export default async function ProtocolDetailPage({ params }: ProtocolDetailProps) {
  const { tenant: tenantSlug, slug } = await params;
  const [protocol, tenant] = await Promise.all([
    fetchProtocol(tenantSlug, slug),
    fetchTenant(tenantSlug),
  ]);

  if (!protocol) {
    notFound();
  }

  const clinicName = tenant?.name || tenantSlug.replace("-", " ");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Navigation Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Link href="/" className="hover:text-slate-900 transition">
          Clinics
        </Link>
        <span>/</span>
        <Link href={`/clinics/${tenantSlug}`} className="hover:text-slate-900 transition">
          {clinicName}
        </Link>
        <span>/</span>
        <span className="text-slate-800 font-semibold truncate max-w-md">
          {protocol.title}
        </span>
      </div>

      {/* Protocol Main Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <ICD10Badge code={protocol.condition_code} />
              <PhaseBadge phase={protocol.rehab_phase} />
              <DurationBadge weeks={protocol.duration_weeks} />
              <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-xs font-medium text-teal-800">
                <ShieldCheck className="h-3 w-3 text-teal-600" />
                DSGVO Sanitized
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {protocol.title}
            </h1>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Building2 className="h-4 w-4 text-slate-400" />
              <span className="font-semibold text-slate-700">{clinicName}</span>
              <span>•</span>
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>
                Parsed on {new Date(protocol.created_at).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:self-start">
            <Link
              href={`/clinics/${tenantSlug}/ingest`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-sm"
            >
              <span>Parse Another Note</span>
            </Link>
          </div>
        </div>

        {/* Clinical Red Flags Warning */}
        <RedFlagsAlert redFlags={protocol.red_flags} />

        {/* Structured Exercises Section */}
        <div className="space-y-3">
          <ExerciseTable exercises={protocol.exercises} />
        </div>

        {/* FHIR R4 JSON Drawer */}
        <div className="space-y-3">
          <FhirDrawer fhirCarePlan={protocol.fhir_care_plan} title={protocol.title} />
        </div>

        {/* DSGVO Sanitized Source Text Section */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>DSGVO / GDPR PII-Sanitized Source Note</span>
            </div>
            <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              PII Redacted Pre-LLM
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Detected names, insurance numbers, dates, addresses, and contacts were automatically redacted before parsing by Google Gemini 2.5 Flash:
          </p>
          <div className="rounded-lg bg-white border border-slate-200 p-4 font-mono text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
            {protocol.raw_anonymized_text}
          </div>
        </div>
      </div>
    </div>
  );
}
