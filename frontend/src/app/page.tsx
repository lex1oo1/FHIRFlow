import React from "react";
import Link from "next/link";
import { Building2, ArrowRight, ShieldCheck, Sparkles, PlusCircle, ChevronRight } from "lucide-react";
import { fetchTenants } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tenants = await fetchTenants().catch(() => []);
  const primaryTenant = tenants[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 p-8 sm:p-12 text-white shadow-xl">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-300 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-teal-400" />
            <span>AI-Powered Multi-Tenant FHIR Hub</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Clinical Rehabilitation Protocol Parser & FHIR Interoperability Hub
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
            Ingest unstructured clinical rehabilitation notes, strip Personally Identifiable Information (DSGVO/GDPR sanitized),
            and extract structured HL7 FHIR R4 CarePlans with Google Gemini 2.5 Flash inside strictly isolated clinic tenants.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
              {primaryTenant && (
                <Link
                  href={`/clinics/${primaryTenant.slug}/ingest`}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-md hover:bg-teal-400 transition"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Parse Clinical Note</span>
                </Link>
              )}
            <a
              href="#clinics"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700 transition"
            >
              <span>Explore Clinics</span>
              <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>

      {/* Decorative Grid */}
      <div className="absolute right-0 top-0 -mt-12 -mr-12 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
    </div>

      {/* Tenant Directory Section */ }
      <section id="clinics" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Rehabilitation Clinic Tenants
            </h2>
            <p className="text-xs text-slate-500">
              Partitioned medical environments with isolated protocols and access scopes
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 w-fit">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Strict Tenant Isolation (DSGVO Mandantentrennung)</span>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {tenants.map((tenant) => (
            <div
              key={tenant.slug}
              className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-teal-400 hover:shadow-md"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-100 group-hover:bg-teal-600 group-hover:text-white transition">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {tenant.protocol_count} Protocols
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-teal-600 transition">
                    {tenant.name}
                  </h3>
                  <div className="text-xs font-medium text-teal-700 mt-0.5">
                    {tenant.specialty}
                  </div>
                </div>

                <p className="text-sm text-slate-600 line-clamp-2">
                  {tenant.description}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                <Link
                  href={`/clinics/${tenant.slug}/ingest`}
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Parse Note</span>
                </Link>
                <Link
                  href={`/clinics/${tenant.slug}`}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1"
                >
                  <span>View Isolated Catalog</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
    );
}
