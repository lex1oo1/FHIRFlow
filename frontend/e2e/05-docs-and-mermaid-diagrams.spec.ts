import { expect, test } from "@playwright/test";

test.describe("3-Level Progressive Documentation & Live Mermaid SVG Rendering (/docs)", () => {
  test("renders Level 1 open, expands Level 2 & Level 3 on click, and renders all 6 Mermaid SVGs cleanly", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Docs", exact: true }).click();
    await expect(page).toHaveURL(/\/docs$/);

    // Level 1 is open by default
    await expect(page.getByText("Level 1 — Product Overview & Ubiquitous Language")).toBeVisible();
    await expect(page.getByText("Ubiquitous Language (DDD Glossary)")).toBeVisible();

    // Level 2 & Level 3 start collapsed
    const level2Button = page.getByRole("button", { name: /Level 2 — Product Specification/i });
    const level3Button = page.getByRole("button", { name: /Level 3 — Developer/i });
    await expect(level2Button).toHaveAttribute("aria-expanded", "false");
    await expect(level3Button).toHaveAttribute("aria-expanded", "false");

    // Level 1 C4 System Context diagram renders as live SVG (no fallback warning)
    await expect(page.locator("article svg").first()).toBeVisible();
    await expect(page.getByText(/Diagram render fallback/i)).toHaveCount(0);

    // Expand Level 2 & Level 3
    await level2Button.click();
    await expect(level2Button).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Feature 7: Zero-PII Cross-Tenant Compliance")).toBeVisible();

    await level3Button.click();
    await expect(level3Button).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("3.3 REST API & Next.js Route Contracts")).toBeVisible();

    // All 6 C4/UML Mermaid diagrams render as live SVGs with zero errors and zero <script> tags
    const diagramCards = page.locator("div.rounded-xl", { hasText: "Mermaid Diagram" });
    await expect(diagramCards).toHaveCount(6);

    for (let i = 0; i < 6; i += 1) {
      await expect(diagramCards.nth(i).locator("svg").first()).toBeVisible();
    }
    await expect(page.getByText(/Diagram render fallback/i)).toHaveCount(0);
    await expect(page.locator("article svg script")).toHaveCount(0);

    // Source / Diagram toggle on first Mermaid card
    await diagramCards.first().getByRole("button", { name: "Source" }).click();
    await expect(diagramCards.first().locator("pre")).toContainText("flowchart LR");
    await diagramCards.first().getByRole("button", { name: "Diagram" }).click();
    await expect(diagramCards.first().locator("svg").first()).toBeVisible();

    // Expand / Collapse All control works cleanly
    await page.getByRole("button", { name: /Expand All Levels|Collapse Deep Dives/i }).click();
  });
});
