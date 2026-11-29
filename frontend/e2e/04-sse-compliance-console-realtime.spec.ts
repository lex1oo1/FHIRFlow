import { expect, test } from "@playwright/test";

test.describe("Real-Time Multi-Tab SSE Synergy (/admin Compliance Console <-> /ingest)", () => {
  test("streams zero-PII audit event live into /admin without reload when a clinic ingests a note", async ({
    context,
  }) => {
    // Tab 1: Open /admin Compliance Console and verify live SSE connection
    const adminPage = await context.newPage();
    await adminPage.goto("/admin");
    await expect(adminPage.getByText("Compliance & Pipeline Telemetry Console")).toBeVisible();
    await expect(adminPage.getByText("SSE Live")).toBeVisible();
    await expect(adminPage.getByText(/Zero-PII Verified \(DSGVO Art\. 32\)/i)).toBeVisible();

    const totalCard = adminPage
      .locator("div.rounded-xl", { hasText: "Total Ingestions" })
      .locator("div.text-2xl");
    const beforeCount = Number((await totalCard.textContent())?.trim() || "0");

    // Tab 2: Ingest a German clinical note with PII in berlin-reha
    const clinicPage = await context.newPage();
    await clinicPage.goto("/clinics/berlin-reha/ingest");
    await clinicPage.getByRole("button", { name: /Sample A: ACL Knee Protocol/i }).click();
    await clinicPage.getByRole("button", { name: /Stream Parse & Save/i }).click();
    await expect(clinicPage.getByText(/Completed in \d+ ms/i)).toBeVisible();

    // Tab 1 (/admin): Must update live over SSE without page reload!
    await expect(totalCard).toHaveText(String(beforeCount + 1));
    await expect(adminPage.locator("tbody tr").first()).toContainText("berlin-reha");
    await expect(adminPage.locator("tbody tr").first()).toContainText("heuristic-fallback");

    // Strict DSGVO Art. 32 check: ZERO patient PII or clinical narrative anywhere on /admin
    const adminBody = await adminPage.locator("main").innerText();
    for (const forbidden of [
      "Martin Bergmann",
      "B987654321",
      "Kurfürstendamm",
      "08.03.1974",
      "VKB-Ruptur",
      "Isometrisches",
    ]) {
      expect(adminBody).not.toContain(forbidden);
    }

    // Tenant filter toggle works on live events
    await adminPage.getByRole("button", { name: /berlin-reha \(/ }).click();
    const visibleRows = await adminPage.locator("tbody tr").allInnerTexts();
    expect(visibleRows.length).toBeGreaterThan(0);
    for (const rowText of visibleRows) {
      expect(rowText).toContain("berlin-reha");
    }

    await clinicPage.close();
    await adminPage.close();
  });
});
