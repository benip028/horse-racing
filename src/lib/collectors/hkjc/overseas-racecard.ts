import type { MarketCode, CanonicalRace, RaceSurface } from "@/types/racing";
import type { RaceCardRace } from "@/types/analysis";
import {
  activeRunners,
  type GraphqlMeeting,
  type GraphqlRace,
} from "./graphql";
import type { MeetingVenueCode } from "./meeting-venue";

function parseSurfaceFromTrack(trackCh: string, trackEn: string): RaceSurface {
  const t = `${trackCh} ${trackEn}`.toUpperCase();
  if (t.includes("ALL WEATHER") || t.includes("AW")) return "all_weather";
  if (t.includes("DIRT") || t.includes("泥")) return "dirt";
  if (t.includes("TURF") || t.includes("草")) return "turf";
  return "unknown";
}

function overseasVenueLabel(meeting: GraphqlMeeting): string {
  const country = meeting.country?.namech || meeting.country?.nameen || "海外";
  const course =
    meeting.races[0]?.raceCourse?.description_ch ||
    meeting.races[0]?.raceCourse?.displayCode ||
    meeting.venueCode;
  return `${country} · ${course}`;
}

function overseasMarket(meeting: GraphqlMeeting): MarketCode {
  const code = meeting.country?.code?.toUpperCase();
  if (code === "JP" || code === "JPN") return "JP";
  return "JP";
}

function runnerBrandNo(
  venueCode: string,
  isoDate: string,
  horseCode: string,
  horseNo: number,
): string {
  const brand = horseCode?.trim();
  if (brand) return brand;
  return `OVS_${venueCode}_${isoDate}_H${horseNo}`;
}

export function graphqlMeetingRaceToCard(
  meeting: GraphqlMeeting,
  race: GraphqlRace,
  isoDate: string,
): RaceCardRace {
  const venueCode = meeting.venueCode as MeetingVenueCode;
  const market = overseasMarket(meeting);
  const venue = overseasVenueLabel(meeting);
  const surfaceRaw = parseSurfaceFromTrack(
    race.raceTrack?.description_ch ?? "",
    race.raceTrack?.description_en ?? "",
  );
  const surface: RaceCardRace["surface"] =
    surfaceRaw === "synthetic" ? "unknown" : surfaceRaw;

  const entries = activeRunners(race.runners).map((r) => ({
    horseNo: Number(r.no),
    last6Runs: r.last6run ?? "",
    horseName: r.name_ch?.trim() || r.name_en?.trim() || "",
    horseNameEn: r.name_en?.trim() || null,
    brandNo: runnerBrandNo(venueCode, isoDate, r.horse?.code ?? "", Number(r.no)),
    weight: Number(r.handicapWeight) || 0,
    jockey: r.jockey?.name_ch?.trim() || r.jockey?.name_en?.trim() || "",
    trainer: r.trainer?.name_ch?.trim() || r.trainer?.name_en?.trim() || "",
    draw: Number(r.barrierDrawNumber) || 0,
    rating: null,
    daysSinceLastRun: null,
    priority: r.priority,
    bestTime: null,
  }));

  return {
    market,
    externalId: `${market}_${isoDate}_${venueCode}_${race.no}`,
    raceDate: isoDate,
    venue,
    raceNo: Number(race.no),
    raceName: race.raceName_ch || race.raceName_en || "",
    raceClass: race.raceClass_ch || race.raceClass_en || "",
    distanceM: race.distance ?? 0,
    going: race.go_ch || race.go_en || "",
    course: race.raceCourse?.description_ch || race.raceCourse?.displayCode || "",
    surface,
    purse: "",
    entries,
    venueCode,
    countryCode: meeting.country?.code ?? null,
  };
}

export function overseasCardToCanonical(
  card: RaceCardRace,
  odds: Map<number, number>,
): CanonicalRace {
  const surface: RaceSurface =
    card.surface === "dirt"
      ? "dirt"
      : card.surface === "turf"
        ? "turf"
        : card.surface === "all_weather"
          ? "all_weather"
          : "unknown";

  return {
    market: card.market,
    externalId: card.externalId,
    raceDate: card.raceDate,
    venue: card.venue,
    raceNo: card.raceNo,
    raceName: card.raceName,
    raceClass: card.raceClass,
    distanceM: card.distanceM || null,
    surface,
    going: card.going,
    course: card.course,
    raceType: "flat",
    breed: "thoroughbred",
    entries: card.entries.map((e) => ({
      horseNo: e.horseNo,
      placing: null,
      horse: {
        externalId: e.brandNo || `${card.market}_${card.raceDate}_H${e.horseNo}`,
        name: e.horseName,
      },
      jockey: e.jockey,
      trainer: e.trainer,
      actualWeight: e.weight || null,
      declaredWeight: null,
      draw: e.draw || null,
      lbw: null,
      runningPosition: null,
      finishTime: null,
      winOdds: odds.get(e.horseNo) ?? null,
      rating: e.rating ?? null,
    })),
    dividends: [],
    rawMetadata: {
      source: "hkjc_overseas_graphql",
      dataTier: "phase_a_pools",
      venueCode: card.venueCode,
      countryCode: card.countryCode,
      betUrl: `https://bet.hkjc.com/ch/racing/win/${card.raceDate}/${card.venueCode}/${card.raceNo}`,
      analysisTier: "phase_a",
    },
  };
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