import type { BacktestSummary } from "@/types/analysis";
import {
  DEFAULT_V38_CONFIG,
  V38_PARAM_META,
  type V38Config,
} from "./v38-config";

export interface AutoTuneChange {
  key: keyof V38Config;
  label: string;
  before: number;
  after: number;
  reason: string;
}

function paramLabel(key: keyof V38Config): string {
  return V38_PARAM_META.find((m) => m.key === key)?.label ?? key;
}

function clampParam(key: keyof V38Config, value: number): number {
  const meta = V38_PARAM_META.find((m) => m.key === key);
  const min = meta?.min ?? 0;
  const max = meta?.max ?? 2;
  return Math.min(max, Math.max(min, value));
}

function roundStep(key: keyof V38Config, value: number): number {
  const meta = V38_PARAM_META.find((m) => m.key === key);
  const step = meta?.step ?? 0.01;
  return Math.round(value / step) * step;
}

export function autoTuneFromBacktest(
  report: BacktestSummary,
  current: V38Config = DEFAULT_V38_CONFIG,
): { config: V38Config; changes: AutoTuneChange[] } {
  const config = { ...current };
  const changes: AutoTuneChange[] = [];
  const changedKeys = new Set<keyof V38Config>();

  function setParam(
    key: keyof V38Config,
    next: number,
    reason: string,
  ): void {
    const before = config[key];
    const after = roundStep(key, clampParam(key, next));
    if (Math.abs(after - before) < 0.0001) return;
    if (changedKeys.has(key)) return;
    config[key] = after;
    changedKeys.add(key);
    changes.push({
      key,
      label: paramLabel(key),
      before,
      after,
      reason,
    });
  }

  function bump(key: keyof V38Config, delta: number, reason: string) {
    setParam(key, config[key] + delta, reason);
  }

  // ── 概率校准：各級別高估/低估 ──
  for (const bucket of report.calibration.buckets) {
    if (bucket.sampleSize < 5) continue;
    const gradeKey = `grade${bucket.grade}` as keyof V38Config;
    if (!(gradeKey in config)) continue;

    if (bucket.calibrationError > 0.08) {
      bump(gradeKey, 0.02, `${bucket.grade}級高估 ${Math.round(bucket.calibrationError * 100)}%，提高門檻`);
    } else if (bucket.calibrationError < -0.08) {
      bump(gradeKey, -0.02, `${bucket.grade}級低估 ${Math.round(Math.abs(bucket.calibrationError) * 100)}%，降低門檻`);
    }
  }

  // ── 整體前四重合偏低 ──
  if (report.avgTop4Overlap < 2.5) {
    bump("minOuterSprint", 0.01, `平均前四重合 ${report.avgTop4Overlap.toFixed(1)}/4 偏低`);
    bump("minOuterMile", 0.01, "提高外檔保底（一哩）");
    bump("longshotMin", 0.01, "提高冷門保底");
    bump("drawBiasOuter", 0.03, "加強外檔偏差加成");
  }

  // ── 三重彩／單T／連贏命中率 ──
  if (report.tierceHitRate < 0.1 && report.totalReviews >= 5) {
    bump("paceSlowBack", 0.03, `三重彩命中率 ${(report.tierceHitRate * 100).toFixed(0)}% 偏低`);
    bump("sameCourseBoost", 0.02, "加強同程同場因子");
    bump("jockeyTrainerBoost", 0.02, "加強騎練組合因子");
  }

  if (report.trioHitRate < 0.18 && report.totalReviews >= 3) {
    bump("tierceUpsetWeight", 0.05, `單T命中率 ${(report.trioHitRate * 100).toFixed(0)}% 偏低，加強防冷`);
    bump("upsetClass5", 0.03, "五班爆冷權重");
    bump("longshotMin", 0.01, "冷門保底");
  }

  if (report.quinellaHitRate < 0.15 && report.totalReviews >= 3) {
    bump("longshotMin", 0.01, `連贏命中率 ${(report.quinellaHitRate * 100).toFixed(0)}% 偏低`);
    bump("paceFastFront", 0.02, "前置次選連贏配腳");
    bump("formWeight", -0.03, "略跟市場熱門配對");
  }

  if (
    report.tierceHitRate < 0.08 &&
    report.trioHitRate < 0.2 &&
    report.totalReviews >= 3
  ) {
    bump("straightFrontBoost", 0.03, "三甲組合偏差大，直路／AW 前速加成");
    bump("tierceUpsetWeight", 0.04, "再提高防冷權重");
  }

  // ── 獨贏 ROI ──
  if (report.simulatedWinRoi < -0.1) {
    bump("formWeight", 0.05, `模擬獨贏 ROI ${(report.simulatedWinRoi * 100).toFixed(0)}%，減少過度跟市`);
    bump("outerHotPenalty", -0.05, "加大熱折讓");
    bump("oddsDriftPenalty", -0.03, "加強飛車折讓");
  } else if (report.simulatedWinRoi > 0.15) {
    bump("formWeight", -0.03, "ROI 良好，略提高跟市權重");
  }

  // ── 按途程最弱分組 ──
  const worstDist = [...report.byDistance].sort((a, b) => a.top4Pct - b.top4Pct)[0];
  if (worstDist && worstDist.races >= 3 && worstDist.top4Pct < 55) {
    if (worstDist.distanceClass === "long") {
      bump("minOuterLong", 0.02, `長途前四率 ${worstDist.top4Pct}% 偏低`);
      bump("longshotMinLong", 0.02, "長途冷門保底");
    } else if (worstDist.distanceClass === "sprint") {
      bump("minOuterSprint", 0.02, `短途前四率 ${worstDist.top4Pct}% 偏低`);
      bump("paceFastFront", 0.03, "短途快步速前速加成");
    } else {
      bump("minOuterMile", 0.02, `一哩前四率 ${worstDist.top4Pct}% 偏低`);
    }
  }

  // ── 按場地最弱分組 ──
  const worstVenue = [...report.byVenue].sort((a, b) => a.top4Pct - b.top4Pct)[0];
  if (worstVenue && worstVenue.races >= 3 && worstVenue.top4Pct < 55) {
    if (worstVenue.venue.toLowerCase().includes("happy")) {
      bump("drawBiasInner", 0.03, `${worstVenue.venue} 前四率 ${worstVenue.top4Pct}% 偏低，谷草內檔加成`);
    } else {
      bump("drawBiasOuter", 0.03, `${worstVenue.venue} 前四率偏低，外檔加成`);
    }
  }

  // ── 統計基線優於直覺時，略降跟市 ──
  if (
    report.baselineModel?.trained &&
    report.baselineModel.accuracy > 0.55 &&
    report.avgScorePct < 55
  ) {
    bump("formWeight", 0.03, "基線模型較準，提高近況權重");
  }

  if (changes.length === 0) {
    changes.push({
      key: "formWeight",
      label: "—",
      before: config.formWeight,
      after: config.formWeight,
      reason: "目前參數與回測結果大致吻合，無需調整",
    });
  }

  return { config, changes };
}

export function formatParamValue(key: keyof V38Config, value: number): string {
  const meta = V38_PARAM_META.find((m) => m.key === key);
  if (meta?.unit === "x") return `${value.toFixed(2)}x`;
  if (meta?.unit === "ratio") return `${Math.round(value * 100)}%`;
  return `${Math.round(value * 100)}%`;
}
