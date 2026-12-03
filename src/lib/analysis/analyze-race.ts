import type {
  HorseScoreInput,
  RaceAnalysisInput,
  RaceAnalysisResult,
  RaceCardRace,
} from "@/types/analysis";
import { parseRunsFromCard } from "@/lib/collectors/hkjc/racecard";
import {
  getDistanceClass,
  inferSectionalPace,
  loadDrawBias,
  loadHorseForm,
  loadJockeyStats,
  loadJockeyTrainerStats,
  loadSameCourseForm,
} from "./features";
import {
  fetchLiveOddsForRace,
  loadOddsMovement,
  resolveOddsForAnalysis,
  saveOddsSnapshot,
  snapshotFromMap,
  type ResolvedOdds,
} from "./odds-service";
import { buildComboProbabilities } from "./combo-probability";
import { forecastPace, runV38Checks, scoreRace } from "./v38-scorer";
import { buildQuartetCombos, buildWinPlaceStrategy } from "./win-place";
import { buildTiercePicks, steamedHorseNos } from "./tierce";
import { computeRaceContext } from "./race-context";
import {
  buildSteamClusterTiercePick,
  computeOddsVelocities,
  detectLateSteamCluster,
  shouldOverrideWithSteamCluster,
  steamClusterTrioPick,
} from "./steam-cluster";
import { getOddsSnapshotHistory } from "./odds-service";
import { createServerClient } from "@/lib/supabase/server";
import { refreshUpcomingRaceFromRacecard } from "@/lib/racing/refresh-upcoming-race";

function applyOddsToHorses(
  horses: HorseScoreInput[],
  odds: Map<number, number>,
): void {
  for (const h of horses) {
    const live = odds.get(h.horseNo);
    if (live != null) h.winOdds = live;
  }
}

function attachOddsMeta(
  result: Omit<
    RaceAnalysisResult,
    "oddsCapturedAt" | "oddsSnapshot" | "oddsSource"
  >,
  resolved: ResolvedOdds,
): RaceAnalysisResult {
  return {
    ...result,
    oddsCapturedAt: resolved.capturedAt,
    oddsSnapshot: resolved.snapshot,
    oddsSource: resolved.source,
  };
}

function parseTrioHorses(trioPick: string): [number, number, number] {
  const nums = trioPick
    .replace(/[^\d,-]/g, " ")
    .split(/[-,\s]+/)
    .map(Number)
    .filter((n) => n > 0);
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

async function enrichHorses(
  raceId: string | null,
  venue: string,
  distanceM: number,
  horses: HorseScoreInput[],
  v38Config?: Partial<import("./v38-config").V38Config> | null,
): Promise<void> {
  const [jtStats, sameCourse, oddsMove] = await Promise.all([
    loadJockeyTrainerStats(
      horses.map((h) => ({ jockey: h.jockey, trainer: h.trainer })),
    ),
    loadSameCourseForm(
      horses.map((h) => h.brandNo).filter(Boolean),
      venue,
      distanceM,
    ),
    raceId ? loadOddsMovement(raceId, v38Config) : Promise.resolve(new Map()),
  ]);

  for (const h of horses) {
    h.jockeyTrainerTop3Rate =
      jtStats.get(`${h.jockey}::${h.trainer}`)?.top3Rate ?? null;
    h.sameCourseTop3Rate = sameCourse.get(h.brandNo) ?? null;
    h.oddsMovementPct = oddsMove.get(h.horseNo) ?? null;
  }
}

function finalizeAnalysis(
  base: Omit<
    RaceAnalysisResult,
    | "oddsCapturedAt"
    | "oddsSnapshot"
    | "oddsSource"
    | "comboProbabilities"
    | "calibrationHint"
  >,
  resolved: ResolvedOdds,
): RaceAnalysisResult {
  const withOdds = attachOddsMeta(base, resolved);
  const top = withOdds.horseScores[0];
  const comboProbabilities = buildComboProbabilities(withOdds.horseScores, {
    tiercePrimary: withOdds.tiercePrimary.horses,
    tierceBackup: withOdds.tierceBackup.horses,
    trio: parseTrioHorses(withOdds.trioPick),
    quinella: [
      withOdds.winPlaceStrategy.win.horseNo,
      withOdds.horseScores[1]?.horseNo ?? 0,
    ],
    winBanker: withOdds.winPlaceStrategy.win.horseNo,
  });

  const calibrationHint =
    top && top.grade === "A" && top.adjustedProbability > 0.45
      ? "高信心：頂級馬概率偏高，注意校準是否過度樂觀"
      : top && top.grade === "D"
        ? "低信心：頭馬評分分散，宜保守注碼"
        : "中信心：請參考表現報告頁校准數據";

  return { ...withOdds, comboProbabilities, calibrationHint };
}

async function applyLateSteamCluster(
  raceId: string,
  result: RaceAnalysisResult,
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  options?: { lateOddsMode?: boolean },
): Promise<RaceAnalysisResult> {
  const history = await getOddsSnapshotHistory(raceId, 40);
  if (history.length < 2) return result;

  const names = new Map(
    result.horseScores.map((s) => [s.horseNo, s.horseName]),
  );
  const velocities = computeOddsVelocities(history, names, v38Config);
  const cluster = detectLateSteamCluster(
    result.horseScores,
    velocities,
    v38Config,
  );
  const steamPick = buildSteamClusterTiercePick(
    result.horseScores,
    cluster,
    v38Config,
  );

  const override =
    Boolean(options?.lateOddsMode) &&
    shouldOverrideWithSteamCluster(cluster, v38Config);

  const lateSteamCluster = {
    active: cluster.active,
    confidence: cluster.confidence,
    clusterHorseNos: cluster.clusterHorseNos,
    steamedCount: cluster.horses.filter((h) => h.steamed).length,
    overrideApplied: override,
  };

  if (!cluster.active || !steamPick) {
    return { ...result, lateSteamCluster };
  }

  if (override) {
    const updated: RaceAnalysisResult = {
      ...result,
      tierceModel: result.tiercePrimary,
      tiercePrimary: steamPick,
      tierceLateSteam: steamPick,
      trioPick: steamClusterTrioPick(steamPick.horses),
      lateSteamCluster,
    };
    updated.comboProbabilities = buildComboProbabilities(updated.horseScores, {
      tiercePrimary: steamPick.horses,
      tierceBackup: updated.tierceBackup.horses,
      trio: parseTrioHorses(updated.trioPick),
      quinella: [
        updated.winPlaceStrategy.win.horseNo,
        updated.horseScores[1]?.horseNo ?? 0,
      ],
      winBanker: updated.winPlaceStrategy.win.horseNo,
    });
    return updated;
  }

  return {
    ...result,
    lateSteamCluster,
    tierceLateSteam: steamPick,
  };
}

function runScoringPipeline(
  input: RaceAnalysisInput,
  jockeyStats: Map<string, import("@/types/analysis").JockeyStats>,
  drawBias: import("@/types/analysis").DrawBiasStats,
  resolved: ResolvedOdds,
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  options: { lateOddsMode?: boolean } = {},
  extra?: Partial<RaceAnalysisResult>,
): RaceAnalysisResult {
  const raceContext = computeRaceContext(
    {
      raceClass: input.raceClass,
      course: input.course,
      distanceM: input.distanceM,
      venue: input.venue,
      going: input.going,
      surface: input.surface,
      horses: input.horses,
    },
    jockeyStats,
    v38Config,
  );

  const horseScores = scoreRace(input, jockeyStats, drawBias, v38Config, {
    lateOddsMode: options.lateOddsMode,
    raceContext,
  });
  const steamed = steamedHorseNos(horseScores);
  const { primary, backup, trioPick } = buildTiercePicks(horseScores, {
    steamedHorses: steamed,
    config: v38Config,
    upsetMultiplier: raceContext.upsetMultiplier,
    tierceUpsetWeight: raceContext.tierceUpsetWeight,
  });

  return finalizeAnalysis(
    {
      raceKey: input.raceKey,
      raceDate: input.raceDate,
      venue: input.venue,
      raceNo: input.raceNo,
      distanceClass: getDistanceClass(input.distanceM),
      paceForecast: forecastPace(input.horses, input.sectionalPaceHint),
      trackBias: drawBias,
      horseScores,
      tiercePrimary: primary,
      tierceBackup: backup,
      trioPick,
      quartetCombos: buildQuartetCombos(horseScores),
      winPlaceStrategy: buildWinPlaceStrategy(horseScores),
      v38Checks: runV38Checks(horseScores, input.fieldSize, v38Config),
      raceContext,
      ...extra,
    },
    resolved,
  );
}

function racecardToHorses(
  card: RaceCardRace,
  odds: Map<number, number>,
  dbForm: Map<string, number[]>,
): HorseScoreInput[] {
  return card.entries.map((e) => ({
    horseNo: e.horseNo,
    horseName: e.horseName,
    brandNo: e.brandNo,
    draw: e.draw,
    jockey: e.jockey,
    trainer: e.trainer,
    winOdds: odds.get(e.horseNo) ?? null,
    actualWeight: e.weight,
    rating: e.rating,
    last6Runs:
      dbForm.get(e.brandNo)?.length
        ? dbForm.get(e.brandNo)!
        : parseRunsFromCard(e.last6Runs),
    daysSinceLastRun: e.daysSinceLastRun,
    priority: e.priority,
  }));
}

export async function analyzeRacecard(
  card: RaceCardRace,
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  raceId?: string | null,
  options?: { lateOddsMode?: boolean },
): Promise<RaceAnalysisResult> {
  const odds = await fetchLiveOddsForRace({
    race_date: card.raceDate,
    venue: card.venue,
    race_no: card.raceNo,
  });

  const capturedAt = new Date().toISOString();
  let resolved: ResolvedOdds = {
    oddsMap: odds,
    capturedAt,
    snapshot: snapshotFromMap(odds),
    source: "live",
  };

  if (raceId && odds.size > 0) {
    const saved = await saveOddsSnapshot(raceId, odds);
    if (saved) {
      resolved = {
        oddsMap: odds,
        capturedAt: saved.capturedAt,
        snapshot: saved.snapshots,
        source: "live",
      };
    }
  }

  const [jockeyStats, drawBias, dbForm] = await Promise.all([
    loadJockeyStats(card.entries.map((e) => e.jockey)),
    loadDrawBias(card.venue, card.distanceM),
    loadHorseForm(card.entries.map((e) => e.brandNo)),
  ]);

  const horses = racecardToHorses(card, odds, dbForm);
  await enrichHorses(raceId ?? null, card.venue, card.distanceM, horses, v38Config);

  const sectionalTimes = (card as { sectionalTimes?: number[] }).sectionalTimes;
  const sectionalPaceHint = sectionalTimes
    ? inferSectionalPace(sectionalTimes)
    : null;

  const input: RaceAnalysisInput = {
    raceKey: card.externalId,
    raceDate: card.raceDate,
    venue: card.venue,
    raceNo: card.raceNo,
    distanceM: card.distanceM,
    going: card.going,
    surface: card.surface,
    course: card.course,
    fieldSize: horses.length,
    horses,
    raceClass: card.raceClass,
    sectionalPaceHint,
  };

  return runScoringPipeline(
    input,
    jockeyStats,
    drawBias,
    resolved,
    v38Config,
    { lateOddsMode: options?.lateOddsMode },
  );
}

function firstRelation<T>(rel: T | T[] | null): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

export async function analyzeFromDatabaseRace(
  raceId: string,
  v38ConfigPartial?: Partial<import("./v38-config").V38Config> | null,
  options: { refreshOdds?: boolean; lateOddsMode?: boolean } = {},
): Promise<RaceAnalysisResult | null> {
  const { mergeV38Config } = await import("./v38-config");
  const v38Config = mergeV38Config(v38ConfigPartial);
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("*")
    .eq("id", raceId)
    .single();

  if (!race) return null;

  await refreshUpcomingRaceFromRacecard(raceId);

  const { data: entries } = await supabase
    .from("race_entries")
    .select(
      `horse_no, draw, win_odds, win_odds_snapshot, odds_captured_at, finish_placing, actual_weight, rating, running_position,
       horses(name, external_id), jockeys(name), trainers(name)`,
    )
    .eq("race_id", raceId);

  if (!entries?.length) return null;

  const resolved = await resolveOddsForAnalysis(raceId, race, entries, {
    refreshLive: options.refreshOdds !== false,
  });

  const horses: HorseScoreInput[] = entries.map((e) => {
    const horse = firstRelation(
      e.horses as
        | { name: string; external_id: string }
        | { name: string; external_id: string }[]
        | null,
    );
    const jockey = firstRelation(
      e.jockeys as { name: string } | { name: string }[] | null,
    );
    const trainer = firstRelation(
      e.trainers as { name: string } | { name: string }[] | null,
    );
    const winOdds =
      resolved.oddsMap.get(e.horse_no) ??
      e.win_odds_snapshot ??
      e.win_odds ??
      null;
    return {
      horseNo: e.horse_no,
      horseName: horse?.name ?? "",
      brandNo: horse?.external_id ?? "",
      draw: e.draw ?? 0,
      jockey: jockey?.name ?? "",
      trainer: trainer?.name ?? "",
      winOdds: winOdds != null ? Number(winOdds) : null,
      actualWeight: e.actual_weight ?? 0,
      rating: (e as { rating?: number | null }).rating ?? null,
      last6Runs: [],
      daysSinceLastRun: null,
      priority: null,
    };
  });

  applyOddsToHorses(horses, resolved.oddsMap);

  const brandNos = horses.map((h) => h.brandNo).filter(Boolean);
  const dbForm = await loadHorseForm(brandNos);
  for (const h of horses) {
    const form = dbForm.get(h.brandNo);
    if (form?.length) h.last6Runs = form;
  }

  const jockeyStats = await loadJockeyStats(horses.map((h) => h.jockey));
  const drawBias = await loadDrawBias(race.venue, race.distance_m ?? 1200);
  await enrichHorses(raceId, race.venue, race.distance_m ?? 1200, horses, v38Config);

  const sectionalRaw = race.sectional_times as number[] | null;
  const sectionalPaceHint = sectionalRaw
    ? inferSectionalPace(sectionalRaw)
    : null;

  const input: RaceAnalysisInput = {
    raceKey: race.external_id,
    raceDate: race.race_date,
    venue: race.venue,
    raceNo: race.race_no,
    distanceM: race.distance_m ?? 1200,
    going: race.going ?? "",
    surface: race.surface,
    course: race.course ?? "",
    fieldSize: horses.length,
    horses,
    raceClass: race.race_class ?? "",
    sectionalTimes: sectionalRaw ?? undefined,
    sectionalPaceHint,
  };

  const { data: tierceDiv } = await supabase
    .from("dividends")
    .select("winning_combination")
    .eq("race_id", raceId)
    .ilike("pool", "%TIERCE%")
    .maybeSingle();

  const base = runScoringPipeline(
    input,
    jockeyStats,
    drawBias,
    resolved,
    v38Config,
    { lateOddsMode: options?.lateOddsMode },
    { actualTierce: tierceDiv?.winning_combination ?? null },
  );

  return applyLateSteamCluster(raceId, base, v38Config, {
    lateOddsMode: options?.lateOddsMode,
  });
}

export async function getLatestAnalyses(limit = 10) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("race_analyses")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}

export async function getLatestRaceFromDb() {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("races")
    .select("id, external_id, race_date, venue, race_no, distance_m, going")
    .order("race_date", { ascending: false })
    .order("race_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data;
}
