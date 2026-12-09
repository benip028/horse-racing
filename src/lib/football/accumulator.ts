import type { FootballMatch } from "@gikndue/hkjc-api";
import { analyzeFootballMatch, pickBestHadLeg } from "./analyze-match";
import { mergeFbConfig, type FbConfig } from "./fb-config";
import { mapFootballMatchToRow } from "./hkjc-football";
import type { FootballMatchRow } from "@/types/football";
import type {
  FootballAccumulatorLeg,
  FootballAccumulatorResult,
  FootballAccumulatorSlip,
} from "@/types/football";

export const DEFAULT_ACCA_MIN_ODDS = 1.5;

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

export function pickHadAccumulatorLeg(
  match: FootballMatch,
  cfg: FbConfig,
  options: { accaMinFairProb: number; accaMinOdds: number },
): FootballAccumulatorLeg | null {
  const analysis = analyzeFootballMatch(match, cfg);
  const had = analysis.had;
  if (!had) return null;

  const pick = pickBestHadLeg(had, cfg, {
    minOdds: options.accaMinOdds,
    maxOdds: cfg.maxOdds,
    minFairProb: options.accaMinFairProb,
    minEv: cfg.hadMinEv,
  });
  if (!pick) return null;

  const row = analysis.row;
  return {
    matchId: analysis.matchId,
    matchDate: row.matchDate,
    kickOffTime: row.kickOffTime,
    tournament: row.tournament,
    homeTeam: row.homeTeam,
    awayTeam: row.awayTeam,
    market: "HAD",
    selection: pick.selection,
    selectionKey: pick.selectionKey,
    odds: pick.odds,
    fairProb: pick.fairProb,
    ev: pick.ev,
    reason: pick.reason,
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

function rankLegsForAccumulator(legs: FootballAccumulatorLeg[]): FootballAccumulatorLeg[] {
  return [...legs].sort((a, b) => {
    const dev = b.ev - a.ev;
    if (Math.abs(dev) > 0.008) return dev;
    return b.fairProb - a.fairProb;
  });
}

export function buildFootballAccumulatorResult(options: {
  matches: FootballMatch[];
  fbConfig?: Partial<FbConfig> | null;
  accaMinFairProb?: number;
  accaMinOdds?: number;
  minFold?: number;
  maxFold?: number;
  topLegsLimit?: number;
}): FootballAccumulatorResult {
  const cfg = mergeFbConfig(options.fbConfig);
  const accaMinOdds = options.accaMinOdds ?? DEFAULT_ACCA_MIN_ODDS;
  const accaMinFairProb =
    options.accaMinFairProb ?? cfg.hadMinFairProb;
  const minFold = options.minFold ?? 3;
  const maxFold = options.maxFold ?? 7;
  const topLegsLimit = options.topLegsLimit ?? 7;

  const bettable = options.matches.filter((m) =>
    isFootballMatchBettable(mapFootballMatchToRow(m)),
  );

  const legs: FootballAccumulatorLeg[] = [];
  for (const match of bettable) {
    const leg = pickHadAccumulatorLeg(match, cfg, {
      accaMinFairProb,
      accaMinOdds,
    });
    if (leg) legs.push(leg);
  }

  const ranked = rankLegsForAccumulator(legs);
  const topLegs = ranked.slice(0, topLegsLimit);

  const slips: FootballAccumulatorSlip[] = [];
  const maxLegs = Math.min(maxFold, topLegs.length);
  for (let fold = minFold; fold <= maxLegs; fold++) {
    slips.push(buildSlip(fold, topLegs.slice(0, fold)));
  }

  return {
    scannedAt: new Date().toISOString(),
    bettableCount: bettable.length,
    qualifiedCount: legs.length,
    accaMinOdds,
    accaMinFairProb,
    topLegs,
    slips,
    disclaimer:
      `主客和過關：每場經與單場分析相同的去水／EV 規則篩選，且單場賠率≥${accaMinOdds.toFixed(2)}（排除超低賠熱門膽）。聯乘概率假設獨立，僅供參考。`,
  };
}