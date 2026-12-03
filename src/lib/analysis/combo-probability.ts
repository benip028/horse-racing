import type { HorseScoreResult, ProbabilityGrade } from "@/types/analysis";

/** Normalize win probabilities to sum ≈ 1 */
export function normalizeWinProbs(scores: HorseScoreResult[]): Map<number, number> {
  const raw = scores.map((s) => ({
    horseNo: s.horseNo,
    p: Math.max(0.01, s.adjustedProbability),
  }));
  const sum = raw.reduce((a, x) => a + x.p, 0);
  const map = new Map<number, number>();
  for (const x of raw) {
    map.set(x.horseNo, x.p / sum);
  }
  return map;
}

export function harvilleTierceProb(
  probs: Map<number, number>,
  a: number,
  b: number,
  c: number,
): number {
  const pa = probs.get(a) ?? 0;
  const pb = probs.get(b) ?? 0;
  const pc = probs.get(c) ?? 0;
  const rem1 = 1 - pa;
  const rem2 = 1 - pa - pb;
  if (pa <= 0 || rem1 <= 0 || rem2 <= 0) return 0;
  const pSecond = rem1 > 0 ? pb / rem1 : 0;
  const pThird = rem2 > 0 ? pc / rem2 : 0;
  return pa * pSecond * pThird;
}

export function quinellaProb(
  probs: Map<number, number>,
  a: number,
  b: number,
): number {
  const pa = probs.get(a) ?? 0;
  const pb = probs.get(b) ?? 0;
  if (a === b) return pa;
  const remA = 1 - pa;
  const remB = 1 - pb;
  if (remA <= 0 || remB <= 0) return 0;
  return pa * (pb / remA) + pb * (pa / remB);
}

/** Trio: top 3 in any order (simplified Harville sum) */
export function trioProb(
  probs: Map<number, number>,
  horses: [number, number, number],
): number {
  const [a, b, c] = horses;
  let total = 0;
  const perms = [
    [a, b, c],
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ] as const;
  for (const [x, y, z] of perms) {
    total += harvilleTierceProb(probs, x, y, z);
  }
  return total;
}

export interface ComboProbabilityResult {
  tiercePrimary: number;
  tierceBackup: number;
  trio: number;
  quinellaMain: number;
  winBanker: number;
  ev: {
    tiercePrimary: number | null;
    quinellaMain: number | null;
    winBanker: number | null;
  };
}

export function buildComboProbabilities(
  scores: HorseScoreResult[],
  picks: {
    tiercePrimary: [number, number, number];
    tierceBackup: [number, number, number];
    trio: [number, number, number];
    quinella: [number, number];
    winBanker: number;
  },
): ComboProbabilityResult {
  const probs = normalizeWinProbs(scores);
  const oddsMap = new Map(scores.map((s) => [s.horseNo, s.winOdds]));

  const tiercePrimary = harvilleTierceProb(
    probs,
    picks.tiercePrimary[0],
    picks.tiercePrimary[1],
    picks.tiercePrimary[2],
  );
  const tierceBackup = harvilleTierceProb(
    probs,
    picks.tierceBackup[0],
    picks.tierceBackup[1],
    picks.tierceBackup[2],
  );
  const trio = trioProb(probs, picks.trio);
  const quinellaMain = quinellaProb(
    probs,
    picks.quinella[0],
    picks.quinella[1],
  );
  const winBanker = probs.get(picks.winBanker) ?? 0;

  const evTierce =
    tiercePrimary > 0
      ? estimateTierceEv(tiercePrimary, picks.tiercePrimary, oddsMap)
      : null;
  const winOdds = oddsMap.get(picks.winBanker);
  const evWin =
    winOdds && winBanker > 0
      ? winBanker * winOdds - 1
      : null;
  const qOdds = estimateQuinellaOdds(picks.quinella, oddsMap);
  const evQin =
    qOdds && quinellaMain > 0 ? quinellaMain * qOdds - 1 : null;

  return {
    tiercePrimary,
    tierceBackup,
    trio,
    quinellaMain,
    winBanker,
    ev: {
      tiercePrimary: evTierce,
      quinellaMain: evQin,
      winBanker: evWin,
    },
  };
}

function estimateQuinellaOdds(
  pair: [number, number],
  odds: Map<number, number | null>,
): number | null {
  const o1 = odds.get(pair[0]);
  const o2 = odds.get(pair[1]);
  if (!o1 || !o2) return null;
  return Math.max(2, (o1 * o2) / 3);
}

function estimateTierceEv(
  prob: number,
  horses: [number, number, number],
  odds: Map<number, number | null>,
): number | null {
  const product = horses.reduce((acc, h) => {
    const o = odds.get(h);
    return o ? acc * o : acc;
  }, 1);
  if (product <= 1) return null;
  const impliedPayout = product * 0.15;
  return prob * impliedPayout - 1;
}

export function confidenceFromProb(p: number): "high" | "medium" | "low" {
  if (p >= 0.35) return "high";
  if (p >= 0.18) return "medium";
  return "low";
}

export function kellyFraction(prob: number, decimalOdds: number): number {
  if (decimalOdds <= 1 || prob <= 0) return 0;
  const b = decimalOdds - 1;
  const q = 1 - prob;
  const f = (b * prob - q) / b;
  return Math.max(0, Math.min(0.25, f * 0.5));
}

export function stakeFromKelly(
  prob: number,
  decimalOdds: number,
  bankroll: number,
): number {
  const f = kellyFraction(prob, decimalOdds);
  return Math.max(0, Math.round(bankroll * f));
}

export function calibrationBucket(
  grade: ProbabilityGrade,
): ProbabilityGrade {
  return grade;
}
