import React from "react";
import Link from "next/link";
import { FileQuestion, ArrowLeft } from "lucide-react";

export default function ProtocolNotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <FileQuestion className="h-8 w-8" />
      </div>
      <h2 className="text-2xl font-bold text-slate-900">Protocol Not Found</h2>
      <p className="text-sm text-slate-500">
        The requested clinical rehabilitation protocol does not exist or has been removed.
      </p>
      <div className="pt-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to Clinic Directory</span>
        </Link>
      </div>
    </div>
  );
}
