import { describe, expect, it } from "bun:test";
import {
  buildFunktionaereTabs,
  formatAlleRoleLine,
  roleLineForTab,
  unionFunktionaereMembers,
} from "./homeFunktionaere";

function member(id: string, name: string, extras: { roleTitle?: string } = {}) {
  return { id, name, ...extras };
}

describe("unionFunktionaereMembers", () => {
  it("deduplicates the board ∪ trainers ∪ officials union", () => {
    const boardMember = member("1", "Board Member 1", { roleTitle: "Vorsitz" });
    const multiRole = member("2", "Person A", { roleTitle: "Jugendwart" });
    const coachOnly = member("3", "Coach 1");
    const officialOnly = member("4", "Official 1", { roleTitle: "Presse" });

    const union = unionFunktionaereMembers({
      board: [boardMember, multiRole],
      trainers: [multiRole, coachOnly],
      officials: [officialOnly, multiRole],
    });

    expect(union.map((item) => item.id)).toEqual(["1", "2", "3", "4"]);
    expect(union).toHaveLength(4);
  });
});

describe("formatAlleRoleLine", () => {
  it("joins roleTitle and Trainer with a middle dot", () => {
    expect(formatAlleRoleLine({ roleTitle: "Jugendwart" }, true)).toBe(
      "Jugendwart · Trainer",
    );
  });

  it("does not duplicate Trainer when roleTitle is already Trainer", () => {
    expect(formatAlleRoleLine({ roleTitle: "Trainer" }, true)).toBe("Trainer");
    expect(formatAlleRoleLine({ roleTitle: "trainer" }, true)).toBe("trainer");
  });

  it("shows only Trainer when there is no roleTitle", () => {
    expect(formatAlleRoleLine({}, true)).toBe("Trainer");
  });

  it("shows only roleTitle for non-trainers", () => {
    expect(formatAlleRoleLine({ roleTitle: "Kassier" }, false)).toBe("Kassier");
    expect(formatAlleRoleLine({}, false)).toBeUndefined();
  });
});

describe("roleLineForTab", () => {
  it("omits the role line on the Trainer & Betreuer tab", () => {
    expect(
      roleLineForTab("trainer", { roleTitle: "Jugendwart" }, true),
    ).toBeUndefined();
  });

  it("uses plain roleTitle on Vorstand and Sonstige", () => {
    expect(roleLineForTab("vorstand", { roleTitle: "Vorsitz" }, false)).toBe(
      "Vorsitz",
    );
    expect(roleLineForTab("sonstige", { roleTitle: "Presse" }, false)).toBe(
      "Presse",
    );
  });

  it("formats the Alle role line with joined roles", () => {
    expect(roleLineForTab("alle", { roleTitle: "Jugendwart" }, true)).toBe(
      "Jugendwart · Trainer",
    );
  });
});

describe("buildFunktionaereTabs", () => {
  const board = [member("1", "Board Member 1", { roleTitle: "Vorsitz" })];
  const trainers = [
    member("2", "Coach 1"),
    member("1", "Board Member 1", { roleTitle: "Vorsitz" }),
  ];
  const officials = [member("3", "Official 1", { roleTitle: "Presse" })];

  it("puts Alle first and keeps the fixed tab order", () => {
    const tabs = buildFunktionaereTabs(
      { board, trainers, officials },
      "2026-12-18",
    );
    expect(tabs.map((tab) => tab.id)).toEqual([
      "alle",
      "vorstand",
      "trainer",
      "sonstige",
    ]);
    expect(tabs[0]?.id).toBe("alle");
  });

  it("exposes member counts per tab including the Alle union", () => {
    const tabs = buildFunktionaereTabs(
      { board, trainers, officials },
      "2026-12-18",
    );
    expect(tabs.find((tab) => tab.id === "alle")?.members).toHaveLength(3);
    expect(tabs.find((tab) => tab.id === "vorstand")?.members).toHaveLength(1);
    expect(tabs.find((tab) => tab.id === "trainer")?.members).toHaveLength(2);
    expect(tabs.find((tab) => tab.id === "sonstige")?.members).toHaveLength(1);
  });

  it("omits empty non-Alle tabs", () => {
    const tabs = buildFunktionaereTabs(
      {
        board,
        trainers: [],
        officials: [],
      },
      "2026-12-18",
    );
    expect(tabs.map((tab) => tab.id)).toEqual(["alle", "vorstand"]);
  });

  it("keeps Alle even when every group is empty", () => {
    const tabs = buildFunktionaereTabs(
      { board: [], trainers: [], officials: [] },
      "2026-12-18",
    );
    expect(tabs).toEqual([
      {
        id: "alle",
        label: "Alle",
        shortLabel: "Alle",
        members: [],
      },
    ]);
  });

  it("shortens Trainer & Betreuer on narrow screens via shortLabel", () => {
    const tabs = buildFunktionaereTabs(
      { board, trainers, officials },
      "2026-12-18",
    );
    const trainerTab = tabs.find((tab) => tab.id === "trainer");
    expect(trainerTab?.label).toBe("Trainer & Betreuer");
    expect(trainerTab?.shortLabel).toBe("Trainer");
  });

  it("uses a deterministic daily order for Alle members", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      member(String(index + 1), `Person ${index + 1}`, { roleTitle: "Rolle" }),
    );
    const groups = { board: many, trainers: [], officials: [] };
    const first = buildFunktionaereTabs(groups, "2026-12-18");
    const second = buildFunktionaereTabs(groups, "2026-12-18");
    const otherDay = buildFunktionaereTabs(groups, "2026-12-19");

    expect(first[0]?.members.map((item) => item.id)).toEqual(
      second[0]?.members.map((item) => item.id),
    );
    expect(first[0]?.members.map((item) => item.id)).not.toEqual(
      otherDay[0]?.members.map((item) => item.id),
    );
  });
});
