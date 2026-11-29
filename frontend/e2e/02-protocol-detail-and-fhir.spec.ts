import fs from "fs/promises";
import { expect, test } from "@playwright/test";

test.describe("Protocol Detail, Red Flags, Exercise Table & HL7 FHIR R4 Drawer", () => {
  test("renders structured protocol, sanitized source note, and downloadable FHIR CarePlan JSON", async ({
    page,
  }) => {
    await page.goto("/clinics/berlin-reha/protocols/acl-reconstruction-post-op");

    await expect(page).toHaveTitle(/ACL Reconstruction Post-Op Protocol.*M23\.2.*RehaBridge/);
    await expect(page.getByText("Clinical Safety Warnings & Red Flags")).toBeVisible();
    await expect(page.getByText(/Deep Vein Thrombosis/i)).toBeVisible();

    // Exercise table rows
    await expect(page.getByText("Structured Physical Therapy Interventions (3)")).toBeVisible();
    await expect(page.getByText("Patellar Mobilization & Scar Tissue Friction")).toBeVisible();
    await expect(page.getByText("Closed-Chain Leg Press (0-60° Flexion)")).toBeVisible();

    // DSGVO PII-sanitized source note (no leaked surgery date "am 12.10.")
    await expect(page.getByText("DSGVO / GDPR PII-Sanitized Source Note")).toBeVisible();
    await expect(page.getByText(/\[REDACTED\]/)).toBeVisible();
    await expect(page.getByText("12.10.")).toHaveCount(0);

    // Expand FHIR R4 CarePlan drawer
    await page.getByRole("button", { name: /HL7 FHIR R4 CarePlan Resource JSON/i }).click();
    const pre = page.locator("pre").first();
    await expect(pre).toBeVisible();
    const rawJson = await pre.textContent();
    expect(rawJson).toContain('"resourceType": "CarePlan"');
    expect(rawJson).toContain('"code": "734163000"');
    expect(rawJson).toContain('"code": "229164007"');

    // Download JSON and validate payload
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^fhir-careplan-rehabridge-cp-berlin-reha-\d+\.json$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const parsed = JSON.parse(await fs.readFile(downloadedPath!, "utf8"));
    expect(parsed.resourceType).toBe("CarePlan");
    expect(parsed.status).toBe("active");
    expect(parsed.addresses[0].reference).toBe("Condition/icd10-M23.2");
    expect(parsed.activity.length).toBe(3);
  });
});
