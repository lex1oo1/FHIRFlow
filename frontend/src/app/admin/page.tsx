import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { ComplianceConsole } from "@/components/ComplianceConsole";

export const metadata: Metadata = {
  title: "DSGVO Compliance Console — RehaBridge",
  description:
    "Real-time zero-PII cross-tenant compliance telemetry and LLM pipeline monitoring via Server-Sent Events.",
};

export default function AdminCompliancePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Clinic Directory</span>
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>DSGVO Art. 32 Operations Monitor</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Compliance &amp; Pipeline Telemetry Console
            </h1>
            <p className="max-w-3xl text-sm text-slate-600">
              Live cross-tenant operational monitoring powered by Server-Sent Events. Tracks PII redaction counts,
              extraction engine health, and latency without ever exposing patient data or clinical narratives across clinics.
            </p>
          </div>
        </div>
      </div>

      <ComplianceConsole />
    </div>
  );
}
