import fs from "fs/promises";
import path from "path";
import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { parseMarkdownBlocks } from "@/lib/markdown";
import { MarkdownViewer } from "@/components/MarkdownRenderer";

export const metadata: Metadata = {
  title: "Documentation — RehaBridge",
  description:
    "Three-level progressive product, DDD, C4/UML, and developer documentation for RehaBridge.",
};

const DOCS_DIR = path.resolve(process.cwd(), "..", "docs");
const PRODUCT_DOC_PATH = path.resolve(DOCS_DIR, "PRODUCT_DOCUMENTATION.md");

async function loadProductDocumentation(): Promise<string> {
  if (!PRODUCT_DOC_PATH.startsWith(DOCS_DIR + path.sep)) {
    throw new Error("Invalid documentation path boundary");
  }
  return fs.readFile(PRODUCT_DOC_PATH, "utf8");
}

export default async function DocsPage() {
  const markdown = await loadProductDocumentation();
  const blocks = parseMarkdownBlocks(markdown);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Clinic Directory</span>
        </Link>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <BookOpen className="h-3.5 w-3.5 text-teal-600" />
          <span>Source: docs/PRODUCT_DOCUMENTATION.md</span>
        </div>
      </div>

      <MarkdownViewer blocks={blocks} />
    </div>
  );
}
