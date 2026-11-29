import React from "react";
import { ShieldAlert, Clock } from "lucide-react";

export function ICD10Badge({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-mono font-semibold text-indigo-700">
      ICD-10: {code}
    </span>
  );
}

export function PhaseBadge({ phase }: { phase: string }) {
  const p = phase.toLowerCase();
  let color = "bg-amber-50 border-amber-200 text-amber-800";
    if (p.includes("subacute") || p.includes("subakut")) {
      color = "bg-blue-50 border-blue-200 text-blue-800";
    } else if (p.includes("acute") || p.includes("akut")) {
      color = "bg-rose-50 border-rose-200 text-rose-800";
    } else if (p.includes("sport") || p.includes("return")) {
      color = "bg-emerald-50 border-emerald-200 text-emerald-800";
    }

    return (
      <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${color}`}>
        {phase}
      </span>
    );
  }

  export function DurationBadge({ weeks }: { weeks: number }) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
        <Clock className="h-3 w-3 text-slate-500" />
        {weeks} Weeks
      </span>
    );
  }

  export function RedFlagsAlert({ redFlags }: { redFlags: string[] }) {
    if (!redFlags || redFlags.length === 0) return null;

    return (
      <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-red-900">
              Clinical Safety Warnings & Red Flags
            </h4>
            <p className="text-xs text-red-700">
              Therapy must be paused or physician notified immediately if any of the following symptoms emerge:
            </p>
            <ul className="mt-2 list-disc list-inside space-y-1 text-xs text-red-800">
              {redFlags.map((flag, idx) => (
                <li key={idx} className="font-medium">
                  {flag}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }
