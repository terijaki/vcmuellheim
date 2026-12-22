import type { ClubResponse, TeamResponse } from "@/lib/db/schemas";
import type { LeagueMatch } from "@/lambda/sams/types";
import {
  berlinCalendarToday,
  berlinCalendarYesterday,
} from "@webapp/utils/berlinCalendarDay";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);
dayjs.extend(timezone);
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import {
  buildLiveMatchesFromRaw,
  clearSamsTickerCacheForTests,
  handleGetCurrentTabelle,
  handleGetCurrentTermine,
  handleGetSamsMatches,
  handleGetSamsRankingByLeagueUuid,
  handleGetSamsTicker,
  handlePeekSamsMatchesCache,
  handleServeClubLogo,
  handleServeTeamLogo,
} from "./sams.server";

vi.mock("@/lib/sams/repositories", () => ({
  samsScheduleProjectionRepository: {
    listMatchesForSportsclubs: vi.fn(),
    get: vi.fn(),
  },
  samsRankingProjectionRepository: { get: vi.fn() },
  samsClubLogoRepository: { get: vi.fn(), upsert: vi.fn() },
  samsTeamLogoRepository: { get: vi.fn(), upsert: vi.fn() },
  appTabelleRepository: { listByDataset: vi.fn(), replaceDataset: vi.fn() },
  appTermineRepository: {
    listByDataset: vi.fn(),
    query: vi.fn(),
    replaceDataset: vi.fn(),
  },
}));
vi.mock("@webapp/server/queries", () => ({
  getAllSamsClubs: vi.fn(),
  getAllSamsTeams: vi.fn(),
  getSamsRosterByTeamUuid: vi.fn(),
}));

import {
  appTabelleRepository,
  appTermineRepository,
  samsClubLogoRepository,
  samsTeamLogoRepository,
  samsRankingProjectionRepository,
  samsScheduleProjectionRepository,
} from "@/lib/sams/repositories";
import { getAllSamsClubs, getAllSamsTeams } from "@webapp/server/queries";

const mockList = vi.mocked(
  samsScheduleProjectionRepository.listMatchesForSportsclubs,
);
const mockRankingGet = vi.mocked(samsRankingProjectionRepository.get);
const mockClubLogoGet = vi.mocked(samsClubLogoRepository.get);
const mockTeamLogoGet = vi.mocked(samsTeamLogoRepository.get);
const mockAppTabelleList = vi.mocked(appTabelleRepository.listByDataset);
const mockAppTermineQuery = vi.mocked(appTermineRepository.query);
const mockClubs = vi.mocked(getAllSamsClubs);
const mockTeams = vi.mocked(getAllSamsTeams);

const clubs: ClubResponse[] = [
  {
    type: "club",
    name: "VC Müllheim",
    sportsclubUuid: "uuid-a",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    type: "club",
    name: "Markgräfler Volleys",
    sportsclubUuid: "uuid-b",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];
const team: TeamResponse = {
  type: "team",
  uuid: "team-1",
  name: "VC",
  sportsclubUuid: "uuid-a",
  associationUuid: "a",
  leagueUuid: "l1",
  leagueName: "BL",
  seasonUuid: "season-synced",
  seasonName: "25/26",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function sampleMatch(overrides: Partial<LeagueMatch> = {}): LeagueMatch {
  return {
    uuid: "m1",
    date: "2026-12-01",
    hasResult: false,
    team1: { uuid: "t1", name: "Team 1", sportsclubUuid: "uuid-a" },
    team2: { uuid: "t2", name: "Team 2", sportsclubUuid: "uuid-b" },
    ...overrides,
  };
}

function sampleAppTermine(overrides: Record<string, unknown> = {}) {
  return {
    datasetId: "current",
    matchSortKey: "F#2026-12-01#m1",
    type: "apptermine" as const,
    matchUuid: "m1",
    date: "2026-12-01",
    leagueUuid: "l1",
    leagueName: "BL",
    seasonUuid: "season-synced",
    team1: { uuid: "t1", name: "Team 1", sportsclubUuid: "uuid-a" },
    team2: { uuid: "t2", name: "Team 2", sportsclubUuid: "uuid-b" },
    hasResult: false,
    isHomeGame: true,
    ownedTeamUuids: ["t1"],
    updatedAt: "2026-01-01T00:00:00.000Z",
    ttl: 1,
    ...overrides,
  };
}

describe("application read models", () => {
  beforeEach(() => {
    mockClubs.mockResolvedValue({ items: clubs });
    mockTeams.mockResolvedValue({ items: [team] });
    mockList.mockReset();
    mockRankingGet.mockReset();
    mockAppTabelleList.mockReset();
    mockAppTermineQuery.mockReset();
    mockAppTabelleList.mockResolvedValue([]);
    mockAppTermineQuery.mockResolvedValue([]);
  });

  it("reads current Termine without club/season discovery", async () => {
    mockAppTermineQuery.mockResolvedValue([sampleAppTermine()]);
    const result = await handleGetCurrentTermine({ range: "future" });
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]?.uuid).toBe("m1");
    expect(result.ownedTeamUuids).toEqual(["t1"]);
    expect(mockClubs).not.toHaveBeenCalled();
    expect(mockTeams).not.toHaveBeenCalled();
  });

  it("reads current Tabelle without season discovery", async () => {
    mockAppTabelleList.mockResolvedValue([
      {
        datasetId: "current",
        leagueSortKey: "00004#l1",
        type: "apptabelle",
        leagueUuid: "l1",
        leagueName: "BL",
        seasonUuid: "season-synced",
        seasonName: "25/26",
        teams: [
          {
            uuid: "t1",
            teamName: "VC",
            rank: 1,
            sportsclubUuid: "club-1",
            logoUrl: "https://cdn.example.com/logo.png",
          },
        ],
        ownedTeamUuids: ["t1"],
        updatedAt: "2026-01-01T00:00:00.000Z",
        ttl: 1,
      },
    ]);
    mockTeams.mockResolvedValue({ items: [team], lastEvaluatedKey: undefined });

    const result = await handleGetCurrentTabelle();
    expect(result.leagueUuids).toEqual(["l1"]);
    expect(result.rankingsByLeagueUuid.l1?.teams?.[0]?.logoUrl).toBe(
      "https://cdn.example.com/logo.png",
    );
    expect(result.ownedTeamUuids).toEqual(["t1"]);
    expect(result.lastResultCap).toBe(6);
    expect(mockTeams).toHaveBeenCalled();
  });

  it("expands Tabelle ownedTeamUuids with cup aliases while keeping lastResultCap on league count", async () => {
    mockAppTabelleList.mockResolvedValue([
      {
        datasetId: "current",
        leagueSortKey: "00004#l1",
        type: "apptabelle",
        leagueUuid: "l1",
        leagueName: "BL",
        seasonUuid: "season-synced",
        seasonName: "25/26",
        teams: [
          {
            uuid: "team-a",
            teamName: "VC 1",
            rank: 1,
            sportsclubUuid: "club-1",
          },
        ],
        ownedTeamUuids: ["team-a"],
        updatedAt: "2026-01-01T00:00:00.000Z",
        ttl: 1,
      },
      {
        datasetId: "current",
        leagueSortKey: "00005#l2",
        type: "apptabelle",
        leagueUuid: "l2",
        leagueName: "RL",
        seasonUuid: "season-synced",
        seasonName: "25/26",
        teams: [
          {
            uuid: "team-b",
            teamName: "VC 2",
            rank: 2,
            sportsclubUuid: "club-1",
          },
        ],
        ownedTeamUuids: ["team-b"],
        updatedAt: "2026-01-01T00:00:00.000Z",
        ttl: 1,
      },
    ]);
    mockTeams.mockResolvedValue({
      items: [
        {
          ...team,
          uuid: "team-a",
          aliases: [{ uuid: "team-a-cup", seasonUuid: "season-synced" }],
        },
        {
          ...team,
          uuid: "team-b",
          leagueUuid: "l2",
          aliases: [{ uuid: "team-b-cup", seasonUuid: "season-synced" }],
        },
      ],
      lastEvaluatedKey: undefined,
    });

    const result = await handleGetCurrentTabelle();
    // Cap uses unexpanded league team count (2 → floor(2 * 2.3) = 4 → clamped to min 6).
    expect(result.lastResultCap).toBe(6);
    expect(result.ownedTeamUuids).toEqual([
      "team-a",
      "team-a-cup",
      "team-b",
      "team-b-cup",
    ]);
  });

  it("uses Termine read model for default match queries", async () => {
    mockAppTermineQuery.mockResolvedValue([
      sampleAppTermine({
        matchUuid: "f1",
        matchSortKey: "F#2026-12-01#f1",
        hasResult: false,
      }),
    ]);
    expect(
      (await handlePeekSamsMatchesCache({ range: "future" }))?.matches,
    ).toHaveLength(1);
    expect(
      (await handleGetSamsMatches({ range: "future" })).matches.map(
        (m) => m.uuid,
      ),
    ).toEqual(["f1"]);
    expect(mockList).not.toHaveBeenCalled();
  });

  it("filters Termine by team UUID via the application read model", async () => {
    const matchA = sampleAppTermine({
      matchUuid: "a1",
      team1: { uuid: "team-a", name: "VCM", sportsclubUuid: "uuid-a" },
      team2: { uuid: "opp", name: "Opp", sportsclubUuid: "uuid-b" },
    });
    mockTeams.mockResolvedValue({
      items: [
        {
          ...team,
          uuid: "team-a",
          aliases: [{ uuid: "team-a-cup", seasonUuid: "season" }],
        },
      ],
      lastEvaluatedKey: undefined,
    });
    mockAppTermineQuery.mockImplementation(async (options) => {
      // Repository applies teamUuids filtering (parent + seasonal aliases).
      const teamUuids = new Set(options?.teamUuids ?? []);
      if (teamUuids.has("team-a") || teamUuids.has("team-a-cup"))
        return [matchA];
      return [
        matchA,
        sampleAppTermine({
          matchUuid: "b1",
          matchSortKey: "F#2026-12-02#b1",
          team1: { uuid: "team-b", name: "MGV", sportsclubUuid: "uuid-b" },
          team2: { uuid: "opp", name: "Opp", sportsclubUuid: "uuid-a" },
        }),
      ];
    });

    const result = await handleGetSamsMatches({ team: "team-a" });
    expect(result.matches.map((match) => match.uuid)).toEqual(["a1"]);
    expect(mockAppTermineQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        teamUuids: expect.arrayContaining(["team-a", "team-a-cup"]),
      }),
    );
    expect(mockList).not.toHaveBeenCalled();
  });

  it("returns ranking from application Tabelle when present", async () => {
    mockAppTabelleList.mockResolvedValue([
      {
        datasetId: "current",
        leagueSortKey: "00004#l1",
        type: "apptabelle",
        leagueUuid: "l1",
        leagueName: "BL",
        seasonUuid: "season-synced",
        seasonName: "25/26",
        teams: [
          {
            uuid: "t1",
            teamName: "VC",
            rank: 1,
            sportsclubUuid: "club-1",
            logoUrl: "https://cdn.example.com/logo.png",
          },
        ],
        ownedTeamUuids: ["t1"],
        updatedAt: "2026-01-01T00:00:00.000Z",
        ttl: 1,
      },
    ]);
    const result = await handleGetSamsRankingByLeagueUuid("l1");
    expect(result.teams?.[0]?.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(result.leagueName).toBe("BL");
    expect(mockRankingGet).not.toHaveBeenCalled();
  });

  it("falls back to canonical ranking when app Tabelle is empty", async () => {
    mockAppTabelleList.mockResolvedValue([]);
    mockRankingGet.mockResolvedValue({
      leagueUuid: "l1",
      seasonUuid: "season-synced",
      seasonName: "25/26",
      leagueName: "BL",
      type: "ranking",
      teams: [
        {
          uuid: "t2",
          teamName: "Hey Arnold",
          rank: 2,
          sportsclubUuid: "club-no-logo",
        },
      ],
      snapshotVersion: "abc",
      updatedAt: "2026-01-01T00:00:00.000Z",
      ttl: 1,
    });
    const result = await handleGetSamsRankingByLeagueUuid("l1");
    expect(result.teams?.[0]?.logoUrl).toBeUndefined();
    expect(result.teams?.[0]?.sportsclubUuid).toBe("club-no-logo");
  });

  it("returns an empty ranking payload when no projection exists", async () => {
    mockAppTabelleList.mockResolvedValue([]);
    mockRankingGet.mockResolvedValue(null);
    const result = await handleGetSamsRankingByLeagueUuid("league-missing");
    expect(result.teams).toEqual([]);
    expect(result.leagueUuid).toBe("league-missing");
  });

  it("uses canonical schedule path when an explicit sportsclub filter is set", async () => {
    mockList.mockResolvedValue([sampleMatch({ uuid: "club-only" })]);
    const result = await handleGetSamsMatches({
      sportsclub: "uuid-a",
      range: "future",
    });
    expect(result.matches.map((match) => match.uuid)).toEqual(["club-only"]);
    expect(mockList).toHaveBeenCalled();
  });
});

describe("handleServeClubLogo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("streams SVG bytes from a data URI stored on the logo index", async () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg'></svg>";
    mockClubLogoGet.mockResolvedValue({
      type: "samslogo",
      sportsclubUuid: "club-1",
      logoUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      updatedAt: "2026-01-01T00:00:00.000Z",
      ttl: 1,
    });

    const response = await handleServeClubLogo("club-1");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "image/svg+xml;charset=utf-8",
    );
    expect(await response.text()).toBe(svg);
  });

  it("proxies https CDN logos from the logo index", async () => {
    mockClubLogoGet.mockResolvedValue({
      type: "samslogo",
      sportsclubUuid: "club-1",
      logoUrl: "https://cdn.example.com/logo.png",
      updatedAt: "2026-01-01T00:00:00.000Z",
      ttl: 1,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(Buffer.from("png-bytes"), {
          status: 200,
          headers: { "Content-Type": "image/png" },
        }),
      ),
    );

    const response = await handleServeClubLogo("club-1");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe(
      "png-bytes",
    );
  });

  it("returns 404 when the logo index has no entry", async () => {
    mockClubLogoGet.mockResolvedValue(null);
    const response = await handleServeClubLogo("club-1");
    expect(response.status).toBe(404);
  });
});

describe("handleServeTeamLogo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("streams SVG bytes from a data URI stored on the team logo index", async () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg'></svg>";
    mockTeamLogoGet.mockResolvedValue({
      type: "samsteamlogo",
      teamUuid: "team-1",
      logoUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      updatedAt: "2026-01-01T00:00:00.000Z",
      ttl: 1,
    });

    const response = await handleServeTeamLogo("team-1");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "image/svg+xml;charset=utf-8",
    );
    expect(await response.text()).toBe(svg);
  });

  it("returns 404 when the team logo index has no entry", async () => {
    mockTeamLogoGet.mockResolvedValue(null);
    mockTeams.mockResolvedValue({ items: [], lastEvaluatedKey: undefined });
    const response = await handleServeTeamLogo("team-1");
    expect(response.status).toBe(404);
  });

  it("resolves cup alias UUIDs via the parent league team logo", async () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg'></svg>";
    mockTeamLogoGet.mockImplementation(async (teamUuid: string) => {
      if (teamUuid === "cup-alias") return null;
      if (teamUuid === "league-team") {
        return {
          type: "samsteamlogo",
          teamUuid: "league-team",
          logoUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
          updatedAt: "2026-01-01T00:00:00.000Z",
          ttl: 1,
        };
      }
      return null;
    });
    mockTeams.mockResolvedValue({
      items: [
        {
          ...team,
          uuid: "league-team",
          aliases: [{ uuid: "cup-alias", seasonUuid: "season" }],
        },
      ],
      lastEvaluatedKey: undefined,
    });

    const response = await handleServeTeamLogo("cup-alias");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(svg);
  });
});

const todayIso = berlinCalendarToday();
const yesterdayIso = berlinCalendarYesterday();

describe("buildLiveMatchesFromRaw", () => {
  it("returns empty without states", () => {
    expect(
      buildLiveMatchesFromRaw({ matchDays: [], matchStates: {} }),
    ).toHaveLength(0);
  });

  it("deduplicates by match id when the same match appears in multiple days", () => {
    const result = buildLiveMatchesFromRaw({
      matchDays: [
        {
          date: todayIso,
          matches: [
            {
              id: "dup",
              date: todayIso,
              team1: "t1",
              team2: "t2",
              teamDescription1: "First",
            },
          ],
        },
        {
          date: todayIso,
          matches: [
            {
              id: "dup",
              date: todayIso,
              team1: "t1",
              team2: "t2",
              teamDescription1: "Second",
            },
          ],
        },
      ],
      matchStates: {
        dup: { started: true, finished: false, matchSets: [] },
      },
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.team1Name).toBe("Second");
  });
});

describe("handleGetSamsTicker", () => {
  afterEach(() => {
    clearSamsTickerCacheForTests();
    vi.unstubAllGlobals();
  });

  it("sends Accept and Origin headers to the upstream ticker URL", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL, _init?: RequestInit): Promise<Response> =>
        Response.json({
          matchDays: [
            {
              matches: [{ id: "m1", date: todayIso, team1: "t1", team2: "t2" }],
            },
          ],
          matchStates: {
            m1: { started: true, finished: false, matchSets: [] },
          },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await handleGetSamsTicker();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? [];
    expect(String(requestUrl)).toBe(
      "https://backend.sams-ticker.de/live/indoor/tickers/baden",
    );
    expect(requestInit?.headers).toEqual({
      Accept: "application/json",
      Origin: "https://baden.sams-ticker.de",
    });
  });

  it("returns filtered live matches from a successful upstream response", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL, _init?: RequestInit): Promise<Response> =>
        Response.json({
          matchDays: [
            {
              matches: [
                {
                  id: "live-today",
                  date: todayIso,
                  team1: "uuid-1",
                  team2: "uuid-2",
                  teamDescription1: "VC Müllheim",
                  teamDescription2: "Other Club",
                },
                {
                  id: "not-started",
                  date: todayIso,
                  team1: "uuid-3",
                  team2: "uuid-4",
                },
                {
                  id: "yesterday-match",
                  date: yesterdayIso,
                  team1: "uuid-5",
                  team2: "uuid-6",
                },
              ],
            },
          ],
          matchStates: {
            "live-today": {
              started: true,
              finished: false,
              setPoints: { team1: 1, team2: 0 },
              matchSets: [],
            },
            "not-started": { started: false, finished: false, matchSets: [] },
            "yesterday-match": { started: true, finished: true, matchSets: [] },
          },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await handleGetSamsTicker();

    expect(result.liveMatches).toHaveLength(1);
    expect(result.liveMatches[0]).toMatchObject({
      matchUuid: "live-today",
      team1Name: "VC Müllheim",
      team2Name: "Other Club",
      state: {
        started: true,
        finished: false,
        setPoints: { team1: 1, team2: 0 },
      },
    });
    expect(result.timestamp).toEqual(expect.any(String));
  });

  it("throws when the upstream ticker returns a non-OK status", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL, _init?: RequestInit): Promise<Response> =>
        new Response("forbidden", { status: 403 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(handleGetSamsTicker()).rejects.toThrow(
      "SAMS ticker returned 403",
    );
  });
});
