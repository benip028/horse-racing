import type { V38Config } from "./v38-config";
import { mergeV38Config } from "./v38-config";

export type PreRaceRefreshPhase = "normal" | "final" | "urgent" | "past" | "unknown";

export interface PreRaceRefreshPlan {
  sec: number;
  phase: PreRaceRefreshPhase;
  minutesToPost: number | null;
}

export function resolvePreRaceRefreshSec(
  config?: Partial<V38Config> | null,
  postTimeMs?: number | null,
  nowMs = Date.now(),
): PreRaceRefreshPlan {
  const cfg = mergeV38Config(config);

  if (postTimeMs == null || !Number.isFinite(postTimeMs)) {
    return {
      sec: cfg.preRaceRefreshSecNormal,
      phase: "unknown",
      minutesToPost: null,
    };
  }

  const minutesToPost = (postTimeMs - nowMs) / 60_000;

  if (minutesToPost <= 0) {
    return {
      sec: cfg.preRaceRefreshSecUrgent,
      phase: "past",
      minutesToPost,
    };
  }

  if (minutesToPost <= 2) {
    return {
      sec: cfg.preRaceRefreshSecUrgent,
      phase: "urgent",
      minutesToPost,
    };
  }

  if (minutesToPost <= 5) {
    return {
      sec: cfg.preRaceRefreshSecFinal,
      phase: "final",
      minutesToPost,
    };
  }

  return {
    sec: cfg.preRaceRefreshSecNormal,
    phase: "normal",
    minutesToPost,
  };
}

const PHASE_LABEL: Record<PreRaceRefreshPhase, string> = {
  normal: "一般",
  final: "開跑前5分鐘",
  urgent: "開跑前2分鐘",
  past: "即將開跑",
  unknown: "一般",
};

export function preRaceRefreshPhaseLabel(phase: PreRaceRefreshPhase): string {
  return PHASE_LABEL[phase];
}

export function liveRefreshCheckboxLabel(plan: PreRaceRefreshPlan): string {
  if (plan.phase === "unknown") {
    return `即時追蹤：每 ${plan.sec} 秒刷新賠率並更新三重彩（10→5→3 秒自動加速）`;
  }
  return `即時追蹤：每 ${plan.sec} 秒刷新（${preRaceRefreshPhaseLabel(plan.phase)}）`;
}
