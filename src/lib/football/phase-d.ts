import type { FootballAnalysisResult, FootballMatchResultRow } from "@/types/football";
import { buildFootballPhaseDMetrics } from "./advanced-metrics";
import { type FbConfig, mergeFbConfig } from "./fb-config";
import { overUnderProbs, parseHilLine } from "./hil-model";

function hilModelFromResult(
  result: FootballAnalysisResult,
  cfg: FbConfig,
): import("@/types/football").FootballPhaseDModel["hilModel"] {
  if (!result.poisson) return null;
  const line = parseHilLine(result.hilCondition);
  if (line == null) return null;

  const rho = result.phaseC?.rho ?? cfg.dcRho;
  const { over, under, meanTotal } = overUnderProbs(
    result.poisson.lambdaHome,
    result.poisson.lambdaAway,
    line,
    cfg.poissonMaxGoals,
    rho,
  );

  return {
    line,
    overProb: over,
    underProb: under,
    meanTotalGoals: meanTotal,
  };
}

export function applyFootballPhaseD(
  result: FootballAnalysisResult,
  matchResults: FootballMatchResultRow[],
  config?: Partial<FbConfig> | null,
): FootballAnalysisResult {
  const cfg = mergeFbConfig(config);
  const base = buildFootballPhaseDMetrics(
    result.row.homeTeam,
    result.row.awayTeam,
    result.row.matchDate,
    matchResults,
    result.matchId,
  );

  if (!base) {
    return { ...result, phaseD: null };
  }

  const hilModel = hilModelFromResult(result, cfg);
  const phaseD = { ...base, hilModel };

  let disclaimer = result.disclaimer;
  if (hilModel) {
    disclaimer +=
      " Phase D：賽果 xG／PPDA 代理＋大細模型概率；HHA／HIL 走勢見盤口區塊。";
  } else {
    disclaimer += " Phase D：賽果 xG／PPDA 代理（無大細盤或未開 Poisson）。";
  }

  return {
    ...result,
    phaseD,
    disclaimer,
  };
}