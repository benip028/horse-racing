import type { HorseScoreInput, JockeyStats, RaceContext } from "@/types/analysis";
import { parseClassNumber } from "./features";
import type { V38Config } from "./v38-config";
import { mergeV38Config } from "./v38-config";

export type { RaceContext };

const NEW_JOCKEY_MAX_RIDES = 10;

export function isStraightCourse(
  course: string,
  distanceM: number,
  venue: string,
): boolean {
  const c = course.toLowerCase();
  if (c.includes("straight")) return true;

  const v = venue.toUpperCase();
  const isShaTin = v.includes("SHA TIN") || v === "ST";
  if (isShaTin && distanceM <= 1000) return true;

  return false;
}

export function isWetSlowGoing(going: string): boolean {
  const g = going.toUpperCase();
  return (
    g.includes("WET") ||
    g.includes("SLOW") ||
    g.includes("HEAVY") ||
    g.includes("SOFT") ||
    g.includes("YIELD")
  );
}

export function isDirtOrAllWeather(surface: string): boolean {
  const s = surface.toLowerCase();
  return s === "dirt" || s === "all_weather" || s === "synthetic";
}

export function isGriffinOrDebutHeavy(
  raceClass: string,
  horses: HorseScoreInput[],
): boolean {
  const rc = raceClass.toLowerCase();
  if (rc.includes("griffin") || rc.includes("新馬")) return true;
  if (horses.length === 0) return false;
  const noForm = horses.filter((h) => h.last6Runs.length === 0).length;
  return noForm / horses.length >= 0.5;
}

export function fieldHasNewJockey(
  horses: HorseScoreInput[],
  jockeyStats: Map<string, JockeyStats>,
): boolean {
  return horses.some((h) => {
    const stat = jockeyStats.get(h.jockey);
    return !stat || stat.rides < NEW_JOCKEY_MAX_RIDES;
  });
}

export function computeRaceContext(
  params: {
    raceClass?: string;
    course: string;
    distanceM: number;
    venue: string;
    going: string;
    surface: string;
    horses: HorseScoreInput[];
  },
  jockeyStats: Map<string, JockeyStats>,
  config?: Partial<V38Config> | null,
): RaceContext {
  const cfg = mergeV38Config(config);
  const labels: string[] = [];
  let upsetMultiplier = 1.0;

  const isStraight = isStraightCourse(
    params.course,
    params.distanceM,
    params.venue,
  );
  if (isStraight) {
    labels.push("直路賽（檔位影響低、前速優先）");
  }

  const classNum = parseClassNumber(params.raceClass ?? "");
  const griffin = isGriffinOrDebutHeavy(
    params.raceClass ?? "",
    params.horses,
  );
  const wetSlow = isWetSlowGoing(params.going);
  const dirtAwt = isDirtOrAllWeather(params.surface);

  const goingLabel = params.going?.trim() || "場地待公布";
  if (dirtAwt) {
    labels.push(`跑道：全天候／泥地 · ${goingLabel}`);
  } else {
    labels.push(`跑道：草地 · ${goingLabel}`);
  }
  const newJockey = fieldHasNewJockey(params.horses, jockeyStats);

  if (griffin) {
    upsetMultiplier *= cfg.upsetGriffin;
    labels.push(`新馬/少仗（爆冷 ×${cfg.upsetGriffin.toFixed(2)}）`);
  }

  if (classNum === 5) {
    if (wetSlow && dirtAwt && newJockey) {
      upsetMultiplier *= cfg.upsetWetDirtNewJockey;
      labels.push(
        `第五班+泥地濕慢+新騎師（爆冷 ×${cfg.upsetWetDirtNewJockey.toFixed(2)}）`,
      );
    } else {
      upsetMultiplier *= cfg.upsetClass5;
      labels.push(`第五班讓磅（爆冷 ×${cfg.upsetClass5.toFixed(2)}）`);
    }
  } else if (classNum === 2) {
    upsetMultiplier *= cfg.upsetClass2;
    labels.push(`第二班讓磅（爆冷 ×${cfg.upsetClass2.toFixed(2)}）`);
  } else if (classNum != null && classNum >= 4) {
    labels.push(`第${classNum}班（略增冷門權重）`);
    upsetMultiplier *= 1 + (cfg.upsetClass5 - 1) * 0.35;
  }

  if (dirtAwt && classNum != null && classNum >= 4) {
    upsetMultiplier *= cfg.upsetAwtExtra;
    labels.push(
      `泥地／AWT ${classNum}班（額外爆冷 ×${cfg.upsetAwtExtra.toFixed(2)}）`,
    );
  }

  upsetMultiplier = Math.round(upsetMultiplier * 1000) / 1000;

  const effectiveLongshotMin = Math.min(
    0.25,
    cfg.longshotMin * upsetMultiplier,
  );
  const effectiveLongshotMinLong = Math.min(
    0.3,
    cfg.longshotMinLong * upsetMultiplier,
  );

  const tierceUpsetWeight =
    upsetMultiplier > 1.05
      ? Math.min(1, cfg.tierceUpsetWeight * (upsetMultiplier - 1) * 2)
      : 0;

  const summary =
    upsetMultiplier > 1.01
      ? `本場爆冷係數 ${upsetMultiplier.toFixed(2)}${labels.length ? `（${labels.filter((l) => l.includes("爆冷")).join("、") || labels[0]}）` : ""}`
      : isStraight
        ? "直路賽模式 · 爆冷係數 1.00"
        : "爆冷係數 1.00（一般場次）";

  return {
    isStraight,
    isAwt: dirtAwt,
    upsetMultiplier,
    effectiveLongshotMin,
    effectiveLongshotMinLong,
    tierceUpsetWeight,
    labels,
    summary,
  };
}
