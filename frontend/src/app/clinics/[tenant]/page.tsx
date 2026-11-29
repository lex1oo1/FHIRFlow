import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, PlusCircle, ArrowLeft, Filter, ChevronRight, Dumbbell, AlertCircle } from "lucide-react";
import { fetchTenant, fetchProtocols } from "@/lib/api";
import { ICD10Badge, PhaseBadge, DurationBadge } from "@/components/Badges";

interface ClinicPageProps {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ phase?: string }>;
}

export default async function ClinicPage({ params, searchParams }: ClinicPageProps) {
  const { tenant: tenantSlug } = await params;
  const { phase } = await searchParams;

  const tenant = await fetchTenant(tenantSlug);
  if (!tenant) {
    notFound();
  }

  const protocols = await fetchProtocols(tenantSlug, phase);

  const PHASES = [
    { label: "All Phases", value: "all" },
    { label: "Acute", value: "acute" },
    { label: "Subacute", value: "subacute" },
    { label: "Return-to-Sport", value: "return-to-sport" },
    { label: "Maintenance", value: "maintenance" },
  ];

  const currentPhase = (phase || "all").toLowerCase();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Clinic Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Clinic Directory</span>
            </Link>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {tenant.name}
                </h1>
                <p className="text-sm font-medium text-teal-700">
                  {tenant.specialty}
                </p>
              </div>
            </div>

            <p className="max-w-2xl text-sm text-slate-600 pt-1">
              {tenant.description}
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100">
            <Link
              href={`/clinics/${tenantSlug}/ingest`}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white shadow transition"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Ingest Clinical Protocol</span>
            </Link>
            <span className="text-xs text-slate-500">
              {protocols.length} {protocols.length === 1 ? "protocol" : "protocols"} listed
            </span>
          </div>
        </div>
      </div>

      {/* Phase Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-2 flex items-center gap-1">
          <Filter className="h-3.5 w-3.5" />
          <span>Rehab Phase:</span>
        </span>
        {PHASES.map((p) => {
          const isActive = currentPhase === p.value;
          return (
            <Link
              key={p.value}
              href={`/clinics/${tenantSlug}${p.value === "all" ? "" : `?phase=${p.value}`}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {p.label}
            </Link>
          );
        })}
      </div>

      {/* Protocols List */}
      {protocols.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Dumbbell className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-4 text-base font-semibold text-slate-900">No protocols found</h3>
          <p className="mt-1 text-sm text-slate-500">
            {phase
              ? `No protocols registered under phase '${phase}'. Try clearing the filter.`
              : "No clinical protocols ingested for this clinic yet."}
          </p>
          <div className="mt-6">
            <Link
              href={`/clinics/${tenantSlug}/ingest`}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-teal-500 transition"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Ingest First Protocol</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {protocols.map((protocol) => (
            <Link
              key={protocol.slug}
              href={`/clinics/${tenantSlug}/protocols/${protocol.slug}`}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-teal-400 hover:shadow-md"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <ICD10Badge code={protocol.condition_code} />
                  <PhaseBadge phase={protocol.rehab_phase} />
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-600 transition line-clamp-2">
                  {protocol.title}
                </h3>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <DurationBadge weeks={protocol.duration_weeks} />
                  <span>•</span>
                  <span>{protocol.exercises.length} Exercises</span>
                </div>

                {protocol.red_flags.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-md px-2 py-1">
                    <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                    <span className="truncate">{protocol.red_flags[0]}</span>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="font-mono text-[11px] text-slate-400">
                  FHIR R4 CarePlan
                </span>
                <span className="flex items-center gap-1 font-semibold text-teal-600 group-hover:translate-x-0.5 transition">
                  <span>View Details</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
