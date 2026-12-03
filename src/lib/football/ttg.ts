import type { FootballMatch } from "@gikndue/hkjc-api";
import { devigProportional } from "./devig";
import { mainPoolLine } from "./pools";
import { estimateTotalGoalsMean } from "./poisson";

export function extractTtgBreakdown(match: FootballMatch) {
  const pool = match.foPools?.find((p) => p.oddsType === "TTG");
  const line = mainPoolLine(pool);
  if (!line) return null;

  const odds: Record<string, number> = {};
  const labels: Record<string, string> = {};
  for (const c of line.combinations) {
    const n = Number(c.currentOdds);
    if (!Number.isFinite(n) || n <= 0) continue;
    odds[c.str] = n;
    labels[c.str] = c.selections?.[0]?.name_ch ?? c.str;
  }

  const devig = devigProportional(odds);
  if (!devig) return null;

  const legs = Object.keys(odds).map((key) => ({
    key,
    label: labels[key] ?? key,
    odds: odds[key]!,
    fairProb: devig.fair[key] ?? 0,
  }));

  const mean = estimateTotalGoalsMean(legs);

  return { overround: devig.overround, legs, meanGoals: mean };
}