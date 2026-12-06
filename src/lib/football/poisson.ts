export interface ScoreProb {
  home: number;
  away: number;
  label: string;
  prob: number;
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial(k);
}

export function estimateTotalGoalsMean(
  legs: Array<{ key: string; fairProb: number }>,
): number | null {
  if (!legs.length) return null;
  let mean = 0;
  for (const leg of legs) {
    const goals = leg.key === "7+" ? 7.5 : Number(leg.key);
    if (!Number.isFinite(goals)) continue;
    mean += goals * leg.fairProb;
  }
  return mean > 0 ? mean : null;
}

/** 由主客和公平概率 + 總入球均值估計 λh、λa（簡化獨立 Poisson） */
export function estimateLambdas(
  fairHome: number,
  fairDraw: number,
  fairAway: number,
  totalGoalsMean: number,
): { lambdaHome: number; lambdaAway: number } {
  const h = Math.max(0.05, fairHome);
  const a = Math.max(0.05, fairAway);
  const d = Math.max(0.05, fairDraw);
  const attackHome = h / (h + a);
  const drawDamp = 1 - d * 0.15;
  const lambdaHome = Math.max(0.2, totalGoalsMean * attackHome * 1.08 * drawDamp);
  const lambdaAway = Math.max(
    0.2,
    totalGoalsMean * (1 - attackHome) * 0.92 * drawDamp,
  );
  return { lambdaHome, lambdaAway };
}

export function scoreProbabilityMatrix(
  lambdaHome: number,
  lambdaAway: number,
  maxGoals = 6,
): ScoreProb[] {
  const scores: ScoreProb[] = [];
  for (let h = 0; h <= maxGoals; h++) {
    for (let a = 0; a <= maxGoals; a++) {
      const p =
        poissonPmf(h, lambdaHome) * poissonPmf(a, lambdaAway);
      scores.push({
        home: h,
        away: a,
        label: `${h}:${a}`,
        prob: p,
      });
    }
  }
  return scores.sort((x, y) => y.prob - x.prob);
}

/** 由比分矩陣加總主客和概率（1X2） */
export function hadProbsFromMatrix(matrix: ScoreProb[]): {
  home: number;
  draw: number;
  away: number;
} {
  let home = 0;
  let draw = 0;
  let away = 0;
  for (const s of matrix) {
    if (s.home > s.away) home += s.prob;
    else if (s.home < s.away) away += s.prob;
    else draw += s.prob;
  }
  return { home, draw, away };
}

export function hadProbsFromLambdas(
  lambdaHome: number,
  lambdaAway: number,
  maxGoals = 6,
): { home: number; draw: number; away: number } {
  return hadProbsFromMatrix(
    scoreProbabilityMatrix(lambdaHome, lambdaAway, maxGoals),
  );
}

export function otherScoresProb(
  matrix: ScoreProb[],
  maxGoals: number,
): number {
  let covered = 0;
  for (const s of matrix) {
    if (s.home <= maxGoals && s.away <= maxGoals) covered += s.prob;
  }
  return Math.max(0, 1 - covered);
}