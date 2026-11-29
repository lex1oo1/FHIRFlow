import { expect, test } from "@playwright/test";

test.describe("Live SSE Streaming Clinical Ingestion Pipeline", () => {
  test("rejects clinical notes shorter than 15 characters on client validation", async ({
    page,
  }) => {
    await page.goto("/clinics/berlin-reha/ingest");
    await page.getByLabel("Raw Clinical Note / Discharge Summary").fill("Too short");
    await page.getByRole("button", { name: /Stream Parse & Save/i }).click();

    await expect(
      page.getByText("Clinical note text must be at least 15 characters long.")
    ).toBeVisible();
  });

  test("streams German ACL sample through all 4 SSE stages with DSGVO Redaction Receipt and opens persisted FHIR card", async ({
    page,
  }) => {
    await page.goto("/clinics/berlin-reha/ingest");

    // Load German ACL sample containing rich PII
    await page.getByRole("button", { name: /Sample A: ACL Knee Protocol/i }).click();
    await page.getByRole("button", { name: /Stream Parse & Save/i }).click();

    // Verify Live SSE Pipeline stages & DSGVO Redaction Receipt
    await expect(page.getByText("Live Ingestion Pipeline (SSE)")).toBeVisible();
    await expect(page.getByText("DSGVO PII Redaction Receipt")).toBeVisible();
    await expect(page.getByText(/Engine: heuristic-fallback/i)).toBeVisible();
    await expect(page.getByText(/Completed in \d+ ms/i)).toBeVisible();

    // Receipt preview must mask all German PII
    const receiptPreview = page.locator("pre").first();
    const previewText = (await receiptPreview.textContent()) ?? "";
    expect(previewText).toContain("[REDACTED]");
    for (const leaked of [
      "Martin Bergmann",
      "B987654321",
      "08.03.1974",
      "Kurfürstendamm 182",
      "+49 30 8892110",
    ]) {
      expect(previewText).not.toContain(leaked);
    }

    // Navigate to newly saved protocol card via completion CTA
    await page.getByRole("link", { name: /Open FHIR Protocol Card/i }).click();
    await expect(page).toHaveURL(/\/clinics\/berlin-reha\/protocols\/acl-reconstruction-/);
    await expect(page.getByText("ICD-10: M23.2", { exact: true })).toBeVisible();

    // Verify full persisted protocol note contains zero German PII
    const pageBody = await page.locator("main").innerText();
    expect(pageBody).not.toContain("Martin Bergmann");
    expect(pageBody).not.toContain("B987654321");
  });

  test("streams English stroke sample in alpen-klinik, redacts English address, and updates Subacute catalog", async ({
    page,
  }) => {
    await page.goto("/clinics/alpen-klinik/ingest");

    await page.getByRole("button", { name: /Sample B: Stroke Neuro Protocol/i }).click();
    await page.getByRole("button", { name: /Stream Parse & Save/i }).click();

    await expect(page.getByText("DSGVO PII Redaction Receipt")).toBeVisible();
    await expect(page.getByText(/Completed in \d+ ms/i)).toBeVisible();

    const receiptText = (await page.locator("pre").first().textContent()) ?? "";
    expect(receiptText).toContain("[REDACTED]");
    for (const leaked of [
      "Eleanor Vance",
      "T112233445",
      "452 Alpine Way",
      "Bad Tölz",
      "e.vance@reha-mail.com",
    ]) {
      expect(receiptText).not.toContain(leaked);
    }

    // Confirm newly created protocol is immediately listed in Subacute filter (ISR revalidated)
    await page.goto("/clinics/alpen-klinik?phase=subacute");
    await expect(page.getByText("Post-Stroke Neurological Motor Recovery Protocol")).toBeVisible();
  });
});
