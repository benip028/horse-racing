export type MarketCode = "HK" | "JP" | "UK" | "IE" | "US" | "AU" | "AE" | "TR";

export type RaceSurface =
  | "turf"
  | "dirt"
  | "synthetic"
  | "all_weather"
  | "unknown";

export type RaceType = "flat" | "hurdle" | "chase" | "nh_flat" | "unknown";

export type BreedType = "thoroughbred" | "arabian" | "unknown";

export interface CanonicalHorse {
  externalId: string;
  name: string;
  sire?: string;
  dam?: string;
}

export interface CanonicalEntry {
  horseNo: number;
  placing: number | null;
  horse: CanonicalHorse;
  jockey: string;
  trainer: string;
  actualWeight: number | null;
  declaredWeight: number | null;
  draw: number | null;
  lbw: string | null;
  runningPosition: string | null;
  finishTime: string | null;
  winOdds: number | null;
  incident?: string | null;
  /** HKJC 评分（排位表） */
  rating?: number | null;
}

export interface CanonicalDividend {
  pool: string;
  winningCombination: string;
  dividend: number | null;
}

export interface CanonicalRace {
  market: MarketCode;
  externalId: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  raceName?: string;
  raceClass?: string;
  distanceM: number | null;
  surface: RaceSurface;
  going?: string;
  course?: string;
  raceType: RaceType;
  breed: BreedType;
  purse?: string;
  sectionalTimes?: number[];
  winningTime?: string;
  entries: CanonicalEntry[];
  dividends: CanonicalDividend[];
  rawMetadata?: Record<string, unknown>;
}

export interface SyncResult {
  market: MarketCode;
  status: "success" | "failed";
  racesProcessed: number;
  entriesProcessed: number;
  errors: string[];
  durationMs: number;
}

export interface MarketInfo {
  code: MarketCode;
  nameEn: string;
  nameZh: string;
  enabled: boolean;
  lastSyncedAt: string | null;
  raceCount: number;
}
