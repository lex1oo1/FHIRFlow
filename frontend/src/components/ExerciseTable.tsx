import React from "react";
import { Exercise } from "@/types/protocol";
import { AlertTriangle, Dumbbell } from "lucide-react";

export function ExerciseTable({ exercises }: { exercises: Exercise[] }) {
  if (!exercises || exercises.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
        No specific exercises extracted for this protocol.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Dumbbell className="h-4 w-4 text-teal-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Structured Physical Therapy Interventions ({exercises.length})
          </h3>
        </div>
        <span className="text-xs font-medium text-slate-500">FHIR CarePlan Activities</span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50/50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 sm:px-6">Exercise / Intervention</th>
              <th scope="col" className="px-4 py-3 sm:px-6">Dosage & Frequency</th>
              <th scope="col" className="px-4 py-3 sm:px-6">Contraindications / Precaution</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {exercises.map((ex, index) => (
              <tr key={index} className="transition-colors hover:bg-slate-50/60">
                <td className="px-4 py-3.5 sm:px-6 font-medium text-slate-900">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-50 text-[11px] font-semibold text-teal-700">
                      {index + 1}
                    </span>
                    <span>{ex.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3.5 sm:px-6 text-slate-600">
                  <div className="space-y-0.5">
                    <div className="font-medium text-slate-800">{ex.sets_reps}</div>
                    <div className="text-xs text-slate-500">{ex.frequency}</div>
                  </div>
                </td>
                <td className="px-4 py-3.5 sm:px-6 text-slate-600">
                  {ex.contraindications ? (
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs font-medium text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 flex-shrink-0" />
                      <span>{ex.contraindications}</span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 italic">None specified</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
