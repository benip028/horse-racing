import * as cheerio from "cheerio";
import { subDays, parse, isAfter, isValid } from "date-fns";
import type { CanonicalDividend, CanonicalRace } from "@/types/racing";

const RESULTS_BASE_EN =
  "https://racing.hkjc.com/racing/information/English/Racing/LocalResults.aspx";
const RESULTS_BASE_ZH =
  "https://racing.hkjc.com/racing/information/chinese/Racing/LocalResults.aspx";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export type HkjcVenue = "ST" | "HV";

export interface HkjcRaceParams {
  raceDate: string;
  venue: HkjcVenue;
  raceNo: number;
  lang?: "en" | "zh";
}

export function buildHkjcUrl(params: HkjcRaceParams): string {
  const base = params.lang === "zh" ? RESULTS_BASE_ZH : RESULTS_BASE_EN;
  const url = new URL(base);
  url.searchParams.set("RaceDate", params.raceDate);
  url.searchParams.set("Racecourse", params.venue);
  url.searchParams.set("RaceNo", String(params.raceNo));
  return url.toString();
}

export async function fetchHkjcHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9,zh-TW;q=0.8",
    },
    next: { revalidate: 0 },
  });

  if (!response.ok) {
    throw new Error(`HKJC fetch failed: ${response.status} ${url}`);
  }

  return response.text();
}

function hkTodayDate(): Date {
  const iso = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Hong_Kong",
  });
  return parse(iso, "yyyy-MM-dd", new Date());
}

/**
 * @param sinceDate ISO YYYY-MM-DD — 增量模式時納入馬會下拉內所有「晚於此日」的賽馬日（不受 daysBack 窗口截斷）
 */
export function parseAvailableDates(
  html: string,
  daysBack = 7,
  sinceDate?: string | null,
): string[] {
  const $ = cheerio.load(html);
  let cutoff = subDays(hkTodayDate(), daysBack);
  if (sinceDate) {
    const since = parse(sinceDate, "yyyy-MM-dd", new Date());
    if (isValid(since)) {
      cutoff = since;
    }
  }
  const dates: string[] = [];

  $("select option").each((_, el) => {
    const text = $(el).text().trim();
    const parsed = parse(text, "dd/MM/yyyy", new Date());
    if (isValid(parsed) && isAfter(parsed, cutoff)) {
      const formatted = `${parsed.getFullYear()}/${String(parsed.getMonth() + 1).padStart(2, "0")}/${String(parsed.getDate()).padStart(2, "0")}`;
      dates.push(formatted);
    }
  });

  return [...new Set(dates)].sort((a, b) => {
    const da = parse(a.replace(/\//g, "-"), "yyyy-MM-dd", new Date());
    const db = parse(b.replace(/\//g, "-"), "yyyy-MM-dd", new Date());
    return db.getTime() - da.getTime();
  });
}

function parseHorseField(raw: string): { name: string; externalId: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.+?)\(([A-Z]\d+)\)$/);
  if (match) {
    return { name: match[1].trim(), externalId: match[2] };
  }
  return { name: trimmed, externalId: trimmed };
}

function isResultsHeader(headers: string[]): boolean {
  const joined = headers.join(" ");
  const isEn =
    joined.includes("pla.") ||
    joined.includes("horse no.") ||
    joined.includes("horse");
  const isZh = joined.includes("名次") || joined.includes("馬號");
  return isEn || isZh;
}

function parseDistance(text: string): number | null {
  const match = text.match(/(\d+)\s*M/i);
  return match ? Number(match[1]) : null;
}

function parseSurface(text: string): CanonicalRace["surface"] {
  const upper = text.toUpperCase();
  if (upper.includes("TURF")) return "turf";
  if (upper.includes("ALL WEATHER") || upper.includes("AW")) return "all_weather";
  if (upper.includes("DIRT")) return "dirt";
  return "unknown";
}

function parseNumber(value: string): number | null {
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned || cleaned === "---" || cleaned === "-") return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function extractRaceMeta($: cheerio.CheerioAPI): {
  raceName?: string;
  raceClass?: string;
  distanceM: number | null;
  going?: string;
  course?: string;
  purse?: string;
  sectionalTimes: number[];
  winningTime?: string;
} {
  const pageText = $("body").text();
  let raceName: string | undefined;
  let raceClass: string | undefined;
  let distanceM: number | null = null;
  let going: string | undefined;
  let course: string | undefined;
  let purse: string | undefined;
  const sectionalTimes: number[] = [];
  let winningTime: string | undefined;

  $("table").each((_, table) => {
    const text = $(table).text();
    if (text.includes("RACE ") && text.includes("Class")) {
      const raceMatch = text.match(/RACE\s+(\d+)/i);
      if (raceMatch) raceName = `Race ${raceMatch[1]}`;

      const classMatch = text.match(/Class\s+[\dA-Z]+[^|]*/i);
      if (classMatch) raceClass = classMatch[0].trim();

      distanceM = parseDistance(text);

      const goingMatch = text.match(/Going\s*:\s*([A-Z\s]+?)(?:Course|$)/i);
      if (goingMatch) going = goingMatch[1].trim();

      const courseMatch = text.match(/Course\s*:\s*([^|]+?)(?:HK\$|Time|$)/i);
      if (courseMatch) course = courseMatch[1].trim();

      const purseMatch = text.match(/HK\$\s*([\d,]+)/i);
      if (purseMatch) purse = `HK$ ${purseMatch[1]}`;
    }
  });

  const sectionalMatch = pageText.match(
    /Sectional Time\s*:\s*([\d.\s()]+)/i,
  );
  if (sectionalMatch) {
    const times = sectionalMatch[1].match(/\d+\.\d+/g);
    if (times) {
      sectionalTimes.push(...times.map(Number));
    }
  }

  const finishMatch = pageText.match(/\(1:([\d:.]+)\)/);
  if (finishMatch) {
    winningTime = `1:${finishMatch[1]}`;
  }

  return {
    raceName,
    raceClass,
    distanceM,
    going,
    course,
    purse,
    sectionalTimes,
    winningTime,
  };
}

function cleanCellText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function parseRunningPosition(value: string): string | null {
  const cleaned = cleanCellText(value);
  if (!cleaned || cleaned === "---") return null;
  const positions = cleaned.match(/\d+/g);
  return positions && positions.length > 0 ? positions.join(" ") : cleaned;
}

function parseResultsTable($: cheerio.CheerioAPI): CanonicalRace["entries"] {
  const entries: CanonicalRace["entries"] = [];

  $("table").each((_, table) => {
    const headers = $(table)
      .find("tr")
      .first()
      .find("td, th")
      .map((__, cell) => $(cell).text().trim().toLowerCase())
      .get();

    if (!isResultsHeader(headers)) {
      return;
    }

    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((___, cell) => cleanCellText($(cell).text()))
          .get();

        if (cells.length < 8) return;

        const placing = parseNumber(cells[0]);
        const horseNo = parseNumber(cells[1]);
        if (horseNo === null) return;

        const horse = parseHorseField(cells[2]);
        const jockey = cells[3] ?? "";
        const trainer = cells[4] ?? "";

        entries.push({
          horseNo,
          placing: placing !== null ? Math.round(placing) : null,
          horse: {
            externalId: horse.externalId,
            name: horse.name,
          },
          jockey,
          trainer,
          actualWeight: parseNumber(cells[5] ?? ""),
          declaredWeight: parseNumber(cells[6] ?? ""),
          draw: parseNumber(cells[7] ?? ""),
          lbw: cells[8] && cells[8] !== "---" ? cells[8] : null,
          runningPosition: parseRunningPosition(cells[9] ?? ""),
          finishTime: cells[10] && cells[10] !== "---" ? cells[10] : null,
          winOdds: parseNumber(cells[11] ?? ""),
        });
      });
  });

  return entries;
}

function parseDividends($: cheerio.CheerioAPI): CanonicalDividend[] {
  const dividends: CanonicalDividend[] = [];

  $("table").each((_, table) => {
    const headerText = $(table).find("tr").first().text();
    if (!headerText.includes("Pool") || !headerText.includes("Dividend")) {
      return;
    }

    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((___, cell) => $(cell).text().trim())
          .get();

        if (cells.length < 3) return;

        dividends.push({
          pool: cells[0],
          winningCombination: cells[1],
          dividend: parseNumber(cells[2]),
        });
      });
  });

  return dividends;
}

function parseIncidents($: cheerio.CheerioAPI): Map<number, string> {
  const incidents = new Map<number, string>();

  $("table").each((_, table) => {
    const headerText = $(table).find("tr").first().text();
    if (!headerText.includes("Incident")) return;

    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((___, cell) => $(cell).text().trim())
          .get();

        if (cells.length < 4) return;
        const horseNo = parseNumber(cells[1]);
        if (horseNo !== null) {
          incidents.set(horseNo, cells[3]);
        }
      });
  });

  return incidents;
}

export function parseHkjcRacePage(
  html: string,
  params: HkjcRaceParams,
): CanonicalRace | null {
  const $ = cheerio.load(html);
  const entries = parseResultsTable($);

  if (entries.length === 0) {
    return null;
  }

  const meta = extractRaceMeta($);
  const incidents = parseIncidents($);
  const dividends = parseDividends($);

  const enrichedEntries = entries.map((entry) => ({
    ...entry,
    incident: incidents.get(entry.horseNo) ?? null,
  }));

  const venueName = params.venue === "ST" ? "Sha Tin" : "Happy Valley";
  const isoDate = params.raceDate.replace(/\//g, "-");

  return {
    market: "HK",
    externalId: `HK_${isoDate}_${params.venue}_${params.raceNo}`,
    raceDate: isoDate,
    venue: venueName,
    raceNo: params.raceNo,
    raceName: meta.raceName,
    raceClass: meta.raceClass,
    distanceM: meta.distanceM,
    surface: meta.course ? parseSurface(meta.course) : "turf",
    going: meta.going,
    course: meta.course,
    raceType: "flat",
    breed: "thoroughbred",
    purse: meta.purse,
    sectionalTimes:
      meta.sectionalTimes.length > 0 ? meta.sectionalTimes : undefined,
    winningTime: meta.winningTime,
    entries: enrichedEntries,
    dividends,
    rawMetadata: {
      sourceUrl: buildHkjcUrl(params),
      venueCode: params.venue,
    },
  };
}

export function hasRaceData(html: string): boolean {
  const $ = cheerio.load(html);
  const pageText = $("body").text();
  return (
    (pageText.includes("Pla.") && pageText.includes("Horse No.")) ||
    (pageText.includes("名次") && pageText.includes("馬號"))
  );
}

export function isNoRaceInfo(html: string): boolean {
  return html.includes("No information") || html.includes("沒有相關資料");
}
