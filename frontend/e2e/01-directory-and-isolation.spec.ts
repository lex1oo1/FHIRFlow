import { expect, test } from "@playwright/test";
import { E2E_BACKEND_URL } from "../playwright.config";

test.describe("Multi-Tenant Directory, Isolation & Security Headers", () => {
  test("renders isolated clinic directory without cross-tenant protocol feed and sets security headers", async ({
    page,
  }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    // Baseline HTTP security headers from next.config.ts
    const headers = response!.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");

    // Both seeded clinics appear with Mandantentrennung badge
    await expect(page.getByText("Berlin Reha-Zentrum Mitte")).toBeVisible();
    await expect(page.getByText("Alpen Reha-Klinik Bad Tölz")).toBeVisible();
    await expect(page.getByText(/Strict Tenant Isolation/i)).toBeVisible();

    // DSGVO Mandantentrennung: no cross-tenant protocol feed on landing page
    await expect(page.getByText("Recently Structured Protocols")).toHaveCount(0);
    await expect(page.getByText("ACL Reconstruction Post-Op Protocol")).toHaveCount(0);
  });

  test("filters clinic catalog by phase and styles Subacute badge blue (not red)", async ({
    page,
  }) => {
    await page.goto("/clinics/berlin-reha");

    await expect(page.getByRole("heading", { name: "Berlin Reha-Zentrum Mitte" })).toBeVisible();
    await expect(page.getByText("ACL Reconstruction Post-Op Protocol (VKB-Ruptur)")).toBeVisible();
    await expect(page.getByText("Rotatorenmanschetten-Rekonstruktion Post-OP Phase I")).toBeVisible();

    // Verify Subacute badge gets blue styling (regression test for "subacute".includes("acute"))
    const subacuteBadge = page.locator("span", { hasText: /^Subacute$/ }).first();
    await expect(subacuteBadge).toHaveClass(/bg-blue-50/);
    await expect(subacuteBadge).not.toHaveClass(/bg-rose-50/);

    // Filter to Acute phase
    await page.getByRole("link", { name: "Acute", exact: true }).click();
    await expect(page).toHaveURL(/phase=acute/);
    await expect(page.getByText("Rotatorenmanschetten-Rekonstruktion Post-OP Phase I")).toBeVisible();
    await expect(page.getByText("ACL Reconstruction Post-Op Protocol (VKB-Ruptur)")).toHaveCount(0);

    // Filter to Subacute phase
    await page.getByRole("link", { name: "Subacute", exact: true }).click();
    await expect(page).toHaveURL(/phase=subacute/);
    await expect(page.getByText("ACL Reconstruction Post-Op Protocol (VKB-Ruptur)")).toBeVisible();
    await expect(page.getByText("Rotatorenmanschetten-Rekonstruktion Post-OP Phase I")).toHaveCount(0);
  });

  test("returns 404 for unknown clinic and blocks cross-tenant protocol access", async ({
    page,
    request,
  }) => {
    const unknownClinic = await page.goto("/clinics/nonexistent-clinic");
    expect(unknownClinic?.status()).toBe(404);

    // Protocol belongs to berlin-reha; backend API must return strict HTTP 404 under alpen-klinik
    const crossTenantApi = await request.get(
      `${E2E_BACKEND_URL}/api/tenants/alpen-klinik/protocols/acl-reconstruction-post-op`
    );
    expect(crossTenantApi.status()).toBe(404);

    // Frontend UI must render Protocol Not Found and never expose the other tenant's protocol
    await page.goto("/clinics/alpen-klinik/protocols/acl-reconstruction-post-op");
    await expect(page.getByRole("heading", { name: /Protocol Not Found/i })).toBeVisible();
    await expect(page.getByText("ACL Reconstruction Post-Op Protocol")).toHaveCount(0);
    await expect(page.getByText("Patellar Mobilization")).toHaveCount(0);
  });
});
