import React from "react";

export default function ProtocolLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6 animate-pulse">
      <div className="h-4 w-48 rounded bg-slate-200" />
      <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-6">
        <div className="h-8 w-3/4 rounded bg-slate-200" />
        <div className="h-4 w-1/2 rounded bg-slate-200" />
        <div className="h-24 w-full rounded-xl bg-slate-100" />
        <div className="h-64 w-full rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}
