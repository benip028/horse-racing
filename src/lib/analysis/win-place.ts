import type { HorseScoreResult } from "@/types/analysis";
import {
  confidenceFromProb,
  kellyFraction,
  stakeFromKelly,
} from "./combo-probability";

function isFrontRunner(s: HorseScoreResult): boolean {
  return s.runningStyle === "front" || s.runningStyle === "mid";
}

function fmtCombo(horses: number[]): string {
  return horses.join(", ");
}

export function buildQuartetCombos(
  scores: HorseScoreResult[],
  budget = 100,
) {
  const sorted = [...scores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );
  const top = sorted.slice(0, 8).map((s) => s.horseNo);
  const under10 = sorted
    .filter((s) => (s.winOdds ?? 99) <= 10)
    .map((s) => s.horseNo);
  const cold = sorted
    .filter((s) => (s.winOdds ?? 0) >= 15)
    .map((s) => s.horseNo);
  const hot = sorted.find((s) => (s.winOdds ?? 99) <= 3);
  const front = sorted.find(
    (s) => isFrontRunner(s) && !under10.slice(0, 3).includes(s.horseNo),
  );

  const core = under10.length >= 3 ? under10.slice(0, 4) : top.slice(0, 4);
  const antiHot = hot
    ? core.filter((n) => n !== hot.horseNo).slice(0, 3).concat(top[1]).slice(0, 4)
    : top.slice(1, 5);
  const miracle = [top[0], top[2], cold[0] ?? top[4], cold[1] ?? top[5]].filter(
    Boolean,
  );
  const conservative = under10.slice(0, 3).concat(top[0]).slice(0, 4);
  const allCold =
    cold.filter((n) => !under10.includes(n)).slice(0, 4).length >= 3
      ? cold.filter((n) => !under10.includes(n)).slice(0, 4)
      : top.slice(4, 8);

  const defs = [
    {
      label: "A（核心集中）",
      horses: core,
      reason: `含≥3匹≤10倍馬（${under10.slice(0, 3).join(",")}），最強核心`,
      pct: 25,
    },
    {
      label: "B（中概率）",
      horses: [top[0], top[2], top[3], front?.horseNo ?? top[4]].filter(Boolean),
      reason: `加入前置/中位馬 ${front?.horseNo ?? top[4]}，平衡風險`,
      pct: 20,
    },
    {
      label: "C（奇蹟型）",
      horses: miracle,
      reason: `含外檔/被低估馬 ${cold[0] ?? "-"} 及 ${cold[1] ?? "-"}`,
      pct: 15,
    },
    {
      label: "D（防爆冷）",
      horses: antiHot,
      reason: hot
        ? `排除頭號大熱(${hot.horseNo})，搏大熱失準`
        : "分散核心馬，防爆大熱失準",
      pct: 15,
    },
    {
      label: "E（保守）",
      horses: conservative,
      reason: `重複核心 ${top[0]}，兼顧前置馬 ${front?.horseNo ?? top[3] ?? "-"}`,
      pct: 15,
    },
    {
      label: "F（全冷門）",
      horses: allCold,
      reason: `排除≤10倍熱門（${under10.slice(0, 4).join(",") || "-"}），搏大爆冷`,
      pct: 10,
    },
  ];

  return defs.map((d) => ({
    label: d.label,
    horses: [...new Set(d.horses)].slice(0, 4),
    combination: fmtCombo([...new Set(d.horses)].slice(0, 4)),
    reason: d.reason,
    stakePct: `${d.pct}%`,
    stakeAmount: `$${Math.round((budget * d.pct) / 100)}`,
  }));
}

export function buildWinPlaceStrategy(scores: HorseScoreResult[], budget = 50) {
  const sorted = [...scores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );
  const top3 = sorted.slice(0, 3);
  const banker = top3[0];
  const second = top3[1];
  const third = top3[2];

  const winStake = Math.max(
    5,
    stakeFromKelly(banker.adjustedProbability, banker.winOdds ?? 5, budget) ||
      Math.round(budget * 0.4),
  );
  const winConfidence = confidenceFromProb(banker.adjustedProbability);
  const q1Stake = Math.round(budget * 0.3);
  const q2Stake = Math.round(budget * 0.2);
  const qpStake = budget - winStake - q1Stake - q2Stake;
  const placeStakeEach = Math.max(5, Math.round((budget * 0.15) / 3));

  return {
    budgetLabel: `$${budget}`,
    win: {
      horseNo: banker.horseNo,
      horseName: banker.horseName,
      display: `${banker.horseNo}. ${banker.horseName}`,
      stake: `$${winStake}`,
      reason: `${banker.grade}級核心，概率 ${(banker.adjustedProbability * 100).toFixed(0)}%，信心${winConfidence === "high" ? "高" : winConfidence === "medium" ? "中" : "低"}${banker.winOdds ? `，Kelly≈${Math.round(kellyFraction(banker.adjustedProbability, banker.winOdds) * 100)}%` : ""}`,
    },
    place: top3.map((h) => ({
      horseNo: h.horseNo,
      horseName: h.horseName,
      display: `${h.horseNo}. ${h.horseName}`,
      stake: `$${placeStakeEach}`,
      reason: `前四名 ${h.grade} 級，位置穩陣選擇`,
    })),
    quinella: [
      {
        combination: `${banker.horseNo}-${second.horseNo}`,
        display: `${banker.horseNo}-${second.horseNo}`,
        stake: `$${q1Stake}`,
        reason: `核心 ${banker.horseNo} 配 ${second.horseNo}（次選）`,
      },
      {
        combination: `${banker.horseNo}-${third.horseNo}`,
        display: `${banker.horseNo}-${third.horseNo}`,
        stake: `$${q2Stake}`,
        reason: `核心 ${banker.horseNo} 配 ${third.horseNo}（第三選）`,
      },
    ],
    quinellaPlace: {
      horses: top3.map((h) => h.horseNo),
      combination: top3.map((h) => h.horseNo).join("-"),
      display: `${top3.map((h) => h.horseNo).join("-")} 共三注`,
      stake: `$${qpStake}`,
      reason: `位置Q：${top3.map((h) => `${h.horseNo}(${h.horseName})`).join("、")} 互串`,
    },
  };
}
