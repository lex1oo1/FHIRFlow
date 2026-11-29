import React from "react";
import Link from "next/link";
import { Activity, ShieldCheck, Sparkles, FileCode2 } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white shadow-sm transition-transform group-hover:scale-105">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">RehaBridge</span>
              <span className="ml-1.5 hidden text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded sm:inline">
                FHIR Hub
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-4 text-sm font-medium text-slate-600">
            <Link href="/" className="transition hover:text-teal-600">
              Clinics & Directory
            </Link>
            <Link href="/clinics/berlin-reha" className="transition hover:text-teal-600">
              Berlin Reha
            </Link>
            <Link href="/clinics/alpen-klinik" className="transition hover:text-teal-600">
              Alpen Klinik
            </Link>
            <Link href="/docs" className="transition hover:text-teal-600">
              Docs
            </Link>
            <Link href="/admin" className="transition hover:text-teal-600">
              Compliance
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>DSGVO PII Redacted</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800">
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            <span>Gemini 2.5 Flash</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            <FileCode2 className="h-3.5 w-3.5 text-slate-500" />
            <span>HL7 FHIR R4</span>
          </div>
        </div>
      </div>
    </header>
  );
}
