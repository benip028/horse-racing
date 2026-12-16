import type { CanonicalRace } from "@/types/racing";
import type { MarketCode } from "@/types/racing";

/** 從 external_id 解析：`{market}_{YYYY-MM-DD}_{venueCode}_{raceNo}` */
export function parseRaceExternalId(externalId: string): {
  market: string;
  raceDate: string;
  venueCode: string;
  raceNo: number;
} | null {
  const match = /^([A-Z]{2})_(\d{4}-\d{2}-\d{2})_([^_]+)_(\d+)$/.exec(externalId.trim());
  if (!match) return null;
  const raceNo = Number(match[4]);
  if (!Number.isFinite(raceNo) || raceNo < 1) return null;
  return {
    market: match[1],
    raceDate: match[2],
    venueCode: match[3],
    raceNo,
  };
}

export function venueNameToCode(venue: string, fallback?: string): string {
  const v = venue.trim();
  if (v === "Happy Valley" || v === "HV" || v.includes("跑馬")) return "HV";
  if (v === "Sha Tin" || v === "ST" || v.includes("沙田")) return "ST";
  if (fallback && fallback.length > 0) return fallback;
  return v.slice(0, 8) || "UNK";
}

export function buildRaceExternalId(
  market: MarketCode | string,
  raceDate: string,
  venueCode: string,
  raceNo: number,
): string {
  const iso = raceDate.slice(0, 10);
  return `${market}_${iso}_${venueCode}_${raceNo}`;
}

export function resolveRaceVenueCode(race: CanonicalRace): string {
  const fromId = parseRaceExternalId(race.externalId);
  if (fromId?.venueCode) return fromId.venueCode;
  return venueNameToCode(race.venue);
}

/** 寫入前統一 external_id，避免同一場因格式差異變成多列 */
export function canonicalizeRace(race: CanonicalRace): CanonicalRace {
  const venueCode = resolveRaceVenueCode(race);
  const externalId = buildRaceExternalId(
    race.market,
    race.raceDate,
    venueCode,
    race.raceNo,
  );
  if (externalId === race.externalId) return race;
  return { ...race, externalId };
}