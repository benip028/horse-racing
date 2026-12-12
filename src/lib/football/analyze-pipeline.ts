import type { FootballMatch } from "@gikndue/hkjc-api";
import type {
  FootballAnalysisResult,
  FootballMatchResultRow,
} from "@/types/football";
import { analyzeFootballMatch } from "./analyze-match";
import { buildFootballFundamentals } from "./fundamentals";
import type { FbConfig } from "./fb-config";
import { mergeFbConfig } from "./fb-config";
import { finalizeFootballAnalysis } from "./finalize-analysis";
import { applyFootballPhaseC } from "./phase-c";
import { applyFootballPhaseD } from "./phase-d";

export function runFullFootballAnalysis(
  match: FootballMatch,
  matchResults: FootballMatchResultRow[],
  config?: Partial<FbConfig> | null,
): FootballAnalysisResult & { meta: NonNullable<FootballAnalysisResult["meta"]> } {
  const fbConfig = mergeFbConfig(config);
  let result = analyzeFootballMatch(match, fbConfig);

  result.fundamentals = buildFootballFundamentals(
    result.row.homeTeam,
    result.row.awayTeam,
    result.row.matchDate,
    matchResults,
    result.matchId,
  );

  result = applyFootballPhaseC(
    result,
    result.fundamentals,
    matchResults,
    fbConfig,
  );
  result = applyFootballPhaseD(result, matchResults, fbConfig);

  return finalizeFootballAnalysis(result, fbConfig);
}