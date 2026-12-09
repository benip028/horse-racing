import type { CanonicalRace, RaceSurface } from "@/types/racing";
import type { RaceCardRace } from "@/types/analysis";
import { buildRacecardUrl } from "./racecard";
import type { HkjcVenue } from "./parser";

export function raceCardToCanonical(
  card: RaceCardRace,
  odds: Map<number, number>,
  venueCode: HkjcVenue,
): CanonicalRace {
  const surface: RaceSurface =
    card.surface === "all_weather"
      ? "all_weather"
      : card.surface === "turf"
        ? "turf"
        : "unknown";

  return {
    market: card.market ?? "HK",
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
    purse: card.purse,
    entries: card.entries.map((e) => ({
      horseNo: e.horseNo,
      placing: null,
      horse: {
        externalId: e.brandNo || `HK_${card.raceDate}_H${e.horseNo}`,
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
      source: "racecard",
      venueCode,
      horseNamesEn: Object.fromEntries(
        card.entries.map((e) => [e.horseNo, e.horseNameEn ?? e.horseName]),
      ),
      racecardUrl: buildRacecardUrl({
        raceDate: card.raceDate.replace(/-/g, "/"),
        venue: venueCode,
        raceNo: card.raceNo,
      }),
    },
  };
}

export function isRaceCompleted(race: CanonicalRace): boolean {
  return race.entries.some(
    (e) => e.placing != null && e.placing > 0,
  );
}
