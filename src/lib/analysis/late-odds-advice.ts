import type { HorseScoreResult, RaceAnalysisResult } from "@/types/analysis";

export interface LateOddsDriftItem {
  horseNo: number;
  horseName: string;
  previousOdds: number;
  currentOdds: number;
  changePct: number;
  signal: "steam" | "drift" | "stable";
}

export interface LateOddsAdvice {
  updatedAt: string;
  drifts: LateOddsDriftItem[];
  tiercePrimaryChanged: boolean;
  tierceBackupChanged: boolean;
  /** 本場「全面分析」時的主推（開跑前基準） */
  openingPrimary?: string;
  /** 本輪臨場模型主推（集群覆蓋前） */
  modelPrimary?: string;
  previousPrimary: string;
  newPrimary: string;
  previousBackup: string;
  newBackup: string;
  /** keep=維持 | switch=改跟新主推 | dual=主推+防冷各買 */
  action: "keep" | "switch" | "dual" | "watch";
  recommendations: string[];
  buyPrimary: string;
  buyBackup: string;
  buyTrio: string;
}

function horseOddsMap(
  scores: HorseScoreResult[],
): Map<number, { odds: number; name: string }> {
  const m = new Map<number, { odds: number; name: string }>();
  for (const s of scores) {
    if (s.winOdds != null && s.winOdds > 0) {
      m.set(s.horseNo, { odds: s.winOdds, name: s.horseName });
    }
  }
  return m;
}

function detectDrifts(
  prev: HorseScoreResult[],
  curr: HorseScoreResult[],
  steamThreshold = 0.1,
  driftThreshold = 0.15,
): LateOddsDriftItem[] {
  const prevMap = horseOddsMap(prev);
  const items: LateOddsDriftItem[] = [];

  for (const s of curr) {
    const p = prevMap.get(s.horseNo);
    if (!p || p.odds <= 0 || !s.winOdds || s.winOdds <= 0) continue;
    const changePct = (s.winOdds - p.odds) / p.odds;
    if (Math.abs(changePct) < steamThreshold) continue;

    items.push({
      horseNo: s.horseNo,
      horseName: s.horseName,
      previousOdds: p.odds,
      currentOdds: s.winOdds,
      changePct,
      signal:
        changePct <= -steamThreshold
          ? "steam"
          : changePct >= driftThreshold
            ? "drift"
            : "stable",
    });
  }

  return items.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
}

function comboKey(horses: [number, number, number]): string {
  return horses.join("-");
}

export function buildLateOddsAdvice(
  previous: RaceAnalysisResult | null,
  current: RaceAnalysisResult,
  opening?: RaceAnalysisResult | null,
): LateOddsAdvice | null {
  if (!previous && !opening) return null;

  const driftBaseline = previous ?? opening!;
  const drifts = detectDrifts(driftBaseline.horseScores, current.horseScores);
  const significant = drifts.filter((d) => d.signal !== "stable");
  const cluster = current.lateSteamCluster;

  const prevPrimary = previous?.tiercePrimary.combination ?? "";
  const newPrimary = current.tiercePrimary.combination;
  const prevBackup = previous?.tierceBackup.combination ?? "";
  const newBackup = current.tierceBackup.combination;
  const openingPrimary = opening?.tiercePrimary.combination;
  const modelPrimary =
    current.tierceModel?.combination ??
    (current.lateSteamCluster?.overrideApplied ? undefined : newPrimary);

  const tiercePrimaryChanged = previous
    ? comboKey(previous.tiercePrimary.horses) !==
      comboKey(current.tiercePrimary.horses)
    : Boolean(
        opening &&
          comboKey(opening.tiercePrimary.horses) !==
            comboKey(current.tiercePrimary.horses),
      );
  const tierceBackupChanged = previous
    ? comboKey(previous.tierceBackup.horses) !==
      comboKey(current.tierceBackup.horses)
    : false;

  if (
    significant.length === 0 &&
    !tiercePrimaryChanged &&
    !tierceBackupChanged &&
    !cluster?.active
  ) {
    return null;
  }

  const steamed = significant.filter((d) => d.signal === "steam");
  const drifted = significant.filter((d) => d.signal === "drift");
  const recommendations: string[] = [];

  if (cluster?.active && cluster.clusterHorseNos.length >= 3) {
    const steamCombo =
      current.tierceLateSteam?.combination ??
      current.tiercePrimary.combination;
    recommendations.push(
      `🔥 被買集群：#${cluster.clusterHorseNos.join("、#")} 同步急跌（信心 ${Math.round(cluster.confidence * 100)}%）${
        cluster.overrideApplied
          ? "，已覆蓋主推三重彩"
          : `，建議參考 ${steamCombo}（模型主推仍為 ${modelPrimary ?? newPrimary}）`
      }`,
    );
  }

  if (
    opening &&
    openingPrimary &&
    openingPrimary !== newPrimary &&
    comboKey(opening.tiercePrimary.horses) !==
      comboKey(current.tiercePrimary.horses)
  ) {
    recommendations.unshift(
      `📌 開跑前首推 ${openingPrimary}；目前顯示 ${newPrimary}${
        modelPrimary && modelPrimary !== newPrimary
          ? `（臨場模型 ${modelPrimary}）`
          : ""
      }`,
    );
  }

  for (const s of steamed.slice(0, 3)) {
    recommendations.push(
      `#${s.horseNo} ${s.horseName} 被買落：${s.previousOdds.toFixed(1)}→${s.currentOdds.toFixed(1)}倍（${Math.round(Math.abs(s.changePct) * 100)}%）— 市場資金流入，宜納入三重彩`,
    );
  }
  for (const d of drifted.slice(0, 2)) {
    recommendations.push(
      `#${d.horseNo} ${d.horseName} 飛車：${d.previousOdds.toFixed(1)}→${d.currentOdds.toFixed(1)}倍 — 慎作頭马`,
    );
  }

  let action: LateOddsAdvice["action"] = "watch";
  let buyPrimary = newPrimary;
  let buyBackup = newBackup;

  if (tiercePrimaryChanged && (steamed.length >= 2 || cluster?.active)) {
    action = "switch";
    recommendations.unshift(
      cluster?.overrideApplied
        ? `⚠️ 被買集群覆蓋主推：${prevPrimary} → ${newPrimary}`
        : `⚠️ 主推三重彩已變：${prevPrimary} → ${newPrimary}。近距離多匹馬被買，建議改跟新主推。`,
    );
  } else if (cluster?.active && current.tierceLateSteam && !cluster.overrideApplied) {
    action = "switch";
    recommendations.unshift(
      `被買集群建議：${current.tierceLateSteam.combination}（模型主推仍為 ${newPrimary}）`,
    );
    buyPrimary = current.tierceLateSteam.combination;
  } else if (tiercePrimaryChanged) {
    action = "switch";
    recommendations.unshift(
      `主推三重彩更新：${prevPrimary} → ${newPrimary}，建議跟新組合。`,
    );
  } else if (steamed.some((s) => current.tiercePrimary.horses.includes(s.horseNo))) {
    action = "keep";
    recommendations.unshift(
      `主推 ${newPrimary} 含被買馬，組合仍有效，可維持或加注。`,
    );
  } else if (steamed.length >= 1 && !tiercePrimaryChanged) {
    action = "dual";
    recommendations.unshift(
      `賠率變動但未改主推順序；保守做法：主推 ${newPrimary} + 防冷 ${newBackup} 各 $10–$20。`,
    );
  } else if (significant.length > 0) {
    action = "watch";
    recommendations.unshift("賠率有波動，三重彩組合未變，繼續觀察下一輪刷新。");
  }

  if (tierceBackupChanged && action !== "switch") {
    recommendations.push(`防冷組合更新：${prevBackup} → ${newBackup}`);
    buyBackup = newBackup;
  }

  const topSteamed = steamed[0];
  if (topSteamed && action === "dual") {
    const inPrimary = current.tiercePrimary.horses.includes(topSteamed.horseNo);
    if (!inPrimary) {
      recommendations.push(
        `被買最勁 #${topSteamed.horseNo} 未在主推，可考慮替換第三疊或改買防冷。`,
      );
    }
  }

  return {
    updatedAt: new Date().toISOString(),
    drifts: significant,
    tiercePrimaryChanged,
    tierceBackupChanged,
    openingPrimary,
    modelPrimary,
    previousPrimary: prevPrimary || newPrimary,
    newPrimary,
    previousBackup: prevBackup,
    newBackup,
    action,
    recommendations,
    buyPrimary,
    buyBackup,
    buyTrio: current.trioPick,
  };
}
