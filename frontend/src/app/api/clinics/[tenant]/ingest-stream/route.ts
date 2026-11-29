import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TENANT_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  if (!TENANT_SLUG_RE.test(tenant)) {
    return NextResponse.json({ detail: "Invalid clinic tenant slug" }, { status: 400 });
  }

  let body: { raw_text?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON payload" }, { status: 400 });
  }

  const rawText = typeof body.raw_text === "string" ? body.raw_text.trim() : "";
  if (rawText.length < 15) {
    return NextResponse.json(
      { detail: "Clinical note text must be at least 15 characters long." },
      { status: 422 }
    );
  }

  const upstreamUrl = `${getApiBaseUrl()}/api/tenants/${tenant}/protocols/parse/stream`;
  const upstream = await fetch(upstreamUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ raw_text: rawText }),
    cache: "no-store",
    signal: request.signal,
  });

  if (!upstream.ok || !upstream.body) {
    const errPayload = await upstream.json().catch(() => ({ detail: "Upstream streaming error" }));
    return NextResponse.json(
      { detail: errPayload.detail || "Failed to start ingestion stream" },
      { status: upstream.status || 502 }
    );
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
