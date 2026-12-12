import type {
  FootballAnalysisMeta,
  FootballAnalysisResult,
  FootballHadProbs,
  FootballMarketBreakdown,
  FootballPick,
} from "@/types/football";
import { pickBestHadLeg } from "./analyze-match";
import type { FbConfig } from "./fb-config";
import { mergeFbConfig } from "./fb-config";
import {
  applyLeagueStrictness,
  detectLeagueTier,
  LEAGUE_TIER_LABEL,
  type FootballLeagueTier,
} from "./league-profile";

type HadKey = "home" | "draw" | "away";

function argmaxHad(p: FootballHadProbs): HadKey {
  const entries: [HadKey, number][] = [
    ["home", p.home],
    ["draw", p.draw],
    ["away", p.away],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]![0];
}

function hadEdge(p: FootballHadProbs): number {
  const sorted = [p.home, p.draw, p.away].sort((a, b) => b - a);
  return (sorted[0] ?? 0) - (sorted[1] ?? 0);
}

function breakdownFromFused(
  had: FootballMarketBreakdown,
  fused: FootballHadProbs,
): FootballMarketBreakdown {
  const fusedMap: Record<HadKey, number> = {
    home: fused.home,
    draw: fused.draw,
    away: fused.away,
  };
  return {
    overround: had.overround,
    legs: had.legs.map((leg) => {
      const key = leg.key as HadKey;
      const fairProb = fusedMap[key] ?? leg.fairProb;
      return {
        ...leg,
        fairProb,
        ev: fairProb * leg.odds - 1,
      };
    }),
  };
}

function formSamplesOk(
  result: FootballAnalysisResult,
  minPerVenue: number,
): boolean {
  const form = result.phaseC?.formLambdas;
  if (!form) return false;
  return (
    form.homeVenueSample >= minPerVenue &&
    form.awayVenueSample >= minPerVenue
  );
}

function marketModelConflict(
  market: FootballHadProbs,
  fused: FootballHadProbs,
  minModelPeak: number,
): boolean {
  const m = argmaxHad(market);
  const f = argmaxHad(fused);
  if (m === f) return false;
  const peak = Math.max(fused.home, fused.draw, fused.away);
  return peak >= minModelPeak;
}

function confidenceFromPick(
  pick: FootballPick | null,
  fused: FootballHadProbs | null,
  edge: number,
): FootballAnalysisMeta["confidence"] {
  if (!pick) return "skip";
  if (pick.market !== "HAD" || !fused) {
    return pick.confidence === "high" ? "medium" : pick.confidence;
  }
  const key = pick.selectionKey as HadKey;
  const prob =
    key === "home"
      ? fused.home
      : key === "draw"
        ? fused.draw
        : fused.away;
  if (prob >= 0.45 && edge >= 0.1) return "high";
  if (prob >= 0.36 && edge >= 0.07) return "medium";
  return "low";
}

function rebuildSummary(
  result: FootballAnalysisResult,
  primary: FootballPick | null,
  meta: FootballAnalysisMeta,
): string {
  if (meta.skipReason && primary?.market === "HAD") {
    /* 僅略過 HAD 時仍有讓球／大細主推 */
  }
  if (!primary) {
    if (meta.skipReason) {
      return `本場不建議主客和：${meta.skipReason}（${meta.leagueTierLabel}）`;
    }
    return "暫無達標建議；請調低門檻或選其他場次。";
  }
  const src =
    meta.hadPickSource === "fused"
      ? "融合模型"
      : meta.hadPickSource === "market"
        ? "盤口"
        : "";
  let s = `建議留意【${primary.market}】${primary.selection} @ ${primary.odds.toFixed(2)}（信心 ${meta.confidence}${src && primary.market === "HAD" ? ` · ${src}` : ""}）`;
  if (meta.skipReason && primary.market !== "HAD") {
    s += `。主客和：${meta.skipReason}`;
  }
  if (result.phaseC?.fusedHad && primary.market === "HAD") {
    const f = result.phaseC.fusedHad;
    s += `。融合 HAD：主 ${(f.home * 100).toFixed(1)}% · 和 ${(f.draw * 100).toFixed(1)}% · 客 ${(f.away * 100).toFixed(1)}%`;
  }
  if (result.poisson?.topScores[0]) {
    s += `。波膽模型首推 ${result.poisson.topScores[0].label}`;
  }
  return s;
}

export function finalizeFootballAnalysis(
  result: FootballAnalysisResult,
  config?: Partial<FbConfig> | null,
): FootballAnalysisResult & { meta: FootballAnalysisMeta } {
  const tier = detectLeagueTier(result.row.tournament);
  const cfg = applyLeagueStrictness(mergeFbConfig(config), tier);

  const fused = result.phaseC?.fusedHad ?? result.poisson?.modelHad ?? null;
  const marketFair =
    result.had != null
      ? {
          home:
            result.had.legs.find((l) => l.key === "home")?.fairProb ?? 1 / 3,
          draw:
            result.had.legs.find((l) => l.key === "draw")?.fairProb ?? 1 / 3,
          away:
            result.had.legs.find((l) => l.key === "away")?.fairProb ?? 1 / 3,
        }
      : null;

  let skipReason: string | null = null;
  let canRecommendHad = true;
  let marketModelAgree = true;

  if (!result.had) {
    canRecommendHad = false;
  } else if (result.had.overround > cfg.hadOverroundMax) {
    skipReason = `主客和盤 overround ${(result.had.overround * 100).toFixed(1)}% 偏高`;
    canRecommendHad = false;
  } else if (!formSamplesOk(result, cfg.minFormSamplesPerVenue)) {
    skipReason = `戰績樣本不足（需主／客各至少 ${cfg.minFormSamplesPerVenue} 場，${LEAGUE_TIER_LABEL[tier]}）`;
    canRecommendHad = false;
  } else if (fused && hadEdge(fused) < cfg.fusedHadMinEdge) {
    skipReason = `融合模型方向不明（最高與次高差距 < ${(cfg.fusedHadMinEdge * 100).toFixed(0)}%）`;
    canRecommendHad = false;
  } else if (marketFair && fused) {
    marketModelAgree = !marketModelConflict(
      marketFair,
      fused,
      cfg.marketModelConflictMinPeak,
    );
    if (!marketModelAgree) {
      skipReason = "盤口熱門與 Dixon–Coles 融合方向相反";
      canRecommendHad = false;
    }
  }

  const nonHadPicks = result.picks.filter((p) => p.market !== "HAD");
  let hadPick: FootballPick | null = null;
  let hadPickSource: FootballAnalysisMeta["hadPickSource"] = "none";

  if (canRecommendHad && result.had) {
    if (cfg.useFusedHadForPrimary >= 1 && fused) {
      const repick = pickBestHadLeg(breakdownFromFused(result.had, fused), cfg);
      if (repick) {
        hadPick = {
          ...repick,
          reason: `融合 HAD 主推：${repick.reason}`,
        };
        hadPickSource = "fused";
      }
    } else {
      hadPick = result.picks.find((p) => p.market === "HAD") ?? null;
      if (hadPick) hadPickSource = "market";
    }
  }

  const picks = hadPick ? [hadPick, ...nonHadPicks] : nonHadPicks;
  const primary = hadPick ?? picks[0] ?? null;

  const edge = fused ? hadEdge(fused) : 0;
  const confidence = confidenceFromPick(primary, fused, edge);

  const meta: FootballAnalysisMeta = {
    leagueTier: tier,
    leagueTierLabel: LEAGUE_TIER_LABEL[tier],
    confidence,
    skipReason: canRecommendHad ? null : skipReason,
    hadPickSource,
    marketModelAgree,
  };

  return {
    ...result,
    picks,
    primary,
    summary: rebuildSummary(result, primary, meta),
    disclaimer:
      result.disclaimer +
      " 主推 HAD 已對齊 Phase C 融合（樣本不足或盤模衝突時略過主客和）。",
    meta,
  };
}