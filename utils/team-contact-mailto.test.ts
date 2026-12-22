import { describe, expect, it } from "bun:test";
import { Club } from "@project.config";
import {
  buildTeamContactMailto,
  resolveTeamContactEmails,
} from "./team-contact-mailto";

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
    expect(
      resolveTeamContactEmails({ name: "Hobby", trainerIds: ["t2"] }, members),
    ).toEqual([Club.email]);
  });
});

describe("buildTeamContactMailto", () => {
  it("encodes subject and body with %20 (not +) and includes the selected experience label", () => {
    const href = buildTeamContactMailto({
      teamName: "Jugend Mädchen",
      recipients: ["kontakt@vcmuellheim.de"],
      experience: "beginner",
    });

    expect(href.startsWith("mailto:kontakt@vcmuellheim.de?")).toBe(true);
    expect(href).toContain(
      "subject=Probetraining%20%2F%20Anfrage%3A%20Jugend%20M%C3%A4dchen",
    );
    expect(href).toContain("body=");
    expect(href).toContain(
      encodeURIComponent("Noch wenig oder keine Erfahrung"),
    );
    expect(href).not.toMatch(/subject=[^&]*\+/);
    expect(href).not.toMatch(/body=[^&]*\+/);
  });

  it("uses the Liga-Erfahrung finder label in the body", () => {
    const href = buildTeamContactMailto({
      teamName: "Damen 1",
      recipients: ["info@vcmuellheim.de"],
      experience: "league",
    });
    expect(href).toContain(
      encodeURIComponent("Erfahrung: Ich habe schon Liga gespielt"),
    );
  });
});
