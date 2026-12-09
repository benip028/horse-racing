import type {
  DistanceClass,
  DrawBiasStats,
  HorseScoreInput,
  HorseScoreResult,
  JockeyStats,
  PaceForecast,
  ProbabilityGrade,
  RaceAnalysisInput,
  RaceContext,
} from "@/types/analysis";
import {
  getDistanceClass,
  getGoingMultipliers,
  identifyStableRoles,
  inferRunningStyle,
} from "./features";
import {
  DEFAULT_V38_CONFIG,
  mergeV38Config,
  type V38Config,
} from "./v38-config";

function gradeFromProbability(p: number, cfg: V38Config): ProbabilityGrade {
  if (p >= cfg.gradeA) return "A";
  if (p >= cfg.gradeB) return "B";
  if (p >= cfg.gradeC) return "C";
  return "D";
}

function drawFactor(
  draw: number,
  distanceClass: DistanceClass,
  bias: DrawBiasStats["bias"],
  cfg: V38Config,
  ctx?: Pick<RaceContext, "isStraight">,
): number {
  let base = 1.0;
  if (distanceClass === "sprint") {
    if (draw <= 4) base = 1.0;
    else if (draw <= 8) base = 0.85;
    else if (draw <= 10) base = 0.72;
    else base = 0.6;
  } else if (distanceClass === "mile") {
    if (draw <= 8) base = 0.9;
    else base = 0.75;
  } else {
    if (draw >= 8) base = 1.0;
    else base = 0.85;
  }

  if (bias === "inner" && draw <= 4) base *= cfg.drawBiasInner;
  if (bias === "outer" && draw >= 9) base *= cfg.drawBiasOuter;
  if (bias === "mid" && draw >= 5 && draw <= 8) base *= cfg.drawBiasMid;

  if (ctx?.isStraight) {
    base = 1.0 + (base - 1.0) * cfg.straightDrawWeight;
  } else if (bias === "neutral") {
    base = 1.0 + (base - 1.0) * 0.6;
  }

  return Math.max(0.5, base);
}

function jockeyFactor(tier: JockeyStats["tier"], distanceClass: DistanceClass): number {
  const table = {
    top: { sprint: 1.5, mile: 1.3, long: 1.2 },
    good: { sprint: 1.2, mile: 1.1, long: 0.9 },
    normal: { sprint: 0.8, mile: 0.8, long: 0.6 },
  };
  return table[tier][distanceClass];
}

function formScore(last6: number[]): number {
  if (last6.length === 0) return 0.15;
  const weights = [0.3, 0.25, 0.2, 0.15, 0.05, 0.05];
  let score = 0;
  let wSum = 0;
  last6.slice(0, 6).forEach((p, i) => {
    const w = weights[i] ?? 0.05;
    const pts = p === 1 ? 1 : p === 2 ? 0.75 : p === 3 ? 0.55 : p <= 5 ? 0.35 : 0.15;
    score += pts * w;
    wSum += w;
  });
  return wSum > 0 ? score / wSum : 0.15;
}

function oddsPrior(odds: number | null): number {
  if (!odds || odds <= 0) return 0.12;
  if (odds <= 3) return 0.38;
  if (odds <= 6) return 0.32;
  if (odds <= 10) return 0.24;
  if (odds <= 20) return 0.16;
  return Math.max(0.05, 0.12 - (odds - 20) * 0.002);
}

function minOuterProb(
  distanceClass: DistanceClass,
  draw: number,
  cfg: V38Config,
): number {
  if (draw < 8) return 0;
  if (distanceClass === "sprint") {
    if (draw <= 10) return cfg.minOuterSprint;
    if (draw <= 12) return cfg.minOuterSprint * 0.67;
    return cfg.minOuterSprint * 0.5;
  }
  if (distanceClass === "mile") return cfg.minOuterMile;
  return cfg.minOuterLong;
}

export function forecastPace(
  horses: HorseScoreInput[],
  sectionalHint?: PaceForecast | null,
): PaceForecast {
  if (sectionalHint) return sectionalHint;
  const frontRunners = horses.filter(
    (h) => inferRunningStyle(h.last6Runs) === "front",
  ).length;
  if (frontRunners >= 4) return "fast";
  if (frontRunners <= 1) return "slow";
  return "medium";
}

function ratingFactor(
  rating: number | null,
  fieldRatings: number[],
  cfg: V38Config,
): number {
  if (!rating || fieldRatings.length === 0) return 1;
  const avg = fieldRatings.reduce((a, b) => a + b, 0) / fieldRatings.length;
  if (rating >= avg + 5) return cfg.ratingBoost;
  if (rating <= avg - 5) return 1 / cfg.ratingBoost;
  return 1;
}

export function scoreRace(
  input: RaceAnalysisInput,
  jockeyStats: Map<string, JockeyStats>,
  drawBias: DrawBiasStats,
  config?: Partial<V38Config> | null,
  options?: { lateOddsMode?: boolean; raceContext?: RaceContext },
): HorseScoreResult[] {
  const cfg = mergeV38Config(config);
  const ctx = options?.raceContext;
  const lateOdds = options?.lateOddsMode === true;
  const effectiveFormWeight = lateOdds ? cfg.lateOddsFormWeight : cfg.formWeight;
  const steamThreshold = lateOdds
    ? -cfg.lateOddsSteamThreshold
    : -0.15;
  const steamBoost = lateOdds ? cfg.lateOddsSteamBoost : cfg.oddsSteamBoost;
  const driftThreshold = lateOdds ? 0.15 : 0.2;
  const distanceClass = getDistanceClass(input.distanceM);
  const goingMul = getGoingMultipliers(input.going);
  const pace = forecastPace(input.horses, input.sectionalPaceHint);
  const fieldRatings = input.horses
    .map((h) => h.rating)
    .filter((r): r is number => r != null && r > 0);
  const stableRoles = identifyStableRoles(
    input.horses.map((h) => ({
      horseNo: h.horseNo,
      trainer: h.trainer,
      winOdds: h.winOdds,
      priority: h.priority,
    })),
  );

  const results: HorseScoreResult[] = input.horses.map((horse) => {
    const style = inferRunningStyle(horse.last6Runs);
    const jockey = jockeyStats.get(horse.jockey);
    const jTier = jockey?.tier ?? "normal";

    const oddsWeight = 1 - effectiveFormWeight;
    let base =
      formScore(horse.last6Runs) * effectiveFormWeight +
      oddsPrior(horse.winOdds) * oddsWeight;

    const factors: Record<string, number> = {
      draw: drawFactor(horse.draw, distanceClass, drawBias.bias, cfg, ctx),
      jockey: jockeyFactor(jTier, distanceClass),
      going:
        style === "front"
          ? goingMul.front
          : style === "back"
            ? goingMul.back
            : 1.0,
      pace:
        pace === "fast" && style === "front"
          ? cfg.paceFastFront
          : pace === "slow" && style === "back"
            ? cfg.paceSlowBack
            : 1.0,
      stable:
        stableRoles.get(horse.horseNo) === "main"
          ? cfg.stableMain
          : stableRoles.get(horse.horseNo) === "shield"
            ? cfg.stableShield
            : 1.0,
      rating: ratingFactor(horse.rating, fieldRatings, cfg),
    };

    if (ctx?.isStraight) {
      factors.jockey = (factors.jockey ?? 1) * 1.08;
      if (style === "front" || style === "mid") {
        factors.straightFront = cfg.straightFrontBoost;
      }
    }

    if (
      horse.jockeyTrainerTop3Rate != null &&
      horse.jockeyTrainerTop3Rate >= 0.25
    ) {
      factors.jockeyTrainer = cfg.jockeyTrainerBoost;
    }

    const sameCourseMin = ctx?.isAwt ? 0.28 : 0.35;
    if (
      horse.sameCourseTop3Rate != null &&
      horse.sameCourseTop3Rate >= sameCourseMin
    ) {
      factors.sameCourse = ctx?.isAwt
        ? Math.min(1.2, cfg.sameCourseBoost * 1.06)
        : cfg.sameCourseBoost;
    }

    if (horse.oddsMovementPct != null) {
      if (horse.oddsMovementPct <= steamThreshold) {
        factors.oddsSteam = steamBoost;
      } else if (horse.oddsMovementPct >= driftThreshold) {
        factors.oddsDrift = cfg.oddsDriftPenalty;
      }
    }

    if (input.sectionalPaceHint === "fast" && style === "back") {
      factors.sectional = cfg.sectionalBackBoost;
    }

    if (horse.draw >= 11 && horse.winOdds && horse.winOdds <= 10) {
      factors.outerHotPenalty = cfg.outerHotPenalty;
    }

    if (
      ctx &&
      ctx.upsetMultiplier >= 1.1 &&
      horse.winOdds &&
      horse.winOdds <= 5
    ) {
      factors.upsetHotPenalty = 1 / Math.sqrt(ctx.upsetMultiplier);
    }

    let adjusted =
      base *
      Object.values(factors).reduce((acc, v) => acc * v, 1);

    const minOuter = minOuterProb(distanceClass, horse.draw, cfg);
    if (minOuter > 0) adjusted = Math.max(adjusted, minOuter);

    const effLongMin =
      ctx?.effectiveLongshotMin ??
      (distanceClass === "long" ? cfg.longshotMinLong : cfg.longshotMin);
    const effLongMinLong = ctx?.effectiveLongshotMinLong ?? cfg.longshotMinLong;

    if (horse.winOdds && horse.winOdds >= 20) {
      adjusted = Math.max(
        adjusted,
        distanceClass === "long" ? effLongMinLong : effLongMin,
      );
    } else if (
      ctx &&
      ctx.upsetMultiplier >= 1.15 &&
      horse.winOdds &&
      horse.winOdds >= 15
    ) {
      adjusted = Math.max(adjusted, effLongMin * 0.9);
    }

    if (
      ctx?.isAwt &&
      ctx.upsetMultiplier >= 1.12 &&
      horse.winOdds &&
      horse.winOdds >= 8 &&
      horse.winOdds < 20
    ) {
      adjusted = Math.max(adjusted, effLongMin * 1.4);
    }

    adjusted = Math.min(0.85, Math.max(0.03, adjusted));

    return {
      horseNo: horse.horseNo,
      horseName: horse.horseName,
      draw: horse.draw,
      jockey: horse.jockey,
      trainer: horse.trainer,
      winOdds: horse.winOdds,
      baseScore: base,
      adjustedProbability: adjusted,
      grade: gradeFromProbability(adjusted, cfg),
      jockeyTier: jTier,
      runningStyle: style,
      stableRole: stableRoles.get(horse.horseNo) ?? "solo",
      factors,
      summary: `${gradeFromProbability(adjusted, cfg)}級 ${style} 檔${horse.draw}`,
    };
  });

  return results.sort((a, b) => b.adjustedProbability - a.adjustedProbability);
}

export function runV38Checks(
  scores: HorseScoreResult[],
  fieldSize: number,
  config?: Partial<V38Config> | null,
): Record<string, boolean> {
  const cfg = mergeV38Config(config ?? DEFAULT_V38_CONFIG);
  const under10 = scores.filter((s) => (s.winOdds ?? 99) <= 10);
  const outer = scores.filter((s) => s.draw >= 8);
  const longshots = scores.filter((s) => (s.winOdds ?? 0) >= 20);

  return {
    outerMinGuaranteed: outer.every(
      (s) => s.adjustedProbability >= cfg.minOuterSprint * 0.5,
    ),
    longshotMin5pct: longshots.every(
      (s) => s.adjustedProbability >= cfg.longshotMin,
    ),
    hasUnder10xInTop4: under10.some((s) =>
      scores.slice(0, 4).some((t) => t.horseNo === s.horseNo),
    ),
    comboAHas3Under10x: under10.length >= 3,
    largeField: fieldSize >= 20,
    noAutoExcludeOuter: outer.some((s) => s.grade !== "D"),
  };
}
