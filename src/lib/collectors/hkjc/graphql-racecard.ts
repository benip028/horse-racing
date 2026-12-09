import type { RaceCardEntry, RaceCardRace } from "@/types/analysis";
import type { HkjcVenue } from "./parser";
import type { MeetingVenueCode } from "./meeting-venue";
import {
  activeRunners,
  fetchGraphqlRace,
  type GraphqlRace,
  venueCodeToName,
} from "./graphql";

function parseRating(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function graphqlRaceToCard(
  race: GraphqlRace,
  isoDate: string,
  venueCode: HkjcVenue,
): RaceCardRace {
  const surface = race.raceTrack.description_en
    ?.toUpperCase()
    .includes("ALL WEATHER")
    ? "all_weather"
    : "turf";

  const entries: RaceCardEntry[] = activeRunners(race.runners).map((r) => ({
    horseNo: Number(r.no),
    last6Runs: r.last6run ?? "",
    horseName: r.name_ch?.trim() || r.name_en?.trim() || "",
      horseNameEn: r.name_en?.trim() || null,
    brandNo: r.horse?.code ?? "",
    weight: Number(r.handicapWeight) || 0,
    jockey: r.jockey?.name_ch?.trim() || r.jockey?.name_en?.trim() || "",
    trainer: r.trainer?.name_ch?.trim() || r.trainer?.name_en?.trim() || "",
    draw: Number(r.barrierDrawNumber) || 0,
    rating: parseRating(r.currentRating),
    daysSinceLastRun: null,
    priority: r.priority,
    bestTime: null,
  }));

  return {
    market: "HK",
    venueCode,
    externalId: `HK_${isoDate}_${venueCode}_${race.no}`,
    raceDate: isoDate,
    venue: venueCodeToName(venueCode),
    raceNo: Number(race.no),
    raceName: race.raceName_ch || race.raceName_en,
    raceClass: race.raceClass_ch || race.raceClass_en,
    distanceM: race.distance ?? 0,
    going: race.go_ch || race.go_en || "",
    course: race.raceCourse?.description_ch || race.raceCourse?.displayCode || "",
    surface,
    purse: "",
    entries,
  };
}

export async function fetchRacecardFromGraphql(
  params: { raceDate: string; venue: HkjcVenue; raceNo: number },
): Promise<RaceCardRace | null> {
  const isoDate = params.raceDate.replace(/\//g, "-");
  const result = await fetchGraphqlRace(isoDate, params.venue, params.raceNo);
  if (!result) return null;
  const venueCode = result.meeting.venueCode as HkjcVenue;
  return graphqlRaceToCard(result.race, isoDate, venueCode);
}

export function winOddsFromGraphqlRace(race: GraphqlRace): Map<number, number> {
  const odds = new Map<number, number>();
  for (const r of activeRunners(race.runners)) {
    const val = Number(r.winOdds);
    if (Number.isFinite(val) && val > 0) {
      odds.set(Number(r.no), val);
    }
  }
  return odds;
}

const HORSE_ODDS_QUERY = `
query racing($date: String, $venueCode: String, $oddsTypes: [OddsType], $raceNo: Int) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    pmPools(oddsTypes: $oddsTypes, raceNo: $raceNo) {
      id
      status
      sellStatus
      oddsType
      lastUpdateTime
      guarantee
      minTicketCost
      name_en
      name_ch
      leg {
        number
        races
      }
      cWinSelections {
        composite
        name_ch
        name_en
        starters
      }
      oddsNodes {
        combString
        oddsValue
        hotFavourite
        oddsDropValue
        bankerOdds {
          combString
          oddsValue
        }
      }
    }
  }
}`;

/** 即時獨贏賠率（pmPools WIN）；賽前 runner.winOdds 常為空，以此為準 */
export async function fetchWinOddsFromPmPools(
  params: { raceDate: string; venue: MeetingVenueCode; raceNo: number },
): Promise<Map<number, number>> {
  const isoDate = params.raceDate.replace(/\//g, "-");
  const response = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://racing.hkjc.com",
      Referer: "https://racing.hkjc.com/",
    },
    body: JSON.stringify({
      query: HORSE_ODDS_QUERY,
      variables: {
        date: isoDate,
        venueCode: params.venue,
        raceNo: params.raceNo,
        oddsTypes: ["WIN"],
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) return new Map();

  const json = (await response.json()) as {
    data?: {
      raceMeetings?: Array<{
        pmPools?: Array<{
          oddsType: string;
          oddsNodes?: Array<{ combString: string; oddsValue: string | number }>;
        }>;
      }>;
    };
    errors?: Array<{ message: string }>;
  };

  if (json.errors?.length) return new Map();

  const pools = json.data?.raceMeetings?.[0]?.pmPools ?? [];
  const winPool = pools.find((p) => p.oddsType === "WIN");
  const odds = new Map<number, number>();

  for (const node of winPool?.oddsNodes ?? []) {
    const horseNo = Number(node.combString);
    const val = Number(node.oddsValue);
    if (Number.isFinite(horseNo) && horseNo > 0 && Number.isFinite(val) && val > 0) {
      odds.set(horseNo, val);
    }
  }

  return odds;
}

export async function fetchWinOddsFromGraphql(
  params: { raceDate: string; venue: MeetingVenueCode; raceNo: number },
): Promise<Map<number, number>> {
  const isoDate = params.raceDate.replace(/\//g, "-");
  const result = await fetchGraphqlRace(isoDate, params.venue, params.raceNo);
  if (!result) return new Map();
  return winOddsFromGraphqlRace(result.race);
}
