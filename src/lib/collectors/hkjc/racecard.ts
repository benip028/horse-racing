import * as cheerio from "cheerio";
import type { RaceCardEntry, RaceCardRace } from "@/types/analysis";
import { fetchHkjcHtml, type HkjcVenue } from "./parser";
import type { MeetingVenueCode } from "./meeting-venue";
import {
  fetchRacecardFromGraphql,
  fetchWinOddsFromGraphql,
  fetchWinOddsFromPmPools,
} from "./graphql-racecard";

const RACECARD_URL_ZH =
  "https://racing.hkjc.com/racing/information/chinese/Racing/RaceCard.aspx";

const RACECARD_URL_EN =
  "https://racing.hkjc.com/racing/information/English/Racing/RaceCard.aspx";

const ODDS_URL =
  "https://racing.hkjc.com/racing/information/chinese/Racing/WinOdds.aspx";
export function buildRacecardUrl(params: {
  raceDate: string;
  venue: HkjcVenue;
  raceNo: number;
  lang?: "zh" | "en";
}): string {
  const base = params.lang === "en" ? RACECARD_URL_EN : RACECARD_URL_ZH;
  const url = new URL(base);  url.searchParams.set("RaceDate", params.raceDate);
  url.searchParams.set("Racecourse", params.venue);
  url.searchParams.set("RaceNo", String(params.raceNo));
  return url.toString();
}

export function buildOddsUrl(params: {
  raceDate: string;
  venue: MeetingVenueCode;
  raceNo: number;
}): string {
  const url = new URL(ODDS_URL);
  url.searchParams.set("RaceDate", params.raceDate);
  url.searchParams.set("Racecourse", params.venue);
  url.searchParams.set("RaceNo", String(params.raceNo));
  return url.toString();
}

function parseLast6(raw: string): string {
  return raw.trim();
}

function parseRunsArray(raw: string): number[] {
  return raw
    .split("/")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function parseRacecardPage(
  html: string,
  params: { raceDate: string; venue: HkjcVenue; raceNo: number },
): RaceCardRace | null {
  const $ = cheerio.load(html);
  const pageText = $("body").text();

  if (pageText.includes("No information")) return null;

  const headerMatch = pageText.match(
    /Race\s+\d+\s*-\s*(.+?)Wednesday|Thursday|Friday|Saturday|Sunday/i,
  );
  const metaMatch = pageText.match(
    /(Turf|All Weather)[^,]*,\s*"([^"]+)"\s*Course,\s*(\d+)M/i,
  );
  const classMatch = pageText.match(/Class\s+(\d+)/i);
  const goingMatch = pageText.match(/Going\s*:\s*([A-Z\s]+?)(?:Course|Prize)/i);

  const entries: RaceCardEntry[] = [];

  $("table").each((_, table) => {
    const header = $(table).find("tr").first().text();
    const isEn =
      header.includes("Horse No.") && header.includes("Last 6 Runs");
    const isZh = header.includes("馬匹") || header.includes("馬號");
    if (!isEn && !isZh) return;

    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((___, cell) => $(cell).text().replace(/\s+/g, " ").trim())
          .get();

        if (cells.length < 10) return;

        const horseNo = Number(cells[0]);
        if (!Number.isFinite(horseNo) || horseNo <= 0) return;

        if (isEn) {
          if (cells.length < 12) return;
          entries.push({
            horseNo,
            last6Runs: parseLast6(cells[1] ?? ""),
            horseName: cells[3] ?? "",
            brandNo: cells[4] ?? "",
            weight: Number(cells[5]) || 0,
            jockey: cells[6]?.replace(/\s*\(-\d+\)/, "").trim() ?? "",
            trainer: cells[9] ?? "",
            draw: Number(cells[8]) || 0,
            rating: Number(cells[12]) || null,
            daysSinceLastRun: Number(cells[cells.length - 4]) || null,
            priority: cells[cells.length - 5] ?? null,
            bestTime: cells[15] ?? null,
          });
        } else {
          entries.push({
            horseNo,
            last6Runs: parseLast6(cells[1] ?? ""),
            horseName: cells[2] ?? "",
            brandNo: cells[3] ?? "",
            weight: Number(cells[4]) || 0,
            jockey: cells[5]?.replace(/\s*\(-\d+\)/, "").trim() ?? "",
            trainer: cells[8] ?? "",
            draw: Number(cells[7]) || 0,
            rating: Number(cells[11]) || null,
            daysSinceLastRun: null,
            priority: cells[cells.length - 4] ?? null,
            bestTime: cells[14] ?? null,
          });
        }
      });
  });
  if (entries.length === 0) return null;

  const venueName = params.venue === "ST" ? "Sha Tin" : "Happy Valley";
  const isoDate = params.raceDate.replace(/\//g, "-");

  return {
    market: "HK",
    externalId: `HK_${isoDate}_${params.venue}_${params.raceNo}`,
    raceDate: isoDate,
    venue: venueName,
    raceNo: params.raceNo,
    raceName: headerMatch?.[1]?.trim() ?? `Race ${params.raceNo}`,
    raceClass: classMatch ? `Class ${classMatch[1]}` : "",
    distanceM: metaMatch ? Number(metaMatch[3]) : 0,
    going: goingMatch?.[1]?.trim() ?? "",
    course: metaMatch?.[2] ?? "",
    surface: pageText.toUpperCase().includes("ALL WEATHER")
      ? "all_weather"
      : "turf",
    purse: "",
    entries,
  };
}

export async function fetchWinOddsMap(
  params: { raceDate: string; venue: MeetingVenueCode; raceNo: number },
): Promise<Map<number, number>> {
  try {
    const pmOdds = await fetchWinOddsFromPmPools(params);
    if (pmOdds.size > 0) return pmOdds;
  } catch {
    /* fallback */
  }

  try {
    const gqlOdds = await fetchWinOddsFromGraphql(params);
    if (gqlOdds.size > 0) return gqlOdds;
  } catch {
    /* fallback */
  }

  const odds = new Map<number, number>();
  if (params.venue !== "ST" && params.venue !== "HV") {
    return odds;
  }
  try {
    const html = await fetchHkjcHtml(
      buildOddsUrl({ ...params, venue: params.venue as HkjcVenue }),
    );
    const $ = cheerio.load(html);

    $("table tr").each((_, row) => {
      const cells = $(row)
        .find("td")
        .map((__, cell) => $(cell).text().trim())
        .get();
      if (cells.length < 2) return;
      const horseNo = Number(cells[0]);
      const val = Number(cells[cells.length - 1]?.replace(/,/g, ""));
      if (Number.isFinite(horseNo) && Number.isFinite(val)) {
        odds.set(horseNo, val);
      }
    });
  } catch {
    // odds page optional
  }
  return odds;
}

export function parseRunsFromCard(last6: string): number[] {
  return parseRunsArray(last6);
}

export async function fetchRacecard(
  params: { raceDate: string; venue: HkjcVenue; raceNo: number },
): Promise<RaceCardRace | null> {
  try {
    const gqlCard = await fetchRacecardFromGraphql(params);
    if (gqlCard && gqlCard.entries.length > 0) {
      return gqlCard;
    }
  } catch {
    /* fallback to HTML */
  }

  for (const lang of ["zh", "en"] as const) {
    try {
      const html = await fetchHkjcHtml(
        buildRacecardUrl({ ...params, lang }),
      );
      const card = parseRacecardPage(html, params);
      if (card && card.entries.length > 0) return card;
    } catch {
      /* try next language */
    }
  }

  return null;
}