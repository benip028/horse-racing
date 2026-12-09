import type { FundDecoyAssessment, HorseScoreResult } from "@/types/analysis";
import type { OddsVelocityItem } from "./steam-cluster";
import type { V38Config } from "./v38-config";
import { mergeV38Config } from "./v38-config";

export interface FundDecoyContext {
  probRank: number;
  velocity?: OddsVelocityItem;
  clusterActive: boolean;
  clusterHorseNos: number[];
  tierceHeadNo?: number;
  /** 連贏池資金熱度排名（1=最熱） */
  qinHeatRank?: number;
  /** 獨贏賠率排名（1=最熱） */
  winOddsRank?: number;
  config?: Partial<V38Config> | null;
}

/** 啟發式「吸資／假熱」評分（非證明操盤，供四連環與風控參考） */
export function assessFundDecoy(
  horse: HorseScoreResult,
  ctx: FundDecoyContext,
): FundDecoyAssessment {
  const cfg = mergeV38Config(ctx.config);
  const signals: string[] = [];
  let score = 0;
  const steamedFactor = (horse.factors.oddsSteam ?? 1) > 1.01;
  const vel = ctx.velocity;
  const inCluster = ctx.clusterHorseNos.includes(horse.horseNo);
  const velSteamed = vel?.steamed === true;

  if ((steamedFactor || velSteamed) && ctx.clusterActive && !inCluster) {
    score += 28;
    signals.push("臨場有跌價但被買集群排除（單匹熱錢）");
  }

  if (
    ctx.tierceHeadNo === horse.horseNo &&
    ctx.clusterActive &&
    !inCluster &&
    (steamedFactor || velSteamed)
  ) {
    score += 22;
    signals.push("主推頭馬有熱錢但不在同步被買集群");
  }

  if (vel && vel.windowDropPct < -0.06 && vel.shortDropPct > 0.04) {
    score += 30;
    signals.push("長窗被買、短窗回升（疑似出貨／假熱）");
  }

  if (
    vel &&
    vel.windowDropPct < -0.05 &&
    vel.finalMinuteDropPct > 0.035
  ) {
    score += Math.round(24 * cfg.fundDecoyFinalMinuteWeight);
    signals.push(
      `開跑前 ${cfg.fundDecoyFinalSecWindow} 秒獨贏回升（臨場疑假熱）`,
    );
  }

  if (
    vel &&
    vel.finalMinuteDropPct <= -cfg.lateOddsSteamThreshold &&
    ctx.clusterActive &&
    inCluster
  ) {
    score -= 12;
    signals.push("最後窗口仍被買且屬同步集群（偏真錢，降吸資分）");
  }

  if (
    ctx.qinHeatRank != null &&
    ctx.winOddsRank != null &&
    ctx.winOddsRank <= 4 &&
    ctx.qinHeatRank - ctx.winOddsRank >= 5 &&
    (steamedFactor || velSteamed)
  ) {
    score += 20;
    signals.push("獨贏偏熱但連贏池資金熱度跟不上（WIN/Q 背離）");
  }

  if (
    horse.stableRole === "shield" &&
    (steamedFactor || velSteamed) &&
    (horse.winOdds ?? 99) <= 12
  ) {
    score += 18;
    signals.push("同廐副車卻搶鏡被買");
  }

  if (velSteamed && ctx.probRank > 5) {
    score += 14;
    signals.push("被買但模型概率排名偏後");
  }

  if (
    (horse.winOdds ?? 99) <= 5 &&
    steamedFactor &&
    horse.stableRole !== "main" &&
    horse.stableRole !== "solo"
  ) {
    score += 12;
    signals.push("大熱門卻非馬房主力");
  }

  if (horse.factors.oddsDrift && horse.factors.oddsDrift < 0.95 && steamedFactor) {
    score += 16;
    signals.push("綜合賠率由跌轉升（飛車與被買並存）");
  }

  let level: FundDecoyAssessment["level"] = "none";
  if (score >= cfg.fundDecoyHighScore) level = "high";
  else if (score >= cfg.fundDecoyWatchScore) level = "watch";

  return {
    level,
    score: Math.min(100, score),
    signals,
    summary:
      level === "high"
        ? "高：不宜鎖四連環膽，宜改腳或剔除"
        : level === "watch"
          ? "中：留意是否單匹熱錢"
          : "低：暫無明顯吸資特徵",
  };
}

export function isHighFundDecoy(horse: HorseScoreResult | undefined): boolean {
  return horse?.fundDecoy?.level === "high";
}

export function buildTrueMoneyHint(
  clusterHorseNos: number[],
  scores: HorseScoreResult[],
  clusterActive: boolean,
): string | null {
  if (!clusterActive || clusterHorseNos.length === 0) return null;
  const top4 = scores.slice(0, 4).map((s) => s.horseNo);
  const overlap = clusterHorseNos.filter((n) => top4.includes(n));
  if (overlap.length >= 2) {
    return `同步真錢（集群∩模型前四）：#${overlap.join("、#")} — 四連環可優先作膽。`;
  }
  if (clusterHorseNos.length >= 2) {
    return `臨場被買集群：#${clusterHorseNos.join("、#")}；若與模型前排重合度高，宜作膽非腳。`;
  }
  return null;
}

export function rankByWinOdds(scores: HorseScoreResult[]): Map<number, number> {
  const sorted = [...scores].sort(
    (a, b) => (a.winOdds ?? 99) - (b.winOdds ?? 99),
  );
  return new Map(sorted.map((s, i) => [s.horseNo, i + 1]));
}

export function rankByQinHeat(
  heat: Map<number, number>,
  horseNos: number[],
): Map<number, number> {
  const sorted = [...horseNos].sort(
    (a, b) => (heat.get(b) ?? 0) - (heat.get(a) ?? 0),
  );
  return new Map(sorted.map((no, i) => [no, i + 1]));
}

export function fundDecoyAlertText(horses: HorseScoreResult[]): string | null {
  const flagged = horses.filter(
    (h) => h.fundDecoy && h.fundDecoy.level !== "none",
  );
  if (!flagged.length) return null;
  const high = flagged.filter((h) => h.fundDecoy!.level === "high");
  const parts = high.map(
    (h) =>
      `#${h.horseNo} ${h.horseName}（${h.fundDecoy!.signals[0] ?? "吸資疑慮"}）`,
  );
  if (parts.length) {
    return `吸資疑慮：${parts.join("；")}。四連環已避免將「高」級馬作膽。`;
  }
  return `吸資觀察：${flagged
    .slice(0, 3)
    .map((h) => `#${h.horseNo}`)
    .join("、")} — 請對照被買集群。`;
}