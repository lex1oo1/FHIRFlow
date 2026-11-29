import { Tenant, Protocol, ParseProtocolPayload } from "@/types/protocol";

export function getApiBaseUrl(): string {
  // If running on server (Next.js SSR/ISR or inside Docker container)
  if (typeof window === "undefined") {
    return process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  }
  // If running on client browser
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
}

export async function fetchTenants(): Promise<Tenant[]> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/tenants`, {
    next: { revalidate: 60, tags: ["tenants"] },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch tenants: ${res.statusText}`);
  }
  return res.json();
}

export async function fetchTenant(slug: string): Promise<Tenant | null> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/tenants/${slug}`, {
    next: { revalidate: 60, tags: [`tenant-${slug}`] },
  });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Failed to fetch tenant '${slug}': ${res.statusText}`);
  }
  return res.json();
}

export async function fetchProtocols(tenantSlug: string, phase?: string): Promise<Protocol[]> {
  const base = getApiBaseUrl();
  const url = new URL(`${base}/api/tenants/${tenantSlug}/protocols`);
  if (phase && phase.toLowerCase() !== "all") {
    url.searchParams.set("phase", phase);
  }

  const res = await fetch(url.toString(), {
    next: { revalidate: 60, tags: [`protocols-${tenantSlug}`] },
  });
  if (!res.ok) {
    if (res.status === 404) return [];
    throw new Error(`Failed to fetch protocols for '${tenantSlug}': ${res.statusText}`);
  }
  return res.json();
}

export async function fetchProtocol(tenantSlug: string, slug: string): Promise<Protocol | null> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/tenants/${tenantSlug}/protocols/${slug}`, {
    next: { revalidate: 300, tags: [`protocol-${tenantSlug}-${slug}`] },
  });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Failed to fetch protocol '${slug}': ${res.statusText}`);
  }
  return res.json();
}

export async function parseAndSaveProtocol(tenantSlug: string, rawText: string): Promise<Protocol> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/tenants/${tenantSlug}/protocols/parse`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw_text: rawText }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to parse protocol: ${res.statusText}`);
  }
  return res.json();
}
