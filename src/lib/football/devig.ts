/** 比例去水：公平概率 = (1/odds_i) / Σ(1/odds) */
export function devigProportional(
  odds: Record<string, number>,
): { fair: Record<string, number>; overround: number } | null {
  const entries = Object.entries(odds).filter(([, o]) => o > 0);
  if (entries.length < 2) return null;

  const implied: Record<string, number> = {};
  let sum = 0;
  for (const [k, o] of entries) {
    const p = 1 / o;
    implied[k] = p;
    sum += p;
  }
  if (sum <= 0) return null;

  const fair: Record<string, number> = {};
  for (const [k, p] of Object.entries(implied)) {
    fair[k] = p / sum;
  }
  return { fair, overround: sum };
}

export function evFromFairProb(fairProb: number, odds: number): number {
  return fairProb * odds - 1;
}