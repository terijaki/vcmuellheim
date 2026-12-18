import { describe, expect, it } from "vitest";
import { Club } from "@project.config";
import { buildTeamContactMailto, resolveTeamContactEmails } from "./team-contact-mailto";

describe("resolveTeamContactEmails", () => {
  const members = [
    { id: "c1", proxyEmail: "kontakt@vcmuellheim.de" },
    { id: "t1", proxyEmail: "trainer@vcmuellheim.de" },
    { id: "t2", proxyEmail: null },
  ];

  it("prefers point of contact emails, then trainers, deduped", () => {
    expect(
      resolveTeamContactEmails(
        {
          name: "Damen 1",
          pointOfContactIds: ["c1"],
          trainerIds: ["t1", "c1"],
        },
        members,
      ),
    ).toEqual(["kontakt@vcmuellheim.de", "trainer@vcmuellheim.de"]);
  });

  it("falls back to the club info address", () => {
    expect(resolveTeamContactEmails({ name: "Hobby", trainerIds: ["t2"] }, members)).toEqual([
      Club.email,
    ]);
  });
});

describe("buildTeamContactMailto", () => {
  it("encodes subject and body with %20 (not +) and includes experience when set", () => {
    const href = buildTeamContactMailto({
      teamName: "Jugend Mädchen",
      recipients: ["kontakt@vcmuellheim.de"],
      experience: "youth",
    });

    expect(href.startsWith("mailto:kontakt@vcmuellheim.de?")).toBe(true);
    expect(href).toContain("subject=Probetraining%20%2F%20Anfrage%3A%20Jugend%20M%C3%A4dchen");
    expect(href).toContain("body=");
    expect(href).toContain("Jugend%20%2F%20Einsteiger");
    expect(href).not.toMatch(/subject=[^&]*\+/);
    expect(href).not.toMatch(/body=[^&]*\+/);
  });

  it("uses the short Freizeit experience label in the body", () => {
    const href = buildTeamContactMailto({
      teamName: "Hobby",
      recipients: ["info@vcmuellheim.de"],
      experience: "freizeit",
    });
    expect(href).toContain(encodeURIComponent("Erfahrung: Freizeit"));
    expect(href).not.toContain(encodeURIComponent("Freizeit & Hobby"));
  });
});
