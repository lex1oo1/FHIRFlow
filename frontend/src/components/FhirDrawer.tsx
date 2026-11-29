"use client";

import React, { useState } from "react";
import { FileCode, Copy, Check, Download, ChevronRight, ChevronDown } from "lucide-react";

export function FhirDrawer({
  fhirCarePlan,
  title,
}: {
  fhirCarePlan: Record<string, any>;
  title: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const jsonString = JSON.stringify(fhirCarePlan, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fhir-careplan-${fhirCarePlan.id || "export"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-6 text-left transition hover:bg-slate-100/70"
      >
        <div className="flex items-center gap-2.5">
          <FileCode className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-900">
            HL7 FHIR R4 CarePlan Resource JSON
          </span>
          <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-mono text-indigo-700">
            Interoperable
          </span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <span className="text-xs">{isOpen ? "Hide Payload" : "View Payload"}</span>
          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-4 sm:p-6 bg-slate-900 text-slate-100">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
            <span className="text-xs font-mono text-slate-400">
              resourceType: &quot;CarePlan&quot; (HL7 FHIR R4 standard)
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Copied" : "Copy JSON"}</span>
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <pre className="max-h-96 overflow-x-auto overflow-y-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-emerald-400 leading-relaxed">
            {jsonString}
          </pre>
        </div>
      )}
    </div>
  );
}
