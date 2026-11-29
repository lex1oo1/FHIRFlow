"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { revalidateProtocolCachesAction } from "@/lib/actions";
import { consumeSseStream } from "@/lib/sse";
import {
  CompleteStagePayload,
  ErrorStagePayload,
  ExtractingStagePayload,
  FhirMappedStagePayload,
  RedactedStagePayload,
} from "@/types/protocol";

const SAMPLE_NOTE_GERMAN = `Klinischer Entlassungsbericht:
Patient: Herr Dr. med. Martin Bergmann
Geburtsdatum: 08.03.1974
Versichertennummer: B987654321
Adresse: Kurfürstendamm 182, 10707 Berlin
Telefon: +49 30 8892110

Diagnose: Vordere Kreuzbandruptur (VKB) Knie rechts (ICD-10: M23.2), Zustand nach arthroskopischer Semitendinosus-Sehnenplastik.
Postoperativer Verlauf: 3. postoperative Woche, Reha-Phase: Akut bis Subakut. Reizloses Gelenk, Streckung 0°, Beugung bis 90° freigegeben.

Rehabilitationsplan & Übungen:
- Isometrisches Quadrizeps-Training (Quad-Sets): 3x täglich, 3 Sätze à 15 Wiederholungen (5 Sek. halten). Vermeidung bei anteriorer Schwellungszunahme.
- Heel Slides an der Wand (passive Kniebeugung bis 90 Grad): 2x täglich, 2 Sätze à 10 Wiederholungen. Strikte Vermeidung von aktiver Kniestreckung im offenen System (0-30 Grad).
- Stand- und Gangschulung mit 2 Unterarmgehstützen: 2x täglich à 15 Minuten unter Teilbelastung (20 kg).

Klinische Warnzeichen / Red Flags:
- Plötzlicher Wadenschmerz, Spannungsgefühl oder lokale Überwärmung (Ausschluss tiefe Beinvenenthrombose).
- Fieber über 38.5°C mit zunehmender Knieüberwärmung und Ruheschmerz (Infektionszeichen).
- Akute Streckhemmung oder Blockadegefühl im Kniegelenk.`;

const SAMPLE_NOTE_ENGLISH = `Clinical Rehabilitation Discharge Summary:
Patient: Mrs. Eleanor Vance
DOB: 12/04/1981
Insurance ID: T112233445
Address: 452 Alpine Way, Suite 3, 83646 Bad Tölz
Phone: +49 8041 559021
Email: e.vance@reha-mail.com

Diagnosis: Primary Left Middle Cerebral Artery (MCA) Ischemic Stroke with residual right-sided hemiparesis (ICD-10: I69.3).
Rehabilitation Phase: Subacute Neurological Motor Retraining (Month 2 post-incident).

Prescribed Interventions:
- Task-Oriented Upper Extremity Grasp & Release (Modified CIMT): 2x daily, 4 sets x 10 grasping reps. Contraindicated if severe wrist spasticity or clonus triggers.
- Body-Weight Supported Treadmill Gait Retraining: 3x weekly, 20 minutes continuous walking at 1.5 km/h. Halt immediately if systolic blood pressure exceeds 180 mmHg.
- Bilateral Mirror Therapy: 1x daily, 15 minutes synchronized finger tapping. Avoid excessive mental fatigue.

Clinical Safety Red Flags:
- Recurrent sudden neurological symptoms (facial asymmetry, speech slurring, acute weakness - FAST criteria).
- Orthostatic syncope or dizziness upon sit-to-stand transitions.
- Hemiparetic shoulder subluxation pain exceeding VAS 5/10.`;

interface PipelineState {
  active: boolean;
  redacted: RedactedStagePayload | null;
  extracting: ExtractingStagePayload | null;
  fhirMapped: FhirMappedStagePayload | null;
  complete: CompleteStagePayload | null;
}

const INITIAL_PIPELINE: PipelineState = {
  active: false,
  redacted: null,
  extracting: null,
  fhirMapped: null,
  complete: null,
};

const PII_LABELS: Array<{ key: keyof RedactedStagePayload["pii_audit"]; label: string }> = [
  { key: "names_with_titles", label: "Names" },
  { key: "insurance_ids", label: "Insurance IDs" },
  { key: "birthdates", label: "Dates" },
  { key: "phone_numbers", label: "Phones" },
  { key: "emails", label: "Emails" },
  { key: "addresses", label: "Addresses" },
  { key: "postal_codes", label: "Postal Codes" },
];

export function IngestForm({
  tenantSlug,
  clinicName,
}: {
  tenantSlug: string;
  clinicName: string;
}) {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const [rawText, setRawText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pipeline, setPipeline] = useState<PipelineState>(INITIAL_PIPELINE);

  const handleSelectSample = (sample: string) => {
    setRawText(sample);
    setError(null);
    setPipeline(INITIAL_PIPELINE);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = rawText.trim();
    if (trimmed.length < 15) {
      setError("Clinical note text must be at least 15 characters long.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setIsStreaming(true);
    setPipeline({ ...INITIAL_PIPELINE, active: true });

    let completedSlug: string | null = null;

    try {
      const response = await fetch(`/api/clinics/${tenantSlug}/ingest-stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ raw_text: trimmed }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Streaming failed (${response.status})`);
      }

      await consumeSseStream(response.body, ({ event, data }) => {
        const payload = JSON.parse(data);
        if (event === "error") {
          throw new Error((payload as ErrorStagePayload).message || "Parsing failed.");
        }
        if (event === "stage") {
          if (payload.stage === "redacted") {
            setPipeline((prev) => ({ ...prev, redacted: payload as RedactedStagePayload }));
          } else if (payload.stage === "extracting") {
            setPipeline((prev) => ({ ...prev, extracting: payload as ExtractingStagePayload }));
          } else if (payload.stage === "fhir_mapped") {
            setPipeline((prev) => ({ ...prev, fhirMapped: payload as FhirMappedStagePayload }));
          }
        } else if (event === "complete") {
          const done = payload as CompleteStagePayload;
          completedSlug = done.protocol.slug;
          setPipeline((prev) => ({ ...prev, complete: done }));
        }
      });

      if (completedSlug) {
        await revalidateProtocolCachesAction(tenantSlug, completedSlug);
        router.refresh();
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "An unexpected error occurred during streaming.");
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const stepItems = [
    {
      label: "1. DSGVO PII Redaction",
      done: Boolean(pipeline.redacted),
      active: isStreaming && !pipeline.redacted,
      detail: pipeline.redacted
        ? `${pipeline.redacted.total_redacted} PII entities masked before AI`
        : "Scrubbing identifiers...",
    },
    {
      label: "2. Clinical Extraction",
      done: Boolean(pipeline.fhirMapped),
      active: isStreaming && Boolean(pipeline.extracting) && !pipeline.fhirMapped,
      detail: pipeline.extracting
        ? `Engine: ${pipeline.extracting.parser_engine}`
        : "Waiting for sanitized text",
    },
    {
      label: "3. HL7 FHIR R4 Mapping",
      done: Boolean(pipeline.fhirMapped),
      active: isStreaming && Boolean(pipeline.fhirMapped) && !pipeline.complete,
      detail: pipeline.fhirMapped
        ? `${pipeline.fhirMapped.condition_code} · ${pipeline.fhirMapped.exercise_count} exercises · ${pipeline.fhirMapped.red_flag_count} red flags`
        : "Building CarePlan resource",
    },
    {
      label: "4. Saved & Revalidated",
      done: Boolean(pipeline.complete),
      active: false,
      detail: pipeline.complete
        ? `Completed in ${pipeline.complete.latency_ms} ms`
        : "Persisting into isolated clinic tenant",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Sample Note Quick Selector Buttons */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            One-Click Clinical Test Samples (with German/English PII)
          </span>
          <span className="text-xs text-slate-400">Click to autofill</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handleSelectSample(SAMPLE_NOTE_GERMAN)}
            className="flex flex-col text-left rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 hover:border-teal-500 hover:bg-teal-50/40 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 group-hover:text-teal-700">
                Sample A: ACL Knee Protocol (German)
              </span>
              <span className="rounded bg-teal-100 text-teal-800 text-[10px] font-semibold px-1.5 py-0.5">
                VKB-Ruptur
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 line-clamp-2">
              Contains German honorifics (Herr Dr.), Versichertennummer B987654321, DOB, Berlin address, and ACL exercises.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSample(SAMPLE_NOTE_ENGLISH)}
            className="flex flex-col text-left rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 hover:border-teal-500 hover:bg-teal-50/40 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 group-hover:text-teal-700">
                Sample B: Stroke Neuro Protocol (English)
              </span>
              <span className="rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold px-1.5 py-0.5">
                Post-Stroke
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 line-clamp-2">
              Contains Mrs. title, insurance ID, phone, email, Bad Tölz address, and CIMT neuro exercises.
            </p>
          </button>
        </div>
      </div>

      {/* Main Ingest Form */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold">Parsing Error</span>
              <p>{error}</p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="rawText" className="block text-sm font-semibold text-slate-900">
            Raw Clinical Note / Discharge Summary
          </label>
          <textarea
            id="rawText"
            name="rawText"
            rows={14}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste doctor notes, therapy orders, or patient discharge text here..."
            className="w-full rounded-lg border border-slate-300 p-3.5 font-mono text-xs text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 leading-relaxed"
            required
          />
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{rawText.length} characters</span>
            <span>POST SSE stream · PII redacted pre-LLM</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => {
              setRawText("");
              setPipeline(INITIAL_PIPELINE);
              setError(null);
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
          >
            Clear Text
          </button>

          <button
            type="submit"
            disabled={isStreaming || !rawText.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-teal-500 disabled:opacity-50 transition"
          >
            {isStreaming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Streaming Pipeline...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Stream Parse &amp; Save to {clinicName}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Live SSE Ingestion Pipeline Panel */}
      {pipeline.active && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Live Ingestion Pipeline (SSE)
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              <span>DSGVO Pre-LLM Filter Active</span>
            </span>
          </div>

          <ol className="grid gap-3 sm:grid-cols-2">
            {stepItems.map((step) => (
              <li
                key={step.label}
                className={`rounded-lg border p-3.5 transition ${
                  step.done
                    ? "border-emerald-200 bg-emerald-50/40"
                    : step.active
                    ? "border-teal-300 bg-teal-50/40"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                  ) : step.active ? (
                    <Loader2 className="h-4 w-4 animate-spin text-teal-600 flex-shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-300 inline-block flex-shrink-0" />
                  )}
                  <span>{step.label}</span>
                </div>
                <p className="mt-1 pl-6 text-xs text-slate-600">{step.detail}</p>
              </li>
            ))}
          </ol>

          {/* DSGVO Redaction Receipt */}
          {pipeline.redacted && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>DSGVO PII Redaction Receipt</span>
                </div>
                <span className="text-[11px] font-mono text-emerald-800">
                  {pipeline.redacted.total_redacted} entities replaced with [REDACTED]
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PII_LABELS.filter(({ key }) => pipeline.redacted!.pii_audit[key] > 0).map(
                  ({ key, label }) => (
                    <span
                      key={key}
                      className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                    >
                      {label}: {pipeline.redacted!.pii_audit[key]}
                    </span>
                  )
                )}
              </div>

              <pre className="max-h-36 overflow-y-auto rounded-md border border-emerald-200/80 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-700 whitespace-pre-wrap">
                {pipeline.redacted.sanitized_preview}
              </pre>
            </div>
          )}

          {/* Completion CTA */}
          {pipeline.complete && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/70 p-4">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-teal-900">
                  Protocol saved: {pipeline.complete.protocol.title}
                </div>
                <div className="text-xs text-teal-700">
                  ICD-10 {pipeline.complete.protocol.condition_code} ·{" "}
                  {pipeline.complete.protocol.rehab_phase} ·{" "}
                  {pipeline.complete.protocol.exercises.length} exercises
                </div>
              </div>
              <Link
                href={`/clinics/${tenantSlug}/protocols/${pipeline.complete.protocol.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-teal-500 transition"
              >
                <span>Open FHIR Protocol Card</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
