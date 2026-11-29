"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ingestProtocolAction } from "@/lib/actions";
import { Sparkles, Loader2, AlertCircle } from "lucide-react";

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

export function IngestForm({
  tenantSlug,
  clinicName,
}: {
  tenantSlug: string;
  clinicName: string;
}) {
  const router = useRouter();
  const [rawText, setRawText] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleSelectSample = (sample: string) => {
    setRawText(sample);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rawText.trim() || rawText.trim().length < 15) {
      setError("Clinical note text must be at least 15 characters long.");
      return;
    }

    setError(null);
    const formData = new FormData();
    formData.append("rawText", rawText);

    startTransition(async () => {
      const result = await ingestProtocolAction(tenantSlug, null, formData);
      if (result.success && result.slug) {
        router.push(`/clinics/${tenantSlug}/protocols/${result.slug}`);
      } else {
        setError(result.error || "An unexpected error occurred during parsing.");
      }
    });
  };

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
            <span>PII will be automatically redacted before processing</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setRawText("")}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
          >
            Clear Text
          </button>

          <button
            type="submit"
            disabled={isPending || !rawText.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-teal-500 disabled:opacity-50 transition"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sanitizing PII & Extracting via Gemini...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Parse & Save to {clinicName}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
