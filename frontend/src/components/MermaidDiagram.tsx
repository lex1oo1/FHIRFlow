"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Code2, Copy, Eye, GitBranch, Loader2 } from "lucide-react";

let mermaidInitialized = false;

export function MermaidDiagram({ chart }: { chart: string }) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<"diagram" | "source">("diagram");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (viewMode !== "diagram") return;

    let cancelled = false;
    setStatus("loading");
    setErrorMsg(null);

    async function renderDiagram() {
      try {
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;

        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            theme: "neutral",
            fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
            flowchart: {
              htmlLabels: false,
            },
          });
          mermaidInitialized = true;
        }

        const renderId = `mermaid-${uniqueId}-${Date.now()}`;
        const { svg } = await mermaid.render(renderId, chart);
        if (cancelled || !containerRef.current) return;

        // Parse via HTML5 DOMParser (handles Mermaid SVG + any HTML entities/br tags safely
        // without using innerHTML or dangerouslySetInnerHTML)
        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, "text/html");
        const parsedSvg = doc.body.querySelector("svg");
        if (!parsedSvg) {
          throw new Error("Rendered output did not contain an SVG element.");
        }

        // Defense-in-depth on top of Mermaid securityLevel="strict":
        // strip any <script> elements and inline on* event handler attributes
        parsedSvg.querySelectorAll("script").forEach((el) => el.remove());
        parsedSvg.querySelectorAll("*").forEach((el) => {
          for (const attr of Array.from(el.attributes)) {
            if (attr.name.toLowerCase().startsWith("on")) {
              el.removeAttribute(attr.name);
            }
          }
        });

        const svgElement = document.importNode(parsedSvg, true);
        svgElement.classList.add("max-w-full", "h-auto", "mx-auto");
        containerRef.current.replaceChildren(svgElement);
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to render diagram.");
        setStatus("error");
      }
    }

    renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [chart, uniqueId, viewMode]);

  const handleCopy = () => {
    navigator.clipboard.writeText(chart);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-700">
          <GitBranch className="h-3.5 w-3.5 text-teal-600" />
          <span>Mermaid Diagram</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "diagram" ? "source" : "diagram")}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            {viewMode === "diagram" ? (
              <>
                <Code2 className="h-3 w-3" />
                <span>Source</span>
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                <span>Diagram</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {viewMode === "source" || status === "error" ? (
        <div className="bg-slate-950 p-4 space-y-2">
          {status === "error" && errorMsg && (
            <div className="rounded border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
              Diagram render fallback: {errorMsg}
            </div>
          )}
          <pre className="max-h-[32rem] overflow-x-auto overflow-y-auto font-mono text-xs leading-relaxed text-emerald-300">
            {chart}
          </pre>
        </div>
      ) : (
        <div className="relative min-h-[10rem] overflow-x-auto bg-white p-4 sm:p-6">
          {status === "loading" && (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>Rendering diagram...</span>
            </div>
          )}
          <div
            ref={containerRef}
            className={status === "loading" ? "hidden" : "flex justify-center"}
          />
        </div>
      )}
    </div>
  );
}
