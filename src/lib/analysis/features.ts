import { createServerClient } from "@/lib/supabase/server";
import type {
  DrawBiasStats,
  JockeyStats,
  JockeyTier,
  PaceForecast,
  RunningStyle,
} from "@/types/analysis";

export function getDistanceClass(distanceM: number): "sprint" | "mile" | "long" {
  if (distanceM <= 1400) return "sprint";
  if (distanceM <= 2000) return "mile";
  return "long";
}

export function inferRunningStyle(last6: number[]): RunningStyle {
  if (last6.length === 0) return "unknown";
  const avg = last6.reduce((a, b) => a + b, 0) / last6.length;
  const frontCount = last6.filter((p) => p <= 3).length;
  const backCount = last6.filter((p) => p >= 8).length;
  if (frontCount >= 3) return "front";
  if (backCount >= 3) return "back";
  if (avg <= 5) return "mid";
  return "back";
}

function tierFromRates(winRate: number, top3Rate: number): JockeyTier {
  if (winRate >= 0.12 || top3Rate >= 0.35) return "top";
  if (winRate >= 0.06 || top3Rate >= 0.2) return "good";
  return "normal";
}

export async function loadJockeyStats(
  jockeyNames: string[],
): Promise<Map<string, JockeyStats>> {
  const supabase = createServerClient();
  const map = new Map<string, JockeyStats>();

  for (const name of jockeyNames) {
    map.set(name, {
      name,
      rides: 0,
      wins: 0,
      top3: 0,
      winRate: 0,
      top3Rate: 0,
      tier: "normal",
    });
  }

  if (!supabase || jockeyNames.length === 0) return map;

  const { data: jockeys } = await supabase
    .from("jockeys")
    .select("id, name")
    .eq("market", "HK")
    .in("name", jockeyNames);

  if (!jockeys?.length) return map;

  const ids = jockeys.map((j) => j.id);
  const { data: entries } = await supabase
    .from("race_entries")
    .select("jockey_id, finish_placing")
    .in("jockey_id", ids)
    .not("finish_placing", "is", null);

  const byId = new Map(jockeys.map((j) => [j.id, j.name]));

  for (const entry of entries ?? []) {
    const jName = byId.get(entry.jockey_id);
    if (!jName) continue;
    const stat = map.get(jName)!;
    stat.rides++;
    if (entry.finish_placing === 1) stat.wins++;
    if (entry.finish_placing && entry.finish_placing <= 3) stat.top3++;
  }

  for (const stat of map.values()) {
    if (stat.rides > 0) {
      stat.winRate = stat.wins / stat.rides;
      stat.top3Rate = stat.top3 / stat.rides;
    }
    stat.tier = tierFromRates(stat.winRate, stat.top3Rate);
  }

  return map;
}

export async function loadDrawBias(
  venue: string,
  distanceM: number,
): Promise<DrawBiasStats> {
  const supabase = createServerClient();
  const empty: DrawBiasStats = {
    band_1_4: 0.25,
    band_5_8: 0.25,
    band_9_14: 0.2,
    bias: "neutral",
  };

  if (!supabase) return empty;

  const distMin = distanceM - 200;
  const distMax = distanceM + 200;

  const { data: races } = await supabase
    .from("races")
    .select("id")
    .eq("venue", venue)
    .gte("distance_m", distMin)
    .lte("distance_m", distMax);

  if (!races?.length) return empty;

  const raceIds = races.map((r) => r.id);
  const { data: entries } = await supabase
    .from("race_entries")
    .select("draw, finish_placing")
    .in("race_id", raceIds)
    .not("draw", "is", null)
    .not("finish_placing", "is", null);

  if (!entries?.length) return empty;

  const bands = {
    b14: { total: 0, top3: 0 },
    b58: { total: 0, top3: 0 },
    b914: { total: 0, top3: 0 },
  };

  for (const e of entries) {
    const draw = e.draw as number;
    const top3 = e.finish_placing <= 3;
    let band = bands.b914;
    if (draw <= 4) band = bands.b14;
    else if (draw <= 8) band = bands.b58;
    band.total++;
    if (top3) band.top3++;
  }

  const rate = (b: { total: number; top3: number }) =>
    b.total > 0 ? b.top3 / b.total : 0.25;

  const band_1_4 = rate(bands.b14);
  const band_5_8 = rate(bands.b58);
  const band_9_14 = rate(bands.b914);

  let bias: DrawBiasStats["bias"] = "neutral";
  const max = Math.max(band_1_4, band_5_8, band_9_14);
  if (max === band_1_4 && band_1_4 > band_9_14 + 0.05) bias = "inner";
  else if (max === band_9_14 && band_9_14 > band_1_4 + 0.05) bias = "outer";
  else if (max === band_5_8) bias = "mid";

  return { band_1_4, band_5_8, band_9_14, bias };
}

export async function loadHorseForm(
  brandNos: string[],
): Promise<Map<string, number[]>> {
  const supabase = createServerClient();
  const map = new Map<string, number[]>();
  brandNos.forEach((b) => map.set(b, []));

  if (!supabase) return map;

  const { data: horses } = await supabase
    .from("horses")
    .select("id, external_id")
    .eq("market", "HK")
    .in("external_id", brandNos);

  if (!horses?.length) return map;

  for (const horse of horses) {
    const { data: entries } = await supabase
      .from("race_entries")
      .select("finish_placing, races!inner(race_date)")
      .eq("horse_id", horse.id)
      .not("finish_placing", "is", null)
      .order("races(race_date)", { ascending: false })
      .limit(6);

    const placings = (entries ?? [])
      .map((e) => e.finish_placing as number)
      .filter((p) => p > 0);
    map.set(horse.external_id, placings);
  }

  return map;
}

export function getGoingMultipliers(going: string): {
  front: number;
  back: number;
} {
  const g = going.toUpperCase();
  if (g.includes("YIELD") || g.includes("SOFT") || g.includes("HEAVY")) {
    return { front: 0.7, back: 1.4 };
  }
  if (g.includes("GOOD TO FIRM") || g === "GOOD") {
    return { front: 1.0, back: 1.0 };
  }
  if (g.includes("WET") || g.includes("SLOW")) {
    return { front: 1.5, back: 0.7 };
  }
  return { front: 1.0, back: 1.0 };
}

export function identifyStableRoles(
  horses: Array<{ horseNo: number; trainer: string; winOdds: number | null; priority: string | null }>,
): Map<number, "main" | "backup" | "shield" | "solo"> {
  const roles = new Map<number, "main" | "backup" | "shield" | "solo">();
  const byTrainer = new Map<string, typeof horses>();

  for (const h of horses) {
    const list = byTrainer.get(h.trainer) ?? [];
    list.push(h);
    byTrainer.set(h.trainer, list);
  }

  for (const h of horses) {
    const group = byTrainer.get(h.trainer) ?? [];
    if (group.length === 1) {
      roles.set(h.horseNo, "solo");
      continue;
    }
    const sorted = [...group].sort((a, b) => {
      const aMain = a.priority?.includes("*") ? 0 : 1;
      const bMain = b.priority?.includes("*") ? 0 : 1;
      if (aMain !== bMain) return aMain - bMain;
      return (a.winOdds ?? 99) - (b.winOdds ?? 99);
    });
    const idx = sorted.findIndex((x) => x.horseNo === h.horseNo);
    if (idx === 0) roles.set(h.horseNo, "main");
    else if (idx === 1) roles.set(h.horseNo, "backup");
    else roles.set(h.horseNo, "shield");
  }

  return roles;
}

export interface JockeyTrainerStats {
  key: string;
  jockey: string;
  trainer: string;
  rides: number;
  top3: number;
  top3Rate: number;
}

export async function loadJockeyTrainerStats(
  pairs: Array<{ jockey: string; trainer: string }>,
): Promise<Map<string, JockeyTrainerStats>> {
  const supabase = createServerClient();
  const map = new Map<string, JockeyTrainerStats>();

  for (const { jockey, trainer } of pairs) {
    const key = `${jockey}::${trainer}`;
    map.set(key, {
      key,
      jockey,
      trainer,
      rides: 0,
      top3: 0,
      top3Rate: 0,
    });
  }

  if (!supabase || pairs.length === 0) return map;

  const { data: jockeys } = await supabase
    .from("jockeys")
    .select("id, name")
    .eq("market", "HK");
  const { data: trainers } = await supabase
    .from("trainers")
    .select("id, name")
    .eq("market", "HK");

  const jMap = new Map((jockeys ?? []).map((j) => [j.name, j.id]));
  const tMap = new Map((trainers ?? []).map((t) => [t.name, t.id]));

  for (const { jockey, trainer } of pairs) {
    const jid = jMap.get(jockey);
    const tid = tMap.get(trainer);
    if (!jid || !tid) continue;

    const { count: rides } = await supabase
      .from("race_entries")
      .select("id", { count: "exact", head: true })
      .eq("jockey_id", jid)
      .eq("trainer_id", tid)
      .not("finish_placing", "is", null);

    const { count: top3 } = await supabase
      .from("race_entries")
      .select("id", { count: "exact", head: true })
      .eq("jockey_id", jid)
      .eq("trainer_id", tid)
      .not("finish_placing", "is", null)
      .lte("finish_placing", 3);

    const rideCount = rides ?? 0;
    const top3Count = top3 ?? 0;
    const key = `${jockey}::${trainer}`;
    map.set(key, {
      key,
      jockey,
      trainer,
      rides: rideCount,
      top3: top3Count,
      top3Rate: rideCount > 0 ? top3Count / rideCount : 0,
    });
  }

  return map;
}

function surfacesMatch(
  raceSurface: string,
  targetSurface: string,
): boolean {
  const r = raceSurface.toLowerCase();
  const t = targetSurface.toLowerCase();
  if (r === t) return true;
  const awt = new Set(["all_weather", "dirt", "synthetic"]);
  return awt.has(r) && awt.has(t);
}

export async function loadSameCourseForm(
  brandNos: string[],
  venue: string,
  distanceM: number,
  surface: string = "turf",
): Promise<Map<string, number>> {
  const supabase = createServerClient();
  const map = new Map<string, number>();
  brandNos.forEach((b) => map.set(b, 0));

  if (!supabase) return map;

  const distMin = distanceM - 200;
  const distMax = distanceM + 200;

  const { data: horses } = await supabase
    .from("horses")
    .select("id, external_id")
    .eq("market", "HK")
    .in("external_id", brandNos);

  for (const horse of horses ?? []) {
    const { data: entries } = await supabase
      .from("race_entries")
      .select("finish_placing, races!inner(venue, distance_m, surface)")
      .eq("horse_id", horse.id)
      .not("finish_placing", "is", null)
      .limit(20);

    const relevant = (entries ?? []).filter((e) => {
      const r = Array.isArray(e.races) ? e.races[0] : e.races;
      if (!r || typeof r !== "object") return false;
      const race = r as { venue: string; distance_m: number; surface: string };
      return (
        race.venue === venue &&
        race.distance_m >= distMin &&
        race.distance_m <= distMax &&
        surfacesMatch(race.surface ?? "unknown", surface)
      );
    });

    if (relevant.length === 0) {
      map.set(horse.external_id, 0);
      continue;
    }
    const top3 = relevant.filter((e) => (e.finish_placing as number) <= 3).length;
    map.set(horse.external_id, top3 / relevant.length);
  }

  return map;
}

export function inferSectionalPace(sectionalTimes: number[]): PaceForecast | null {
  if (sectionalTimes.length < 2) return null;
  const early = sectionalTimes[0];
  const late = sectionalTimes[sectionalTimes.length - 1];
  if (early <= 0 || late <= 0) return null;
  const ratio = early / late;
  if (ratio > 1.05) return "fast";
  if (ratio < 0.95) return "slow";
  return "medium";
}

export function parseClassNumber(raceClass: string): number | null {
  const m = raceClass.match(/Class\s+(\d+)/i);
  if (m) return Number(m[1]);
  const zhMap: Record<string, number> = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
  };
  const zh = raceClass.match(/第([一二三四五])班/);
  if (zh) return zhMap[zh[1]] ?? null;
  const digit = raceClass.match(/第(\d)班/);
  if (digit) return Number(digit[1]);
  return null;
}
