import type { FootballMatchResultRow } from "@/types/football";

const FORM_N = 5;

function teamRates(
  team: string,
  results: FootballMatchResultRow[],
  venue: "home" | "away",
  beforeDate: string,
): { gf: number; ga: number; n: number } {
  const list = results
    .filter((r) => {
      if (r.matchDate >= beforeDate) return false;
      return venue === "home" ? r.homeTeam === team : r.awayTeam === team;
    })
    .sort((a, b) => b.matchDate.localeCompare(a.matchDate))
    .slice(0, FORM_N);

  let gf = 0;
  let ga = 0;
  for (const r of list) {
    if (venue === "home") {
      gf += r.homeScore;
      ga += r.awayScore;
    } else {
      gf += r.awayScore;
      ga += r.homeScore;
    }
  }
  return { gf, ga, n: list.length };
}

/**
 * 由主場／客場近況入球率估計 λ（與市場 λ 混合用）
 */
export function estimateFormLambdas(
  homeTeam: string,
  awayTeam: string,
  matchDate: string,
  results: FootballMatchResultRow[],
  excludeMatchId?: string,
): {
  lambdaHome: number;
  lambdaAway: number;
  homeVenueSample: number;
  awayVenueSample: number;
} | null {
  const day = matchDate.slice(0, 10);
  const pool = results.filter(
    (r) => r.matchId !== excludeMatchId && r.matchDate < day,
  );

  const hHome = teamRates(homeTeam, pool, "home", day);
  const aAway = teamRates(awayTeam, pool, "away", day);

  if (hHome.n === 0 || aAway.n === 0) return null;

  const homeAttack = hHome.gf / hHome.n;
  const homeDefense = hHome.ga / hHome.n;
  const awayAttack = aAway.gf / aAway.n;
  const awayDefense = aAway.ga / aAway.n;

  const lambdaHome = Math.max(0.15, (homeAttack + awayDefense) / 2);
  const lambdaAway = Math.max(0.15, (awayAttack + homeDefense) / 2);

  return {
    lambdaHome,
    lambdaAway,
    homeVenueSample: hHome.n,
    awayVenueSample: aAway.n,
  };
}