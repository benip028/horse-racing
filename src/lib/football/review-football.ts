import type { FootballMatch } from "@gikndue/hkjc-api";
import type {
  FootballAnalysisResult,
  FootballIntegrityAssessment,
  FootballReviewHit,
  FootballReviewResult,
} from "@/types/football";
import { crsKey } from "./crs";

function parseOutcome(
  home: number,
  away: number,
): "home" | "draw" | "away" {
  if (home > away) return "home";
  if (home < away) return "away";
  return "draw";
}

const OUTCOME_ZH: Record<string, string> = {
  home: "主勝",
  draw: "和局",
  away: "客勝",
};

export function reviewFootballMatch(
  match: FootballMatch,
  analysis: FootballAnalysisResult | null,
  integrity: FootballIntegrityAssessment | null = null,
): FootballReviewResult | null {
  const r = match.runningResult;
  if (!r || r.homeScore == null || r.awayScore == null) return null;

  const home = Number(r.homeScore);
  const away = Number(r.awayScore);
  const outcome = parseOutcome(home, away);
  const actualScore = `${home}:${away}`;

  const hits: FootballReviewHit[] = [];

  if (analysis) {
    for (const pick of analysis.picks) {
      if (pick.market === "HAD") {
        const key = pick.selectionKey;
        const hit =
          (key === "home" && outcome === "home") ||
          (key === "draw" && outcome === "draw") ||
          (key === "away" && outcome === "away");
        hits.push({
          market: "HAD",
          predicted: pick.selection,
          hit,
          detail: hit
            ? `賽果 ${OUTCOME_ZH[outcome]}`
            : `實際 ${OUTCOME_ZH[outcome]}`,
        });
      } else if (pick.market === "CRS") {
        const key = pick.selectionKey;
        const hit = key === crsKey(home, away);
        hits.push({
          market: "CRS",
          predicted: pick.selection,
          hit,
          detail: hit ? `命中 ${actualScore}` : `實際 ${actualScore}`,
        });
      } else if (pick.market === "HIL") {
        const line = analysis.hilCondition
          ? Number(analysis.hilCondition)
          : null;
        const total = home + away;
        const over = line != null ? total > line : null;
        const hit =
          over != null &&
          ((pick.selectionKey === "over" && over) ||
            (pick.selectionKey === "under" && !over));
        hits.push({
          market: "HIL",
          predicted: pick.selection,
          hit: Boolean(hit),
          detail: line != null ? `總入球 ${total}（盤 ${line}）` : `總入球 ${total}`,
        });
      }
    }
  }

  const modelTop = analysis?.poisson?.topScores[0];
  const crsModelHit =
    modelTop != null &&
    modelTop.home === home &&
    modelTop.away === away;

  const n = hits.length;
  const hitCount = hits.filter((h) => h.hit).length;
  const hitRate = n > 0 ? hitCount / n : 0;

  let summary = `賽果 ${actualScore}（${OUTCOME_ZH[outcome]}）`;
  if (analysis) {
    summary += `。推介命中 ${hitCount}/${n}`;
    if (crsModelHit) summary += "；波膽模型首推命中";
  } else {
    summary += "。尚無已儲存賽前分析，無法比對推介";
  }

  return {
    matchId: match.id,
    homeTeam: match.homeTeam?.name_ch ?? "",
    awayTeam: match.awayTeam?.name_ch ?? "",
    actualScore,
    actualHome: home,
    actualAway: away,
    hadOutcome: outcome,
    integrity,
    hits,
    hitRate,
    crsModelHit,
    summary,
    analyzedAt: analysis?.analyzedAt ?? null,
  };
}