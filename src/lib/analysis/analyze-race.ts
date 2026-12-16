import type {
  HorseScoreInput,
  RaceAnalysisInput,
  RaceAnalysisResult,
  RaceCardRace,
} from "@/types/analysis";
import { isOverseasMarket } from "@/lib/collectors/hkjc/meeting-venue";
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
import {
  buildQuartetCombos,
  buildQuartetDoubleBanker,
  buildWinPlaceStrategy,
} from "./win-place";
import { buildTiercePicks, steamedHorseNos } from "./tierce";
import { computeRaceContext } from "./race-context";
import { resolveConfigForRace } from "./v38-surface-overlay";
import {
  mergeOverseasV38Config,
  OVERSEAS_CALIBRATION_HINT,
} from "./overseas-analyze";
import {
  buildSteamClusterTiercePick,
  computeOddsVelocities,
  detectLateSteamCluster,
  shouldOverrideWithSteamCluster,
  steamClusterTrioPick,
} from "./steam-cluster";
import { getOddsSnapshotHistory } from "./odds-service";
import {
  assessFundDecoy,
  buildTrueMoneyHint,
  fundDecoyAlertText,
  rankByQinHeat,
  rankByWinOdds,
} from "./fund-decoy";
import { fetchQinInvolvementHeat } from "@/lib/collectors/hkjc/qin-pool";
import { resolveMeetingVenueCode } from "./odds-service";
import { mergeV38Config } from "./v38-config";
import { createServerClient } from "@/lib/supabase/server";
import { refreshUpcomingRaceFromRacecard } from "@/lib/racing/refresh-upcoming-race";
import { raceEntriesNeedRepair } from "@/lib/racing/entry-quality";
import { fetchRacecard } from "@/lib/collectors/hkjc/racecard";
import { venueNameToCode } from "@/lib/collectors/hkjc/graphql";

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
  surface: string,
  horses: HorseScoreInput[],
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  options?: { overseas?: boolean },
): Promise<void> {
  const overseas = options?.overseas === true;
  const [jtStats, sameCourse, oddsMove] = await Promise.all([
    overseas
      ? Promise.resolve(new Map())
      : loadJockeyTrainerStats(
          horses.map((h) => ({ jockey: h.jockey, trainer: h.trainer })),
        ),
    overseas
      ? Promise.resolve(new Map<string, number>())
      : loadSameCourseForm(
          horses.map((h) => h.brandNo).filter(Boolean),
          venue,
          distanceM,
          surface,
        ),
    raceId ? loadOddsMovement(raceId, v38Config) : Promise.resolve(new Map()),
  ]);

  for (const h of horses) {
    h.jockeyTrainerTop3Rate = overseas
      ? null
      : (jtStats.get(`${h.jockey}::${h.trainer}`)?.top3Rate ?? null);
    h.sameCourseTop3Rate = overseas
      ? null
      : (sameCourse.get(h.brandNo) ?? null);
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

async function applyFundDecoyEnrichment(
  raceId: string | null,
  result: RaceAnalysisResult,
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  prefetched?: {
    velocities: Map<number, import("./steam-cluster").OddsVelocityItem>;
    clusterHorseNos: number[];
    clusterActive: boolean;
  },
): Promise<RaceAnalysisResult> {
  const cfg = mergeV38Config(v38Config);
  let velocities = prefetched?.velocities;
  let clusterHorseNos = prefetched?.clusterHorseNos ?? [];
  let clusterActive = prefetched?.clusterActive ?? false;

  if (!velocities && raceId) {
    const history = await getOddsSnapshotHistory(raceId, 40);
    if (history.length >= 2) {
      const names = new Map(
        result.horseScores.map((s) => [s.horseNo, s.horseName]),
      );
      velocities = computeOddsVelocities(history, names, cfg);
      const cluster = detectLateSteamCluster(
        result.horseScores,
        velocities,
        cfg,
      );
      clusterHorseNos = cluster.clusterHorseNos;
      clusterActive = cluster.active;
    }
  }

  const rankOrder = [...result.horseScores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );
  const rankMap = new Map(
    rankOrder.map((s, i) => [s.horseNo, i + 1]),
  );
  const velMap = velocities ?? new Map();

  let qinHeat = new Map<number, number>();
  if (raceId && !result.venue.includes("日本")) {
    try {
      qinHeat = await fetchQinInvolvementHeat({
        raceDate: result.raceDate,
        venue: resolveMeetingVenueCode({ venue: result.venue }),
        raceNo: result.raceNo,
      });
    } catch {
      qinHeat = new Map();
    }
  }
  const winOddsRank = rankByWinOdds(rankOrder);
  const qinHeatRank = rankByQinHeat(
    qinHeat,
    rankOrder.map((s) => s.horseNo),
  );

  const horseScores = rankOrder.map((s) => {
    const fundDecoy = assessFundDecoy(s, {
      probRank: rankMap.get(s.horseNo) ?? 99,
      velocity: velMap.get(s.horseNo),
      clusterActive,
      clusterHorseNos,
      tierceHeadNo: result.tiercePrimary.horses[0],
      winOddsRank: winOddsRank.get(s.horseNo),
      qinHeatRank: qinHeat.size ? qinHeatRank.get(s.horseNo) : undefined,
      config: cfg,
    });
    let adjustedProbability = s.adjustedProbability;
    if (fundDecoy.level === "high" && cfg.fundDecoyProbPenalty < 1) {
      adjustedProbability *= cfg.fundDecoyProbPenalty;
    }
    return { ...s, fundDecoy, adjustedProbability };
  });

  horseScores.sort((a, b) => b.adjustedProbability - a.adjustedProbability);

  let tiercePrimary = result.tiercePrimary;
  let tierceBackup = result.tierceBackup;
  let trioPick = result.trioPick;
  let tierceModel = result.tierceModel;
  const headHorse = horseScores.find(
    (s) => s.horseNo === result.tiercePrimary.horses[0],
  );
  if (cfg.fundDecoyDemoteTierceHead >= 1 && headHorse?.fundDecoy?.level === "high") {
    const steamed = steamedHorseNos(horseScores);
    steamed.delete(headHorse.horseNo);
    const picks = buildTiercePicks(horseScores, {
      steamedHorses: steamed,
      config: cfg,
      upsetMultiplier: result.raceContext?.upsetMultiplier,
      tierceUpsetWeight: result.raceContext?.tierceUpsetWeight,
      isAwt: result.raceContext?.isAwt,
    });
    if (!tierceModel) tierceModel = result.tiercePrimary;
    tiercePrimary = picks.primary;
    tierceBackup = picks.backup;
    trioPick = picks.trioPick;
  }

  const blockBanker = cfg.fundDecoyBlockQuartetBanker >= 1;
  const quartetDoubleBanker = buildQuartetDoubleBanker(horseScores, {
    tiercePrimary: tiercePrimary.horses,
    tierceBackup: tierceBackup.horses,
    avoidHighFundDecoyBanker: blockBanker,
  });

  const trueMoneyHint = buildTrueMoneyHint(
    clusterHorseNos,
    horseScores,
    clusterActive,
  );

  return {
    ...result,
    horseScores,
    tiercePrimary,
    tierceBackup,
    trioPick,
    tierceModel,
    quartetDoubleBanker,
    fundDecoyHint: fundDecoyAlertText(horseScores),
    trueMoneyHint,
  };
}

async function applyLateSteamCluster(
  raceId: string,
  result: RaceAnalysisResult,
  v38Config?: Partial<import("./v38-config").V38Config> | null,
  options?: { lateOddsMode?: boolean },
): Promise<RaceAnalysisResult> {
  const history = await getOddsSnapshotHistory(raceId, 40);
  if (history.length < 2) {
    return applyFundDecoyEnrichment(raceId, result, v38Config);
  }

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
    const withCluster = { ...result, lateSteamCluster };
    return applyFundDecoyEnrichment(raceId, withCluster, v38Config, {
      velocities,
      clusterHorseNos: cluster.clusterHorseNos,
      clusterActive: cluster.active,
    });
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
    return applyFundDecoyEnrichment(raceId, updated, v38Config, {
      velocities,
      clusterHorseNos: cluster.clusterHorseNos,
      clusterActive: cluster.active,
    });
  }

  const withSteam = {
    ...result,
    lateSteamCluster,
    tierceLateSteam: steamPick,
  };
  return applyFundDecoyEnrichment(raceId, withSteam, v38Config, {
    velocities,
    clusterHorseNos: cluster.clusterHorseNos,
    clusterActive: cluster.active,
  });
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
  const raceConfig = resolveConfigForRace(v38Config, input.surface);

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
    raceConfig,
  );

  const horseScores = scoreRace(input, jockeyStats, drawBias, raceConfig, {
    lateOddsMode: options.lateOddsMode,
    raceContext,
  });
  const steamed = steamedHorseNos(horseScores);
  const { primary, backup, trioPick } = buildTiercePicks(horseScores, {
    steamedHorses: steamed,
    config: raceConfig,
    upsetMultiplier: raceContext.upsetMultiplier,
    tierceUpsetWeight: raceContext.tierceUpsetWeight,
    isAwt: raceContext.isAwt,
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
      quartetDoubleBanker: buildQuartetDoubleBanker(horseScores, {
        tiercePrimary: primary.horses,
        tierceBackup: backup.horses,
      }),
      winPlaceStrategy: buildWinPlaceStrategy(horseScores),
      v38Checks: runV38Checks(horseScores, input.fieldSize, raceConfig),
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
  await enrichHorses(
    raceId ?? null,
    card.venue,
    card.distanceM,
    card.surface,
    horses,
    v38Config,
  );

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
  if (!supabase) {
    throw new Error("Supabase 未設定，無法分析");
  }

  const { data: race, error: raceLoadError } = await supabase
    .from("races")
    .select("*")
    .eq("id", raceId)
    .single();

  if (raceLoadError || !race) {
    throw new Error(raceLoadError?.message ?? "找不到所選賽事");
  }

  const isOverseas = isOverseasMarket(race.market);
  const effectiveV38 = isOverseas
    ? mergeOverseasV38Config(v38ConfigPartial)
    : v38ConfigPartial;

  if (!isOverseas) {
    try {
      await refreshUpcomingRaceFromRacecard(raceId);
    } catch (refreshErr) {
      const { toErrorMessage } = await import("@/lib/supabase/error-message");
      console.warn(
        `[analyze] 刷新排位失敗（將用資料庫現有排位繼續）: ${toErrorMessage(refreshErr)}`,
      );
    }
    const { data: refreshed } = await supabase
      .from("races")
      .select("distance_m, going, race_class, course, surface, status")
      .eq("id", raceId)
      .maybeSingle();
    if (refreshed) {
      if (refreshed.distance_m != null) race.distance_m = refreshed.distance_m;
      if (refreshed.going != null) race.going = refreshed.going;
      if (refreshed.race_class != null) race.race_class = refreshed.race_class;
      if (refreshed.course != null) race.course = refreshed.course;
      if (refreshed.surface != null) race.surface = refreshed.surface;
      if (refreshed.status != null) race.status = refreshed.status;
    }
  }

  const { data: entries } = await supabase
    .from("race_entries")
    .select(
      `horse_no, draw, win_odds, win_odds_snapshot, odds_captured_at, finish_placing, actual_weight, rating, running_position,
       horses(name, external_id), jockeys(name), trainers(name)`,
    )
    .eq("race_id", raceId);

  if (!entries?.length) {
    throw new Error(
      "此場賽事沒有參賽馬資料，請先到首頁「刷新本賽馬日排位」或重新同步",
    );
  }

  let entryRows = entries;
  if (!isOverseas && raceEntriesNeedRepair(entryRows)) {
    try {
      await refreshUpcomingRaceFromRacecard(raceId);
      const { data: repaired } = await supabase
        .from("race_entries")
        .select(
          `horse_no, draw, win_odds, win_odds_snapshot, odds_captured_at, finish_placing, actual_weight, rating, running_position,
           horses(name, external_id), jockeys(name), trainers(name)`,
        )
        .eq("race_id", raceId);
      if (repaired?.length) entryRows = repaired;
    } catch {
      /* 分析時再試 GraphQL 排位覆寫輸入 */
    }
  }

  const resolved = await resolveOddsForAnalysis(raceId, race, entryRows, {
    refreshLive: options.refreshOdds !== false,
  });

  const cardOverlay =
    !isOverseas && raceEntriesNeedRepair(entryRows)
      ? await fetchRacecard({
          raceDate: race.race_date.replace(/-/g, "/"),
          venue: venueNameToCode(race.venue),
          raceNo: race.race_no,
        })
      : null;
  const cardByNo = new Map(
    (cardOverlay?.entries ?? []).map((c) => [c.horseNo, c]),
  );

  const horses: HorseScoreInput[] = entryRows.map((e) => {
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
    const overlay = cardByNo.get(e.horse_no);
    return {
      horseNo: e.horse_no,
      horseName: overlay?.horseName || horse?.name || "",
      brandNo: overlay?.brandNo || horse?.external_id || "",
      draw: overlay?.draw || e.draw || 0,
      jockey: overlay?.jockey || jockey?.name || "",
      trainer: overlay?.trainer || trainer?.name || "",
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
  await enrichHorses(
    raceId,
    race.venue,
    race.distance_m ?? 1200,
    race.surface,
    horses,
    mergeV38Config(effectiveV38),
    { overseas: isOverseas },
  );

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
    effectiveV38,
    { lateOddsMode: options?.lateOddsMode },
    { actualTierce: tierceDiv?.winning_combination ?? null },
  );

  let result = await applyLateSteamCluster(
    raceId,
    base,
    resolveConfigForRace(mergeV38Config(effectiveV38), input.surface),
    { lateOddsMode: options?.lateOddsMode },
  );

  if (isOverseas) {
    result = {
      ...result,
      calibrationHint: OVERSEAS_CALIBRATION_HINT,
    };
  }

  return result;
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
