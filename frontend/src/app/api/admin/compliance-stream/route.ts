import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  // TODO(security): Enforce authenticated platform-admin session cookie (OIDC/RBAC)
  // before opening the upstream compliance telemetry stream in production.
  const headers: Record<string, string> = {
    Accept: "text/event-stream",
  };
  const adminToken = process.env.ADMIN_API_TOKEN;
  if (adminToken) {
    headers["X-Admin-Token"] = adminToken;
  }

  const upstream = await fetch(`${getApiBaseUrl()}/api/admin/compliance/stream`, {
    headers,
    cache: "no-store",
    signal: request.signal,
  });

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { detail: "Failed to connect to compliance telemetry stream" },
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
