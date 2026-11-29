"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Check, Layers, ChevronsUpDown } from "lucide-react";
import { MarkdownBlock, parseInlineTokens, isSafeHref } from "@/lib/markdown";
import { MermaidDiagram } from "@/components/MermaidDiagram";

interface ExpandSignal {
  open: boolean;
  version: number;
}

function InlineText({ text }: { text: string }) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.type) {
          case "code":
            return (
              <code
                key={idx}
                className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[0.85em] text-teal-800"
              >
                {token.value}
              </code>
            );
          case "bold":
            return (
              <strong key={idx} className="font-semibold text-slate-900">
                <InlineText text={token.value} />
              </strong>
            );
          case "italic":
            return (
              <em key={idx} className="italic text-slate-700">
                {token.value}
              </em>
            );
          case "link":
            if (isSafeHref(token.href)) {
              const external = token.href.startsWith("http");
              return (
                <a
                  key={idx}
                  href={token.href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="font-medium text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900"
                >
                  {token.label}
                </a>
              );
            }
            return (
              <code
                key={idx}
                className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-700"
              >
                {token.label}
              </code>
            );
          default:
            return <React.Fragment key={idx}>{token.value}</React.Fragment>;
        }
      })}
    </>
  );
}

function CodeBlock({ language, content }: { language: string; content: string }) {
  const [copied, setCopied] = useState(false);

  if (language.toLowerCase() === "mermaid") {
    return <MermaidDiagram chart={content} />;
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2 text-xs">
        <span className="font-mono text-slate-300">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="max-h-[32rem] overflow-x-auto overflow-y-auto p-4 font-mono text-xs leading-relaxed text-emerald-300">
        {content}
      </pre>
    </div>
  );
}

function DetailsSection({
  summary,
  blocks,
  expandSignal,
  index,
}: {
  summary: string;
  blocks: MarkdownBlock[];
  expandSignal: ExpandSignal | null;
  index: number;
}) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (expandSignal !== null) {
      setIsOpen(expandSignal.open);
    }
  }, [expandSignal]);

  const isLevel2 = summary.toLowerCase().includes("level 2");
  const isLevel3 = summary.toLowerCase().includes("level 3");
  const badgeLabel = isLevel2 ? "Level 2 · Product & DDD" : isLevel3 ? "Level 3 · Developer Reference" : "Deep Dive";
  const badgeStyle = isLevel3
    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
    : "bg-teal-50 text-teal-700 border-teal-200";

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={`details-panel-${index}`}
        className="flex w-full items-center justify-between gap-4 bg-slate-50/80 px-6 py-4 text-left transition hover:bg-teal-50/40"
      >
        <div className="space-y-1.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}>
            <Layers className="h-3 w-3" />
            <span>{badgeLabel}</span>
          </span>
          <div className="text-base font-bold text-slate-900">{summary}</div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 flex-shrink-0">
          <span>{isOpen ? "Collapse" : "Expand"}</span>
          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </div>
      </button>

      {isOpen && (
        <div id={`details-panel-${index}`} className="border-t border-slate-200 p-6 sm:p-8 space-y-5">
          <BlockList blocks={blocks} expandSignal={expandSignal} />
        </div>
      )}
    </section>
  );
}

function BlockList({
  blocks,
  expandSignal,
}: {
  blocks: MarkdownBlock[];
  expandSignal: ExpandSignal | null;
}) {
  return (
    <>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            if (block.level === 1) {
              return (
                <h1
                  key={idx}
                  id={block.id}
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 pt-2"
                >
                  <InlineText text={block.text} />
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={idx}
                  id={block.id}
                  className="border-b border-slate-100 pb-2 pt-4 text-xl font-bold tracking-tight text-slate-900"
                >
                  <InlineText text={block.text} />
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3 key={idx} id={block.id} className="pt-3 text-base font-bold text-slate-900">
                  <InlineText text={block.text} />
                </h3>
              );
            }
            return (
              <h4 key={idx} id={block.id} className="pt-2 text-sm font-bold text-slate-800">
                <InlineText text={block.text} />
              </h4>
            );
          }

          case "paragraph":
            return (
              <p key={idx} className="text-sm leading-relaxed text-slate-700">
                <InlineText text={block.text} />
              </p>
            );

          case "blockquote":
            return (
              <div
                key={idx}
                className="rounded-xl border-l-4 border-teal-500 bg-teal-50/50 px-5 py-4 space-y-1.5 text-sm text-slate-700"
              >
                {block.lines.map((line, lineIdx) => (
                  <p key={lineIdx} className="leading-relaxed">
                    <InlineText text={line} />
                  </p>
                ))}
              </div>
            );

          case "code":
            return <CodeBlock key={idx} language={block.language} content={block.content} />;

          case "table":
            return (
              <div key={idx} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      {block.headers.map((header, hIdx) => (
                        <th key={hIdx} className="px-4 py-3">
                          <InlineText text={header} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/60">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-4 py-3 align-top leading-relaxed">
                            <InlineText text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            const listStyle = block.ordered ? "list-decimal" : "list-disc";
            return (
              <ListTag key={idx} className={`${listStyle} space-y-1.5 pl-6 text-sm leading-relaxed text-slate-700`}>
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ListTag>
            );
          }

          case "hr":
            return <hr key={idx} className="border-slate-200 my-4" />;

          case "details":
            return (
              <DetailsSection
                key={idx}
                summary={block.summary}
                blocks={block.blocks}
                expandSignal={expandSignal}
                index={idx}
              />
            );
        }
      })}
    </>
  );
}

export function MarkdownViewer({ blocks }: { blocks: MarkdownBlock[] }) {
  const [expandSignal, setExpandSignal] = useState<ExpandSignal | null>(null);
  const allExpanded = expandSignal?.open === true;

  const toggleAll = () => {
    setExpandSignal((prev) => ({
      open: !(prev?.open ?? false),
      version: (prev?.version ?? 0) + 1,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-700">
            Level 1: Open
          </span>
          <span>Click Level 2 or Level 3 cards below to progressively reveal deeper product, DDD, C4/UML &amp; developer specs.</span>
        </div>
        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
        >
          <ChevronsUpDown className="h-3.5 w-3.5" />
          <span>{allExpanded ? "Collapse Deep Dives" : "Expand All Levels"}</span>
        </button>
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-5">
        <BlockList blocks={blocks} expandSignal={expandSignal} />
      </article>
    </div>
  );
}
