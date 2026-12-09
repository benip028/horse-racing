import type { FootballMatch } from "@gikndue/hkjc-api";
import { analyzeFootballMatch } from "./analyze-match";
import { mergeFbConfig, type FbConfig } from "./fb-config";
import { mapFootballMatchToRow } from "./hkjc-football";
import type { FootballMatchRow } from "@/types/football";
import type {
  FootballAccumulatorLeg,
  FootballAccumulatorResult,
  FootballAccumulatorSlip,
} from "@/types/football";

const LIVE_STATUSES =
  /FIRSTHALF|SECONDHALF|HALFTIME|INPLAY|LIVE|PLAYING/i;
const ENDED_STATUSES = /END|PAYOUT|COMPLETE|RESULT|VOID/i;

export function isFootballMatchBettable(row: FootballMatchRow): boolean {
  if (row.score?.trim()) return false;
  const status = row.status ?? "";
  if (ENDED_STATUSES.test(status)) return false;
  if (LIVE_STATUSES.test(status)) return false;
  return true;
}

export function pickHadStrongestLeg(
  match: FootballMatch,
  cfg: FbConfig,
  accaMinFairProb: number,
): FootballAccumulatorLeg | null {
  const analysis = analyzeFootballMatch(match, cfg);
  const had = analysis.had;
  if (!had || had.legs.length === 0) return null;

  const eligible = had.legs.filter(
    (l) => l.odds <= cfg.maxOdds && l.fairProb >= accaMinFairProb,
  );
  if (eligible.length === 0) return null;

  const top = [...eligible].sort((a, b) => b.fairProb - a.fairProb)[0]!;
  const row = analysis.row;

  return {
    matchId: analysis.matchId,
    matchDate: row.matchDate,
    kickOffTime: row.kickOffTime,
    tournament: row.tournament,
    homeTeam: row.homeTeam,
    awayTeam: row.awayTeam,
    market: "HAD",
    selection: top.label,
    selectionKey: top.key,
    odds: top.odds,
    fairProb: top.fairProb,
    ev: top.ev,
  };
}

function buildSlip(
  fold: number,
  legs: FootballAccumulatorLeg[],
): FootballAccumulatorSlip {
  const combinedOdds = legs.reduce((p, l) => p * l.odds, 1);
  const jointFairProb = legs.reduce((p, l) => p * l.fairProb, 1);
  return {
    fold,
    label: `${fold}串1`,
    legs,
    combinedOdds,
    jointFairProb,
  };
}

export function buildFootballAccumulatorResult(options: {
  matches: FootballMatch[];
  fbConfig?: Partial<FbConfig> | null;
  accaMinFairProb?: number;
  minFold?: number;
  maxFold?: number;
  topLegsLimit?: number;
}): FootballAccumulatorResult {
  const cfg = mergeFbConfig(options.fbConfig);
  const accaMinFairProb =
    options.accaMinFairProb ?? Math.max(cfg.hadMinFairProb, 0.34);
  const minFold = options.minFold ?? 3;
  const maxFold = options.maxFold ?? 7;
  const topLegsLimit = options.topLegsLimit ?? 7;

  const bettable = options.matches.filter((m) =>
    isFootballMatchBettable(mapFootballMatchToRow(m)),
  );

  const legs: FootballAccumulatorLeg[] = [];
  for (const match of bettable) {
    const leg = pickHadStrongestLeg(match, cfg, accaMinFairProb);
    if (leg) legs.push(leg);
  }

  legs.sort((a, b) => b.fairProb - a.fairProb);
  const topLegs = legs.slice(0, topLegsLimit);

  const slips: FootballAccumulatorSlip[] = [];
  const maxLegs = Math.min(maxFold, topLegs.length);
  for (let fold = minFold; fold <= maxLegs; fold++) {
    slips.push(buildSlip(fold, topLegs.slice(0, fold)));
  }

  return {
    scannedAt: new Date().toISOString(),
    bettableCount: bettable.length,
    qualifiedCount: legs.length,
    topLegs,
    slips,
    disclaimer:
      "主客和過關：每場取去水後公平概率最高的一項；聯乘概率假設獨立，僅供參考。實際投注請留意馬會過關規則與投注上限。",
  };
}