import type { ScoreProb } from "./poisson";
import {
  hadProbsFromMatrix,
  scoreProbabilityMatrix,
} from "./poisson";

/** Dixon–Coles τ 修正（低比分相關） */
function tau(
  home: number,
  away: number,
  lambdaHome: number,
  lambdaAway: number,
  rho: number,
): number {
  if (home === 0 && away === 0) return 1 - lambdaHome * lambdaAway * rho;
  if (home === 0 && away === 1) return 1 + lambdaHome * rho;
  if (home === 1 && away === 0) return 1 + lambdaAway * rho;
  if (home === 1 && away === 1) return 1 - rho;
  return 1;
}

/**
 * Dixon–Coles 比分概率矩陣（獨立 Poisson × τ，再正規化）
 */
export function dixonColesScoreMatrix(
  lambdaHome: number,
  lambdaAway: number,
  maxGoals = 6,
  rho = -0.13,
): ScoreProb[] {
  const base = scoreProbabilityMatrix(lambdaHome, lambdaAway, maxGoals);
  let total = 0;
  const adjusted: ScoreProb[] = base.map((s) => {
    const t = tau(s.home, s.away, lambdaHome, lambdaAway, rho);
    const prob = Math.max(0, s.prob * t);
    total += prob;
    return { ...s, prob };
  });
  if (total <= 0) return base;
  return adjusted
    .map((s) => ({ ...s, prob: s.prob / total }))
    .sort((a, b) => b.prob - a.prob);
}

export function dixonColesHad(
  lambdaHome: number,
  lambdaAway: number,
  maxGoals = 6,
  rho = -0.13,
) {
  return hadProbsFromMatrix(
    dixonColesScoreMatrix(lambdaHome, lambdaAway, maxGoals, rho),
  );
}