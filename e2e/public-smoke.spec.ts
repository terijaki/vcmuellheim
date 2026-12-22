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
    const response = await page.goto("/impressum", {
      waitUntil: "domcontentloaded",
    });

    expect(response?.ok()).toBeTruthy();
    await expect(page.getByText("Volleyballclub Müllheim e.V.")).toBeVisible();
  });

  test("/teams shows grouped bands and mailto contact links", async ({
    page,
  }) => {
    const response = await page.goto("/teams", {
      waitUntil: "domcontentloaded",
    });

    expect(response?.ok()).toBeTruthy();
    await expect(
      page.getByRole("heading", { name: "Mannschaften" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Alle" })).toBeVisible();
    await expect(
      page
        .getByRole("heading", { name: /^(Ligabetrieb|Jugend|Freizeit)$/ })
        .first(),
    ).toBeVisible();

    const kontaktMailto = page
      .locator('a[href^="mailto:"]')
      .filter({ hasText: "Kontakt" })
      .first();
    await expect(kontaktMailto).toBeVisible();
    await expect(kontaktMailto).toHaveAttribute("href", /^mailto:/);

    // Feature-branch previews are fixture-seeded (all three bands). Production is not —
    // empty bands are omitted and isYouth is unset until migrated in /admin/teams.
    // Same gate as e2e/sams-smoke.spec.ts seeded projections.
    if (process.env.SAMS_SEEDED === "true") {
      await expect(
        page.getByRole("heading", { name: "Ligabetrieb" }),
      ).toBeVisible();
      await expect(page.getByRole("heading", { name: "Jugend" })).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Freizeit" }),
      ).toBeVisible();
    }
  });

  test("Team-Finder uses experience levels and skips empty schedule on non-SAMS teams", async ({
    page,
  }) => {
    // Production teams may not have experienceLevels yet; fixture seed sets them.
    test.skip(
      process.env.SAMS_SEEDED !== "true",
      "Requires SAMS_SEEDED=true against a fixture-seeded preview",
    );

    const teamsResponse = await page.goto("/teams", {
      waitUntil: "domcontentloaded",
    });
    expect(teamsResponse?.ok()).toBeTruthy();
    await page.waitForLoadState("networkidle");

    const finder = page.locator("#team-kontakt");
    const openFinder = finder.getByRole("button", {
      name: "Team finden & Kontakt ›",
    });
    await expect(openFinder).toBeVisible();
    await expect(async () => {
      if (await openFinder.isVisible()) {
        await openFinder.click();
      }
      await expect(finder.getByText("Wie viel Erfahrung hast du?")).toBeVisible(
        { timeout: 2_000 },
      );
    }).toPass({ timeout: 15_000 });

    await expect(
      finder.getByRole("button", { name: "Noch wenig oder keine Erfahrung" }),
    ).toBeVisible();
    await expect(
      finder.getByRole("button", { name: "Grundkenntnisse / Hobby" }),
    ).toBeVisible();
    await expect(
      finder.getByRole("button", { name: "Ich habe schon Liga gespielt" }),
    ).toBeVisible();

    await finder
      .getByRole("button", { name: "Ich habe schon Liga gespielt" })
      .click();
    await expect(finder.getByText("Ligabetrieb oder Freizeit?")).toHaveCount(0);
    await expect(finder.getByRole("button", { name: "Damen" })).toBeVisible();
    await expect(finder.getByRole("button", { name: "Herren" })).toBeVisible();
    await expect(
      finder.getByRole("button", { name: "Gemischt" }),
    ).toBeVisible();
    await finder.getByRole("button", { name: "← Zurück" }).click();
    await expect(finder.getByText("Wie viel Erfahrung hast du?")).toBeVisible();

    await finder
      .getByRole("button", { name: "Noch wenig oder keine Erfahrung" })
      .click();
    await expect(finder.getByText("Jugend oder Erwachsene?")).toBeVisible();
    await finder.getByRole("button", { name: "Erwachsene" }).click();
    await expect(finder.getByText("Freizeit 2")).toBeVisible();
    const finderMailto = finder
      .locator('a[href^="mailto:"]')
      .filter({ hasText: "Kontakt aufnehmen" })
      .first();
    await expect(finderMailto).toBeVisible();
    await expect(finderMailto).toHaveAttribute(
      "href",
      /Noch%20wenig%20oder%20keine%20Erfahrung/,
    );

    const detailResponse = await page.goto("/teams/freizeit2", {
      waitUntil: "domcontentloaded",
    });
    expect(detailResponse?.ok()).toBeTruthy();
    await expect(
      page.getByRole("heading", { name: "Freizeit 2" }),
    ).toBeVisible();
    await expect(page.getByText("Keine Spieltermine gefunden")).toHaveCount(0);
    await expect(page.getByText("Trainingszeiten")).toBeVisible();
  });
});
