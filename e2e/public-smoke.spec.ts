import { expect, test } from "@playwright/test";

test.describe("public smoke", () => {
  test("homepage renders", async ({ page }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });

    expect(response?.ok()).toBeTruthy();
    await expect(page.getByText(/Willkommen beim/i).first()).toBeVisible();
  });

  const legalPages = [
    { path: "/impressum", heading: /Impressum/i },
    { path: "/datenschutz", heading: /Datenschutzerklärung/i },
  ] as const;

  for (const { path, heading } of legalPages) {
    test(`${path} renders`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });

      expect(response?.ok()).toBeTruthy();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    });
  }

  test("impressum contains organization name", async ({ page }) => {
    const response = await page.goto("/impressum", { waitUntil: "domcontentloaded" });

    expect(response?.ok()).toBeTruthy();
    await expect(page.getByText("Volleyballclub Müllheim e.V.")).toBeVisible();
  });

  test("/teams shows grouped bands and mailto contact links", async ({ page }) => {
    const response = await page.goto("/teams", { waitUntil: "domcontentloaded" });

    expect(response?.ok()).toBeTruthy();
    await expect(page.getByRole("heading", { name: "Mannschaften" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Alle" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^(Ligabetrieb|Jugend|Freizeit)$/ }).first(),
    ).toBeVisible();

    const kontaktMailto = page.locator('a[href^="mailto:"]').filter({ hasText: "Kontakt" }).first();
    await expect(kontaktMailto).toBeVisible();
    await expect(kontaktMailto).toHaveAttribute("href", /^mailto:/);

    // Feature-branch previews are fixture-seeded (all three bands). Production is not —
    // empty bands are omitted and isYouth is unset until migrated in /admin/teams.
    // Same gate as e2e/sams-smoke.spec.ts seeded projections.
    if (process.env.SAMS_SEEDED === "true") {
      await expect(page.getByRole("heading", { name: "Ligabetrieb" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Jugend" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Freizeit" })).toBeVisible();
    }
  });
});
