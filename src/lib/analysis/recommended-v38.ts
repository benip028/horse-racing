import type { BacktestSummary } from "@/types/analysis";
import {
  DEFAULT_V38_CONFIG,
  mergeV38Config,
  type V38Config,
} from "./v38-config";
import { autoTuneFromBacktest } from "./auto-tune";

/**
 * 在無覆盤樣本時的保守起點（谷草一哩、C 檔低估常見）。
 */
export function baselineRecommendedOverrides(): Partial<V38Config> {
  return {
    longshotMin: 0.07,
    longshotMinLong: 0.11,
    minOuterMile: 0.1,
    minOuterSprint: 0.13,
    gradeA: 0.42,
    gradeC: 0.08,
    drawBiasOuter: 1.18,
    tierceUpsetWeight: 0.5,
    paceSlowBack: 1.18,
    sameCourseBoost: 1.1,
    jockeyTrainerBoost: 1.12,
    outerHotPenalty: 0.45,
    oddsDriftPenalty: 0.85,
    formWeight: 0.52,
  };
}

/** 從預設出發：先套證據基線，再依回測報告自動調參（不累加使用者本機舊值，避免一鍵疊加過頭） */
export function buildRecommendedV38Config(report: BacktestSummary | null): {
  config: V38Config;
  baseLabel: string;
} {
  const seeded = mergeV38Config(baselineRecommendedOverrides());
  if (!report || report.totalReviews < 3) {
    return { config: seeded, baseLabel: "證據基線（覆盤樣本不足）" };
  }
  const { config } = autoTuneFromBacktest(report, seeded);
  return {
    config,
    baseLabel: `證據基線 + 回測自動調參（${report.totalReviews} 場覆盤）`,
  };
}

export function diffFromDefault(config: V38Config): Array<{
  key: keyof V38Config;
  before: number;
  after: number;
}> {
  const out: Array<{
    key: keyof V38Config;
    before: number;
    after: number;
  }> = [];
  for (const key of Object.keys(DEFAULT_V38_CONFIG) as Array<
    keyof V38Config
  >) {
    const b = DEFAULT_V38_CONFIG[key];
    const a = config[key];
    if (Math.abs(a - b) >= 0.0001) {
      out.push({ key, before: b, after: a });
    }
  }
  return out;
}