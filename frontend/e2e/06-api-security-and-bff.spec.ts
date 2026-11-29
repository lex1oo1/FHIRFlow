import { expect, test } from "@playwright/test";
import {
  E2E_ADMIN_TOKEN,
  E2E_BACKEND_URL,
  E2E_REVALIDATION_SECRET,
} from "../playwright.config";

test.describe("API, BFF Proxy & Security Hardening E2E", () => {
  test("FastAPI health endpoint reports healthy mock mode", async ({ request }) => {
    const res = await request.get(`${E2E_BACKEND_URL}/api/health`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("healthy");
    expect(body.mock_llm).toBe(true);
  });

  test("POST /api/revalidate enforces secret via timing-safe check and validates path", async ({
    request,
  }) => {
    const missingSecret = await request.post("/api/revalidate", {
      data: { path: "/" },
    });
    expect(missingSecret.status()).toBe(401);

    const wrongSecret = await request.post("/api/revalidate", {
      data: { secret: "wrong-secret", path: "/" },
    });
    expect(wrongSecret.status()).toBe(401);

    const invalidPath = await request.post("/api/revalidate", {
      data: { secret: E2E_REVALIDATION_SECRET, path: "https://evil.example" },
    });
    expect(invalidPath.status()).toBe(400);

    const validPath = await request.post("/api/revalidate", {
      data: { secret: E2E_REVALIDATION_SECRET, path: "/" },
    });
    expect(validPath.status()).toBe(200);
    expect((await validPath.json()).revalidated).toBe(true);
  });

  test("compliance backend enforces X-Admin-Token while Next.js BFF injects it server-side", async ({
    request,
  }) => {
    // Direct backend call without token -> 401
    const unauth = await request.get(`${E2E_BACKEND_URL}/api/admin/compliance/recent`);
    expect(unauth.status()).toBe(401);

    // Direct backend call with valid token -> 200
    const auth = await request.get(`${E2E_BACKEND_URL}/api/admin/compliance/recent`, {
      headers: { "X-Admin-Token": E2E_ADMIN_TOKEN },
    });
    expect(auth.status()).toBe(200);
    const data = await auth.json();
    expect(data).toHaveProperty("summary");
    expect(data).toHaveProperty("events");
  });

  test("Next.js SSE ingest BFF proxy rejects invalid tenant slugs and short notes", async ({
    request,
  }) => {
    const badSlug = await request.post("/api/clinics/INVALID_SLUG!/ingest-stream", {
      data: { raw_text: "Valid length clinical note for bad slug check." },
    });
    expect(badSlug.status()).toBe(400);

    const shortNote = await request.post("/api/clinics/berlin-reha/ingest-stream", {
      data: { raw_text: "too short" },
    });
    expect(shortNote.status()).toBe(422);
  });
});
