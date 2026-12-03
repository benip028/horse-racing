import type { BacktestSummary, HorseScoreResult } from "@/types/analysis";
import { buildCalibrationReport } from "./calibration";
import {
  type BaselineSample,
  predictBaselineTop4,
  trainLogisticBaseline,
} from "./statistical-baseline";
import { createServerClient } from "@/lib/supabase/server";
import { getDistanceClass } from "./features";

interface ReviewRow {
  accuracy: {
    top4Overlap?: number;
    scorePct?: number;
    tierceHit?: boolean;
    trioHit?: boolean;
    winHit?: boolean;
    quinellaHit?: boolean;
    lateSteamTierceHit?: boolean;
    lateSteamClusterDetected?: boolean;
  };
  pool_results?: Array<{ pool: string; hit: boolean }>;
  race_id: string;
  races?: {
    venue: string;
    distance_m: number | null;
    distance_class?: string;
  } | null;
}

export async function runBacktestReport(): Promise<BacktestSummary> {
  const supabase = createServerClient();
  const empty: BacktestSummary = {
    totalReviews: 0,
    avgTop4Overlap: 0,
    avgScorePct: 0,
    tierceHitRate: 0,
    lateSteamTierceHitRate: 0,
    lateSteamClusterRate: 0,
    trioHitRate: 0,
    winHitRate: 0,
    quinellaHitRate: 0,
    simulatedWinRoi: 0,
    byVenue: [],
    byDistance: [],
    calibration: buildCalibrationReport([]),
  };

  if (!supabase) return empty;

  const { data: reviews } = await supabase
    .from("race_post_reviews")
    .select(
      `accuracy, pool_results, race_id,
       races(venue, distance_m, race_class)`,
    )
    .order("created_at", { ascending: false })
    .limit(200);

  const rows = (reviews ?? []) as unknown as ReviewRow[];

  if (rows.length === 0) {
    return empty;
  }

  let top4Sum = 0;
  let scorePctSum = 0;
  let tierceHits = 0;
  let lateSteamTierceHits = 0;
  let lateSteamClusters = 0;
  let trioHits = 0;
  let winHits = 0;
  let qinHits = 0;
  let winRoi = 0;
  let winBets = 0;

  const venueMap = new Map<
    string,
    { races: number; top4Sum: number; tierceHits: number }
  >();
  const distMap = new Map<
    string,
    { races: number; top4Sum: number; tierceHits: number }
  >();

  for (const row of rows) {
    const acc = row.accuracy ?? {};
    top4Sum += acc.top4Overlap ?? 0;
    scorePctSum += acc.scorePct ?? 0;
    if (acc.tierceHit) tierceHits++;
    if (acc.lateSteamTierceHit) lateSteamTierceHits++;
    if (acc.lateSteamClusterDetected) lateSteamClusters++;
    if (acc.trioHit) trioHits++;
    if (acc.winHit) winHits++;
    if (acc.quinellaHit) qinHits++;

    const race = Array.isArray(row.races) ? row.races[0] : row.races;
    const venue = race?.venue ?? "Unknown";
    const distClass = race?.distance_m
      ? getDistanceClass(race.distance_m)
      : "mile";

    const v = venueMap.get(venue) ?? { races: 0, top4Sum: 0, tierceHits: 0 };
    v.races++;
    v.top4Sum += acc.top4Overlap ?? 0;
    if (acc.tierceHit) v.tierceHits++;
    venueMap.set(venue, v);

    const d = distMap.get(distClass) ?? { races: 0, top4Sum: 0, tierceHits: 0 };
    d.races++;
    d.top4Sum += acc.top4Overlap ?? 0;
    if (acc.tierceHit) d.tierceHits++;
    distMap.set(distClass, d);
  }

  const { data: analyses } = await supabase
    .from("race_analyses")
    .select("race_id, horse_scores")
    .limit(200);

  const calSamples: Array<{
    grade: "A" | "B" | "C" | "D";
    predictedProb: number;
    actualPlacing: number | null;
  }> = [];

  const baselineSamples: BaselineSample[] = [];

  for (const analysis of analyses ?? []) {
    if (!analysis.race_id) continue;
    const scores = (analysis.horse_scores ?? []) as HorseScoreResult[];
    const { data: entries } = await supabase
      .from("race_entries")
      .select("horse_no, finish_placing")
      .eq("race_id", analysis.race_id);

    const placingMap = new Map(
      (entries ?? []).map((e) => [e.horse_no, e.finish_placing as number]),
    );

    for (const s of scores) {
      const placing = placingMap.get(s.horseNo) ?? null;
      calSamples.push({
        grade: s.grade,
        predictedProb: s.adjustedProbability,
        actualPlacing: placing,
      });

      const factors = s.factors ?? {};
      baselineSamples.push({
        formScore: s.baseScore,
        oddsPrior: (s.winOdds ?? 10) > 0 ? 1 / (s.winOdds ?? 10) : 0.1,
        drawFactor: factors.draw ?? 1,
        jockeyFactor: factors.jockey ?? 1,
        label: placing != null && placing <= 4 ? 1 : 0,
      });
    }

    const top = scores[0];
    const winPlacing = top ? placingMap.get(top.horseNo) : null;
    if (top?.winOdds) {
      winBets++;
      winRoi += winPlacing === 1 ? top.winOdds - 1 : -1;
    }
  }

  const baselineModel = trainLogisticBaseline(baselineSamples);

  const n = rows.length;
  return {
    totalReviews: n,
    avgTop4Overlap: top4Sum / n,
    avgScorePct: scorePctSum / n,
    tierceHitRate: tierceHits / n,
    lateSteamTierceHitRate:
      lateSteamClusters > 0 ? lateSteamTierceHits / lateSteamClusters : 0,
    lateSteamClusterRate: lateSteamClusters / n,
    trioHitRate: trioHits / n,
    winHitRate: winHits / n,
    quinellaHitRate: qinHits / n,
    simulatedWinRoi: winBets > 0 ? winRoi / winBets : 0,
    byVenue: [...venueMap.entries()].map(([venue, v]) => ({
      venue,
      races: v.races,
      top4Pct: Math.round((v.top4Sum / v.races / 4) * 100),
      tierceHit: Math.round((v.tierceHits / v.races) * 100),
    })),
    byDistance: [...distMap.entries()].map(([distanceClass, d]) => ({
      distanceClass,
      races: d.races,
      top4Pct: Math.round((d.top4Sum / d.races / 4) * 100),
      tierceHit: Math.round((d.tierceHits / d.races) * 100),
    })),
    calibration: buildCalibrationReport(calSamples),
    baselineModel: {
      trained: baselineModel.trained,
      sampleSize: baselineModel.sampleSize,
      accuracy: baselineModel.accuracy,
    },
  };
}

export { predictBaselineTop4 };
