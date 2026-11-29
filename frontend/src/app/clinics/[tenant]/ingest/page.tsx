import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sparkles, ShieldCheck, FileText } from "lucide-react";
import { fetchTenant } from "@/lib/api";
import { IngestForm } from "@/components/IngestForm";

interface IngestPageProps {
  params: Promise<{ tenant: string }>;
}

export default async function IngestPage({ params }: IngestPageProps) {
  const { tenant: tenantSlug } = await params;
  const tenant = await fetchTenant(tenantSlug);

  if (!tenant) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Link href="/" className="hover:text-slate-900 transition">
          Clinics
        </Link>
        <span>/</span>
        <Link href={`/clinics/${tenantSlug}`} className="hover:text-slate-900 transition">
          {tenant.name}
        </Link>
        <span>/</span>
        <span className="text-slate-800 font-semibold">Ingest Clinical Protocol</span>
      </div>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full w-fit">
          <Sparkles className="h-3.5 w-3.5 text-teal-600" />
          <span>Multi-Tenant Ingestion Engine</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          Ingest & Parse Clinical Note
        </h1>

        <p className="text-sm text-slate-600">
          Paste unstructured clinical progress notes, orthopedic surgery summaries, or neurological discharge letters.
          Our backend automatically strips PII using German/EU DSGVO regex sanitizers before invoking Google Gemini 2.5 Flash
          to structure exercises, dosages, contraindications, and FHIR R4 CarePlan entities into <span className="font-semibold text-slate-800">{tenant.name}</span>.
        </p>

        <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-500 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Automatic PII Redaction</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-sky-600" />
            <span>Gemini 2.5 Flash Structured Outputs</span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-indigo-600" />
            <span>HL7 FHIR R4 Output</span>
          </div>
        </div>
      </div>

      {/* Ingest Form Client Component */}
      <IngestForm tenantSlug={tenantSlug} clinicName={tenant.name} />
    </div>
  );
}
