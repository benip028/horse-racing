import type { CanonicalRace } from "@/types/racing";
import {
  buildHkjcUrl,
  fetchHkjcHtml,
  isNoRaceInfo,
  parseHkjcRacePage,
  type HkjcVenue,
} from "./parser";
import { fetchRacecard, fetchWinOddsMap } from "./racecard";
import {
  isRaceCompleted,
  raceCardToCanonical,
} from "./racecard-canonical";
import { raceExistsInMeeting } from "./graphql";

async function fetchCompletedResults(
  params: { raceDate: string; venue: HkjcVenue; raceNo: number },
): Promise<CanonicalRace | null> {
  for (const lang of ["zh", "en"] as const) {
    try {
      const html = await fetchHkjcHtml(buildHkjcUrl({ ...params, lang }));
      if (isNoRaceInfo(html)) continue;
      const race = parseHkjcRacePage(html, params);
      if (race && isRaceCompleted(race)) {
        return race;
      }
    } catch {
      /* try next language */
    }
  }
  return null;
}

export async function fetchRaceUnified(
  date: string,
  venue: HkjcVenue,
  raceNo: number,
): Promise<CanonicalRace | null> {
  const params = { raceDate: date, venue, raceNo };
  const isoDate = date.replace(/\//g, "-");

  const exists = await raceExistsInMeeting(isoDate, venue, raceNo);
  if (!exists) return null;

  const resultsRace = await fetchCompletedResults(params);
  if (resultsRace && isRaceCompleted(resultsRace)) {
    return resultsRace;
  }

  const card = await fetchRacecard(params);
  if (card && card.entries.length > 0) {
    const odds = await fetchWinOddsMap(params);
    const cardRace = raceCardToCanonical(card, odds, venue);
    if (
      !resultsRace ||
      cardRace.entries.length > resultsRace.entries.length
    ) {
      return cardRace;
    }
    return resultsRace;
  }

  return resultsRace;
}
