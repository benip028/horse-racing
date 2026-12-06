import type {
  FootballMatchResultRow,
  FootballPhaseDModel,
  FootballTeamRating,
} from "@/types/football";

const RATING_N = 10;
const LEAGUE_WINDOW_DAYS = 120;

function teamMatches(
  team: string,
  pool: FootballMatchResultRow[],
): FootballMatchResultRow[] {
  return pool.filter(
    (r) => r.homeTeam === team || r.awayTeam === team,
  );
}

function goalsRates(
  team: string,
  list: FootballMatchResultRow[],
): { gf: number; ga: number; n: number } {
  let gf = 0;
  let ga = 0;
  for (const r of list) {
    const home = r.homeTeam === team;
    gf += home ? r.homeScore : r.awayScore;
    ga += home ? r.awayScore : r.homeScore;
  }
  return { gf, ga, n: list.length };
}

function leagueAvgGoalsPerTeam(pool: FootballMatchResultRow[]): number {
  if (!pool.length) return 1.35;
  let total = 0;
  for (const r of pool) total += r.homeScore + r.awayScore;
  return total / (pool.length * 2);
}

function buildRating(
  team: string,
  pool: FootballMatchResultRow[],
  leagueAvg: number,
): FootballTeamRating {
  const list = teamMatches(team, pool)
    .sort((a, b) => b.matchDate.localeCompare(a.matchDate))
    .slice(0, RATING_N);
  const { gf, ga, n } = goalsRates(team, list);
  const gfp = n > 0 ? gf / n : leagueAvg;
  const gap = n > 0 ? ga / n : leagueAvg;
  const attackIndex = gfp / leagueAvg;
  const defenseIndex = gap / leagueAvg;
  const ppdaProxy = gap / Math.max(0.35, gfp);

  return {
    team,
    sampleSize: n,
    attackIndex,
    defenseIndex,
    goalsForPerGame: gfp,
    goalsAgainstPerGame: gap,
    ppdaProxy,
    tempoIndex: gfp + gap,
  };
}

export function buildFootballPhaseDMetrics(
  homeTeam: string,
  awayTeam: string,
  matchDate: string,
  results: FootballMatchResultRow[],
  excludeMatchId?: string,
): FootballPhaseDModel | null {
  const day = matchDate.slice(0, 10);
  const cutoff = new Date(day);
  cutoff.setDate(cutoff.getDate() - LEAGUE_WINDOW_DAYS);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const pool = results.filter(
    (r) =>
      r.matchId !== excludeMatchId &&
      r.matchDate < day &&
      r.matchDate >= cutoffStr,
  );

  if (pool.length < 8) {
    return {
      leagueAvgGoals: 1.35,
      homeRating: emptyRating(homeTeam),
      awayRating: emptyRating(awayTeam),
      xgProxy: { home: 0, away: 0, total: 0 },
      ppdaNote:
        "賽果樣本不足（需近 120 日內至少 8 場），xG／PPDA 為粗估或無法計算。",
      hilModel: null,
      xgNarrative: "請多同步馬會賽程以累積賽果庫。",
      note: "Phase D 指標為「入球率衍生」代理，非 Opta／StatsBomb xG 或真實 PPDA。",
      insufficientSample: true,
    };
  }

  const leagueAvg = leagueAvgGoalsPerTeam(pool);
  const homeRating = buildRating(homeTeam, pool, leagueAvg);
  const awayRating = buildRating(awayTeam, pool, leagueAvg);

  const xgHome = Math.max(
    0.15,
    homeRating.attackIndex * awayRating.defenseIndex * leagueAvg,
  );
  const xgAway = Math.max(
    0.15,
    awayRating.attackIndex * homeRating.defenseIndex * leagueAvg,
  );

  let xgNarrative = `${homeTeam} 進攻指數 ${homeRating.attackIndex.toFixed(2)}、失球 ${homeRating.defenseIndex.toFixed(2)}；${awayTeam} 進攻 ${awayRating.attackIndex.toFixed(2)}、失球 ${awayRating.defenseIndex.toFixed(2)}。`;
  if (xgHome + xgAway > leagueAvg * 2.35) {
    xgNarrative += " 預期節奏偏開、總 xG 偏高。";
  } else if (xgHome + xgAway < leagueAvg * 1.85) {
    xgNarrative += " 預期節奏偏緊、總 xG 偏低。";
  }

  const ppdaNote = `PPDA 代理（愈高表示每單位進攻產出下失球愈多／防線較被動）：主 ${homeRating.ppdaProxy.toFixed(2)}、客 ${awayRating.ppdaProxy.toFixed(2)}（樣本各 ${homeRating.sampleSize}／${awayRating.sampleSize} 場，聯賽均值入球 ${leagueAvg.toFixed(2)}）。`;

  return {
    leagueAvgGoals: leagueAvg,
    homeRating,
    awayRating,
    xgProxy: {
      home: xgHome,
      away: xgAway,
      total: xgHome + xgAway,
    },
    ppdaNote,
    hilModel: null,
    xgNarrative,
    note: "xG 為攻擊×對手防守×聯賽均值之代理；非射門品質模型。",
    insufficientSample: false,
  };
}

function emptyRating(team: string): FootballTeamRating {
  return {
    team,
    sampleSize: 0,
    attackIndex: 1,
    defenseIndex: 1,
    goalsForPerGame: 0,
    goalsAgainstPerGame: 0,
    ppdaProxy: 1,
    tempoIndex: 0,
  };
}