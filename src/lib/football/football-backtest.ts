import type { FootballReviewResult, FootballAnalysisResult } from "@/types/football";
import type { FbConfig } from "./fb-config";

export interface FootballBacktestSummary {
  configured: boolean;
  totalReviews: number;
  totalAnalyses: number;
  hadPicks: number;
  hadHits: number;
  hadHitRate: number;
  crsPicks: number;
  crsHits: number;
  crsHitRate: number;
  hilPicks: number;
  hilHits: number;
  hilHitRate: number;
  crsModelHits: number;
  crsModelTotal: number;
  crsModelHitRate: number;
  simulatedUnits: number;
  simulatedReturn: number;
  simulatedRoi: number;
  recentReviews: Array<{
    matchId: string;
    matchDate: string | null;
    homeTeam: string;
    awayTeam: string;
    hitRate: number;
    summary: string;
  }>;
  xgSummary: {
    samples: number;
    avgLambdaHome: number;
    avgLambdaAway: number;
    avgMeanGoals: number;
  };
}

export interface FbTuningHint {
  parameter: keyof FbConfig;
  label: string;
  direction: "up" | "down";
  reason: string;
}

function aggregateHits(reviews: FootballReviewResult[]) {
  let hadPicks = 0;
  let hadHits = 0;
  let crsPicks = 0;
  let crsHits = 0;
  let hilPicks = 0;
  let hilHits = 0;
  let crsModelHits = 0;
  let crsModelTotal = 0;
  let simulatedUnits = 0;
  let simulatedReturn = 0;

  for (const r of reviews) {
    if (r.crsModelHit != null) {
      crsModelTotal++;
      if (r.crsModelHit) crsModelHits++;
    }
    for (const h of r.hits) {
      if (h.market === "HAD") {
        hadPicks++;
        if (h.hit) hadHits++;
      } else if (h.market === "CRS") {
        crsPicks++;
        if (h.hit) crsHits++;
      } else if (h.market === "HIL") {
        hilPicks++;
        if (h.hit) hilHits++;
      }
    }
    const hadHit = r.hits.find((h) => h.market === "HAD" && h.hit);
    if (hadHit) simulatedReturn += 1;
    simulatedUnits += 1;
  }

  return {
    hadPicks,
    hadHits,
    crsPicks,
    crsHits,
    hilPicks,
    hilHits,
    crsModelHits,
    crsModelTotal,
    simulatedUnits,
    simulatedReturn,
  };
}

export function summarizeXgFromAnalyses(
  payloads: FootballAnalysisResult[],
): FootballBacktestSummary["xgSummary"] {
  const withPoisson = payloads.filter((p) => p.poisson != null);
  if (!withPoisson.length) {
    return { samples: 0, avgLambdaHome: 0, avgLambdaAway: 0, avgMeanGoals: 0 };
  }
  let lh = 0;
  let la = 0;
  let mg = 0;
  for (const p of withPoisson) {
    lh += p.poisson!.lambdaHome;
    la += p.poisson!.lambdaAway;
    mg += p.poisson!.meanGoals ?? 0;
  }
  const n = withPoisson.length;
  return {
    samples: n,
    avgLambdaHome: lh / n,
    avgLambdaAway: la / n,
    avgMeanGoals: mg / n,
  };
}

export function buildFootballBacktestSummary(
  reviews: FootballReviewResult[],
  analysesCount: number,
  analysisPayloads: FootballAnalysisResult[],
  meta: Array<{
    match_id: string;
    match_date: string | null;
    home_team: string;
    away_team: string;
  }>,
  configured: boolean,
): FootballBacktestSummary {
  const agg = aggregateHits(reviews);
  const recentReviews = reviews.slice(0, 15).map((r) => {
    const m = meta.find((x) => x.match_id === r.matchId);
    return {
      matchId: r.matchId,
      matchDate: m?.match_date ?? null,
      homeTeam: r.homeTeam,
      awayTeam: r.awayTeam,
      hitRate: r.hitRate,
      summary: r.summary,
    };
  });

  const simulatedRoi =
    agg.simulatedUnits > 0
      ? (agg.simulatedReturn - agg.simulatedUnits) / agg.simulatedUnits
      : 0;

  return {
    configured,
    totalReviews: reviews.length,
    totalAnalyses: analysesCount,
    hadPicks: agg.hadPicks,
    hadHits: agg.hadHits,
    hadHitRate: agg.hadPicks > 0 ? agg.hadHits / agg.hadPicks : 0,
    crsPicks: agg.crsPicks,
    crsHits: agg.crsHits,
    crsHitRate: agg.crsPicks > 0 ? agg.crsHits / agg.crsPicks : 0,
    hilPicks: agg.hilPicks,
    hilHits: agg.hilHits,
    hilHitRate: agg.hilPicks > 0 ? agg.hilHits / agg.hilPicks : 0,
    crsModelHits: agg.crsModelHits,
    crsModelTotal: agg.crsModelTotal,
    crsModelHitRate:
      agg.crsModelTotal > 0 ? agg.crsModelHits / agg.crsModelTotal : 0,
    simulatedUnits: agg.simulatedUnits,
    simulatedReturn: agg.simulatedReturn,
    simulatedRoi,
    recentReviews,
    xgSummary: summarizeXgFromAnalyses(analysisPayloads),
  };
}

export function suggestFbTuning(
  summary: FootballBacktestSummary,
  config: FbConfig,
): FbTuningHint[] {
  const hints: FbTuningHint[] = [];

  if (summary.totalReviews >= 5) {
    if (summary.hadHitRate < 0.35) {
      hints.push({
        parameter: "hadMinFairProb",
        label: "主客和最低公平概率",
        direction: "up",
        reason: `主客和命中率 ${(summary.hadHitRate * 100).toFixed(0)}% 偏低，可提高門檻減少長冷推介`,
      });
      hints.push({
        parameter: "minFormSamplesPerVenue",
        label: "HAD 最少戰績場數",
        direction: "up",
        reason: "冷門聯賽樣本噪聲大，可提高最少戰績場數再推主客和",
      });
      hints.push({
        parameter: "fusedHadMinEdge",
        label: "融合 HAD 最小差距",
        direction: "up",
        reason: "方向不明場次增加，可提高融合概率差距門檻",
      });
    } else if (summary.hadHitRate > 0.55 && summary.hadPicks < summary.totalReviews * 0.7) {
      hints.push({
        parameter: "hadMinFairProb",
        label: "主客和最低公平概率",
        direction: "down",
        reason: "命中率良好但推介偏少，可略降門檻增加覆蓋",
      });
    }

    if (summary.crsPicks > 0 && summary.crsHitRate < 0.08) {
      hints.push({
        parameter: "crsMinModelProb",
        label: "波膽最低模型概率",
        direction: "up",
        reason: `波膽命中率 ${(summary.crsHitRate * 100).toFixed(1)}%，建議只推更高模型概率的比分`,
      });
    }

    if (summary.crsModelHitRate > 0.2 && summary.crsModelTotal >= 5) {
      hints.push({
        parameter: "crsTopN",
        label: "波膽推介數",
        direction: "up",
        reason: "Poisson 首推命中率尚可，可略增波膽推介數",
      });
    }

    if (summary.hilPicks >= 5 && summary.hilHitRate < 0.4) {
      hints.push({
        parameter: "hilMinEv",
        label: "大細最低 EV",
        direction: "up",
        reason: "大細表現偏弱，收緊大細推介條件",
      });
    }
  }

  return hints.slice(0, 5);
}

export function applyFbTuningHints(
  config: FbConfig,
  hints: FbTuningHint[],
): FbConfig {
  const next = { ...config };
  for (const h of hints) {
    const step =
      h.parameter === "crsTopN" || h.parameter === "poissonMaxGoals"
        ? 1
        : h.parameter === "maxOdds" || h.parameter === "crsMaxOdds"
          ? 5
          : 0.02;
    const cur = next[h.parameter] as number;
    if (typeof cur !== "number") continue;
    if (h.direction === "up") {
      (next[h.parameter] as number) = Math.min(
        cur + step,
        h.parameter.includes("Max") ? 200 : 0.55,
      );
    } else {
      (next[h.parameter] as number) = Math.max(cur - step, 0.03);
    }
  }
  return next;
}