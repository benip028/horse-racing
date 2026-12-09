import type { AdjustmentRecommendation } from "@/types/analysis";
import type { V38Config } from "./v38-config";
import { diffV38Config } from "./v38-tune-history";

function bumpOuter(next: V38Config): void {
  next.minOuterSprint = Math.min(0.2, next.minOuterSprint + 0.02);
  next.minOuterMile = Math.min(0.2, next.minOuterMile + 0.02);
  next.minOuterLong = Math.min(0.2, next.minOuterLong + 0.02);
  next.drawBiasOuter = Math.min(1.3, next.drawBiasOuter + 0.05);
}

function bumpLongshot(next: V38Config): void {
  next.longshotMin = Math.min(0.15, next.longshotMin + 0.03);
  next.longshotMinLong = Math.min(0.2, next.longshotMinLong + 0.03);
}

function bumpHotPenalty(next: V38Config): void {
  next.outerHotPenalty = Math.max(0.3, next.outerHotPenalty - 0.1);
}

function bumpPaceBack(next: V38Config): void {
  next.paceSlowBack = Math.min(1.3, next.paceSlowBack + 0.05);
}

function bumpInnerDraw(next: V38Config): void {
  next.drawBiasInner = Math.min(1.3, next.drawBiasInner + 0.05);
}

function bumpTierceOrder(next: V38Config): void {
  next.tierceUpsetWeight = Math.min(0.55, next.tierceUpsetWeight + 0.06);
  next.formWeight = Math.max(0.15, next.formWeight - 0.03);
}

function bumpLateMarket(next: V38Config): void {
  next.lateOddsFormWeight = Math.min(0.55, next.lateOddsFormWeight + 0.04);
  next.lateOddsSteamBoost = Math.min(0.25, next.lateOddsSteamBoost + 0.03);
  next.lateSteamClusterMinConfidence = Math.max(
    0.25,
    next.lateSteamClusterMinConfidence - 0.05,
  );
}

/** 單場只依高優先建議調參；無 high 時才用 medium，避免一鍵套用過度偏移 */
function adjustmentsForAutoApply(
  adjustments: AdjustmentRecommendation[],
): AdjustmentRecommendation[] {
  const high = adjustments.filter((a) => a.priority === "high");
  if (high.length > 0) return high;
  return adjustments.filter((a) => a.priority === "medium");
}

function isMaintainOnly(adjustments: AdjustmentRecommendation[]): boolean {
  return (
    adjustments.length === 1 &&
    adjustments[0].area === "整體" &&
    adjustments[0].priority === "low"
  );
}

/** 依覆盤建議文字合併套用 V3.8 參數（可重複呼叫，增量調整） */
export function applyReviewAdjustmentsToConfig(
  current: V38Config,
  adjustments: AdjustmentRecommendation[],
): {
  config: V38Config;
  appliedLabels: string[];
  skippedReason?: string;
} {
  if (!adjustments.length || isMaintainOnly(adjustments)) {
    return {
      config: current,
      appliedLabels: [],
      skippedReason: "本場建議維持現有參數，無需變更",
    };
  }

  const next: V38Config = { ...current };
  const appliedLabels: string[] = [];
  const rel = adjustmentsForAutoApply(adjustments);
  const MAX_AUTO_CATEGORIES = 3;

  const has = (sub: string) => rel.some((a) => a.area.includes(sub));

  const tryApply = (label: string, fn: () => void) => {
    if (appliedLabels.length >= MAX_AUTO_CATEGORIES) return;
    fn();
    appliedLabels.push(label);
  };

  if (has("外檔")) {
    tryApply("外檔保底＋外檔偏差", () => bumpOuter(next));
  }
  if (has("冷門")) {
    tryApply("冷門概率保底", () => bumpLongshot(next));
  }
  if (has("大熱")) {
    tryApply("大熱過熱折讓", () => bumpHotPenalty(next));
  }
  if (has("步速")) {
    tryApply("慢步速後上加成", () => bumpPaceBack(next));
  }
  if (has("跑道") || has("內檔")) {
    tryApply("內檔偏差加成", () => bumpInnerDraw(next));
  }
  if (has("三重彩")) {
    tryApply("防冷／頭位權重", () => bumpTierceOrder(next));
  }
  if (
    has("賠率變動") ||
    has("臨場賠率") ||
    rel.some((a) => a.parameter?.includes("lateSteam"))
  ) {
    tryApply("臨場跟市／集群靈敏度", () => bumpLateMarket(next));
  }

  if (appliedLabels.length === 0) {
    return {
      config: current,
      appliedLabels: [],
      skippedReason: "建議項目無對應自動參數，請到參數頁手動微調",
    };
  }

  return { config: next, appliedLabels };
}

export function diffReviewApply(
  before: V38Config,
  after: V38Config,
) {
  return diffV38Config(before, after);
}