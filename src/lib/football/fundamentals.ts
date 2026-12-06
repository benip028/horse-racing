import type {
  FootballFundamentals,
  FootballH2HMatch,
  FootballH2HSummary,
  FootballMatchResultRow,
  FootballTeamFormSummary,
} from "@/types/football";

const FORM_N = 5;
const H2H_N = 15;

function parseScore(score: string | null | undefined): {
  home: number;
  away: number;
} | null {
  if (!score) return null;
  const m = score.replace(/\s/g, "").match(/^(\d+)[:\-](\d+)$/);
  if (!m) return null;
  return { home: Number(m[1]), away: Number(m[2]) };
}

function outcomeForTeam(
  homeScore: number,
  awayScore: number,
  team: string,
  homeTeam: string,
): "W" | "D" | "L" {
  const isHome = team === homeTeam;
  const gf = isHome ? homeScore : awayScore;
  const ga = isHome ? awayScore : homeScore;
  if (gf > ga) return "W";
  if (gf < ga) return "L";
  return "D";
}

function buildForm(
  team: string,
  results: FootballMatchResultRow[],
  venue: "all" | "home" | "away",
  beforeDate?: string,
): FootballTeamFormSummary {
  let list = results.filter((r) => {
    if (beforeDate && r.matchDate >= beforeDate) return false;
    if (venue === "home") return r.homeTeam === team;
    if (venue === "away") return r.awayTeam === team;
    return r.homeTeam === team || r.awayTeam === team;
  });
  list = list.sort((a, b) => b.matchDate.localeCompare(a.matchDate));
  const last = list.slice(0, FORM_N);

  let w = 0;
  let d = 0;
  let l = 0;
  let gf = 0;
  let ga = 0;
  const recent = last.map((r) => {
    const isHome = r.homeTeam === team;
    const opp = isHome ? r.awayTeam : r.homeTeam;
    const oc = outcomeForTeam(r.homeScore, r.awayScore, team, r.homeTeam);
    if (oc === "W") w += 1;
    else if (oc === "D") d += 1;
    else l += 1;
    const goalsFor = isHome ? r.homeScore : r.awayScore;
    const goalsAgainst = isHome ? r.awayScore : r.homeScore;
    gf += goalsFor;
    ga += goalsAgainst;
    return {
      date: r.matchDate,
      opponent: opp,
      score: `${r.homeScore}:${r.awayScore}`,
      venue: isHome ? ("主" as const) : ("客" as const),
      outcome: oc,
    };
  });

  return {
    team,
    venue,
    sampleSize: recent.length,
    wins: w,
    draws: d,
    losses: l,
    goalsFor: gf,
    goalsAgainst: ga,
    points: w * 3 + d,
    recent,
  };
}

function buildH2H(
  homeTeam: string,
  awayTeam: string,
  results: FootballMatchResultRow[],
  beforeDate?: string,
): FootballH2HSummary {
  const pair = results
    .filter((r) => {
      if (beforeDate && r.matchDate >= beforeDate) return false;
      const a =
        (r.homeTeam === homeTeam && r.awayTeam === awayTeam) ||
        (r.homeTeam === awayTeam && r.awayTeam === homeTeam);
      return a;
    })
    .sort((a, b) => b.matchDate.localeCompare(a.matchDate))
    .slice(0, H2H_N);

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  const matches: FootballH2HMatch[] = [];

  for (const r of pair) {
    const currentHomeAtVenue = r.homeTeam === homeTeam;
    let rel: "home" | "draw" | "away";
    if (r.homeScore === r.awayScore) {
      rel = "draw";
      draws += 1;
    } else if (r.homeScore > r.awayScore) {
      rel = currentHomeAtVenue ? "home" : "away";
      if (currentHomeAtVenue) homeWins += 1;
      else awayWins += 1;
    } else {
      rel = currentHomeAtVenue ? "away" : "home";
      if (currentHomeAtVenue) awayWins += 1;
      else homeWins += 1;
    }
    matches.push({
      date: r.matchDate,
      homeTeam: r.homeTeam,
      awayTeam: r.awayTeam,
      score: `${r.homeScore}:${r.awayScore}`,
      relToFixtureHome: rel,
    });
  }

  let homeUnbeaten = 0;
  for (const m of matches) {
    if (m.relToFixtureHome === "away") break;
    homeUnbeaten += 1;
  }

  return {
    total: pair.length,
    homeWins,
    draws,
    awayWins,
    homeUnbeatenVsAway: homeUnbeaten,
    matches,
  };
}

export function rowToResult(
  matchId: string,
  matchDate: string,
  tournament: string,
  homeTeam: string,
  awayTeam: string,
  score: string | null,
  status: string,
): FootballMatchResultRow | null {
  const parsed = parseScore(score);
  if (!parsed) return null;
  const ended =
    status.includes("ENDED") ||
    status.includes("PAYOUT") ||
    parsed != null;
  if (!ended) return null;
  return {
    matchId,
    matchDate: matchDate.slice(0, 10),
    tournament,
    homeTeam,
    awayTeam,
    homeScore: parsed.home,
    awayScore: parsed.away,
    status,
  };
}

export function buildFootballFundamentals(
  homeTeam: string,
  awayTeam: string,
  matchDate: string,
  results: FootballMatchResultRow[],
  excludeMatchId?: string,
): FootballFundamentals {
  const pool = results.filter(
    (r) => r.matchId !== excludeMatchId && r.matchDate < matchDate.slice(0, 10),
  );

  const homeForm = buildForm(homeTeam, pool, "all", matchDate);
  const awayForm = buildForm(awayTeam, pool, "all", matchDate);
  const homeAtHome = buildForm(homeTeam, pool, "home", matchDate);
  const awayAtAway = buildForm(awayTeam, pool, "away", matchDate);
  const h2h = buildH2H(homeTeam, awayTeam, pool, matchDate);

  let narrative = "";
  if (h2h.total >= 3 && h2h.homeUnbeatenVsAway >= 5) {
    narrative = `${homeTeam} 近 ${h2h.homeUnbeatenVsAway} 次對戰${awayTeam} 不敗（樣本內共 ${h2h.total} 場）。`;
  } else if (h2h.total > 0) {
    narrative = `對戰紀錄 ${h2h.total} 場：主（本場主隊視角）${h2h.homeWins} 勝 ${h2h.draws} 和 ${h2h.awayWins} 負。`;
  } else {
    narrative = "資料庫內尚無兩隊歷史對賽（可多同步幾次馬會賽程累積）。";
  }

  return {
    homeTeam,
    awayTeam,
    matchDate: matchDate.slice(0, 10),
    homeForm,
    awayForm,
    homeAtHome,
    awayAtAway,
    h2h,
    narrative,
    injuriesNote:
      "傷停：馬會 API 未提供；xG／PPDA 見 Phase D（入球率代理）。",
    sampleTotal: pool.length,
  };
}