import { dixonColesScoreMatrix } from "./dixon-coles";
import { scoreProbabilityMatrix } from "./poisson";

export function parseHilLine(condition: string | null | undefined): number | null {
  if (!condition) return null;
  const n = Number(String(condition).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * 大細概率：over = P(總入球 > line)，與覆盤邏輯一致
 */
export function overUnderProbs(
  lambdaHome: number,
  lambdaAway: number,
  line: number,
  maxGoals: number,
  rho?: number,
): { over: number; under: number; meanTotal: number } {
  const matrix =
    rho != null
      ? dixonColesScoreMatrix(lambdaHome, lambdaAway, maxGoals, rho)
      : scoreProbabilityMatrix(lambdaHome, lambdaAway, maxGoals);

  let over = 0;
  let mean = 0;
  for (const s of matrix) {
    const total = s.home + s.away;
    mean += total * s.prob;
    if (total > line) over += s.prob;
  }
  return { over, under: 1 - over, meanTotal: mean };
}