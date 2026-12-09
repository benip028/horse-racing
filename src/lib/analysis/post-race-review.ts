import type {
  AdjustmentRecommendation,
  HorseReviewItem,
  PoolHitResult,
  PostRaceReviewResult,
  RaceAnalysisResult,
} from "@/types/analysis";
import { createServerClient } from "@/lib/supabase/server";
import { analyzeFromDatabaseRace } from "./analyze-race";
import { detectOddsDrift, getOddsSnapshotHistory } from "./odds-service";
import {
  buildSteamClusterTiercePick,
  computeOddsVelocities,
  detectLateSteamCluster,
} from "./steam-cluster";

export function parseHorseCombo(raw: string | null | undefined): number[] {
  if (!raw) return [];
  return raw
    .replace(/[→\s]/g, "")
    .split(/[-,/]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function normalizeCombo(nums: number[]): string {
  return nums.join("-");
}

function setsEqual(a: number[], b: number[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const n of sa) if (!sb.has(n)) return false;
  return true;
}

function quinellaHit(predicted: number[], actualTop2: number[]): boolean {
  if (predicted.length < 2 || actualTop2.length < 2) return false;
  return setsEqual(predicted.slice(0, 2), actualTop2.slice(0, 2));
}

function tierceHit(predicted: number[], actualTop3: number[]): boolean {
  if (predicted.length < 3 || actualTop3.length < 3) return false;
  return (
    predicted[0] === actualTop3[0] &&
    predicted[1] === actualTop3[1] &&
    predicted[2] === actualTop3[2]
  );
}

function trioHit(predicted: number[], actualTop3: number[]): boolean {
  if (predicted.length < 3 || actualTop3.length < 3) return false;
  return setsEqual(predicted.slice(0, 3), actualTop3);
}

function findDividend(
  dividends: Array<{ pool: string; winning_combination: string | null }>,
  pattern: RegExp,
): string | null {
  const row = dividends.find((d) => pattern.test(d.pool.toUpperCase()));
  return row?.winning_combination ?? null;
}

function buildAdjustments(
  horseReviews: HorseReviewItem[],
  analysis: RaceAnalysisResult | null,
  actualTop4: number[],
  poolResults: PoolHitResult[],
  oddsDrift: PostRaceReviewResult["oddsDrift"] = [],
): AdjustmentRecommendation[] {
  const adjustments: AdjustmentRecommendation[] = [];

  const underrated = horseReviews.filter((h) => h.verdict === "underrated");
  const overrated = horseReviews.filter((h) => h.verdict === "overrated");

  for (const h of underrated.filter((x) => x.draw >= 8)) {
    adjustments.push({
      area: "外檔評分",
      finding: `${h.horseNo}號（檔${h.draw}）跑入第${h.actualPlacing}，預測僅${h.predictedGrade}級（第${h.predictedRank}位）`,
      suggestion: "長途/外檔最低概率保障再提高 2–5%，外檔 ≥8 勿過早降級",
      priority: "high",
      parameter: "minOuterProb +0.02~0.05",
    });
  }

  for (const h of underrated.filter((x) => (x.winOdds ?? 0) >= 20)) {
    adjustments.push({
      area: "冷門評分",
      finding: `${h.horseNo}號（${h.winOdds}倍）冷門入位，系統低估`,
      suggestion: "≥20 倍冷門最低概率由 5% 調至 8–10%（長途可更高）",
      priority: "high",
      parameter: "longshotMin 0.05 → 0.08",
    });
  }

  for (const h of overrated.filter((x) => (x.winOdds ?? 99) <= 6)) {
    adjustments.push({
      area: "大熱評分",
      finding: `${h.horseNo}號大熱（${h.winOdds}倍）預測${h.predictedGrade}級但只跑第${h.actualPlacing}`,
      suggestion: "大熱馬在快步速或外檔時加「過熱折讓」；防冷三重彩權重可提高",
      priority: "medium",
      parameter: "outerHotPenalty 或 backup tierce weight",
    });
  }

  const tierce = poolResults.find((p) => p.pool === "三重彩");
  if (tierce && !tierce.hit && analysis) {
    const pred = parseHorseCombo(tierce.predicted);
    const act = parseHorseCombo(tierce.actual ?? "");
    const missPos = [0, 1, 2].filter((i) => pred[i] !== act[i]);
    adjustments.push({
      area: "三重彩順序",
      finding: `三重彩未中，第 ${missPos.map((i) => i + 1).join("/")} 位順序有誤`,
      suggestion: missPos.includes(0)
        ? "頭位選馬加強「大熱+近況+馬房主將」權重"
        : "二、三位加強跑法互補（前速/後上）配對邏輯",
      priority: "high",
    });
  }

  if (analysis) {
    const frontInTop4 = underrated.filter(
      (h) => h.draw <= 4 && (h.actualPlacing ?? 99) <= 4,
    );
    if (frontInTop4.length >= 2 && analysis.trackBias.bias !== "inner") {
      adjustments.push({
        area: "跑道偏差",
        finding: "內檔多匹入前四，但賽前偏差判斷非「內檔有利」",
        suggestion: "同場同距離歷史樣本更新後，內檔 band 加成 +5~10%",
        priority: "medium",
        parameter: "drawBias inner band multiplier",
      });
    }

    if (analysis.paceForecast === "fast") {
      const backRunnersInTop4 = actualTop4.filter((no) => {
        const h = horseReviews.find((x) => x.horseNo === no);
        return h && h.predictedRank > 6;
      });
      if (backRunnersInTop4.length >= 2) {
        adjustments.push({
          area: "步速判斷",
          finding: "預測快步速，但後上馬多匹入前四",
          suggestion: "前速馬數量門檻提高；快步速下後上馬加成 +10%",
          priority: "medium",
          parameter: "pace.back multiplier on fast",
        });
      }
    }
  }

  const bigDrifts = oddsDrift.filter((d) => Math.abs(d.changePct) >= 0.25);
  if (bigDrifts.length >= 2) {
    adjustments.push({
      area: "賠率變動",
      finding: `${bigDrifts.length} 匹馬分析賠率與開跑賠率相差 ≥25%（臨場市場大幅變動）`,
      suggestion:
        "開跑前 5 分鐘開啟即時刷新；被買集群出現時改跟臨場被買三重彩",
      priority: "medium",
      parameter: "lateSteamClusterMinConfidence",
    });
  }

  for (const d of bigDrifts.slice(0, 2)) {
    const dir = d.changePct < 0 ? "急降（被買）" : "急升（飛車）";
    adjustments.push({
      area: "臨場賠率",
      finding: `${d.horseNo}號：分析時 ${d.analysisOdds}倍 → 開跑 ${d.finalOdds}倍（${dir}）`,
      suggestion:
        d.changePct < 0
          ? "臨場大熱可略提高該馬評分或加強跟市權重"
          : "臨場飛車可加大 outerHotPenalty 或降大熱評分",
      priority: "medium",
    });
  }

  if (adjustments.length === 0) {
    adjustments.push({
      area: "整體",
      finding: "本場預測與賽果大致吻合",
      suggestion: "維持現有 V3.8 權重，持續累積樣本微調",
      priority: "low",
    });
  }

  return adjustments.slice(0, 8);
}

function buildSummary(
  accuracy: PostRaceReviewResult["accuracy"],
  adjustments: AdjustmentRecommendation[],
): string {
  const hits = [
    accuracy.winHit && "獨贏",
    accuracy.quinellaHit && "連贏",
    accuracy.trioHit && "單T",
    accuracy.tierceHit && "三重彩",
  ].filter(Boolean);

  const hitText = hits.length ? `命中：${hits.join("、")}` : "主要彩池未中";
  const topAdj = adjustments.find((a) => a.priority === "high");
  const adjText = topAdj ? `首要調整：${topAdj.area} — ${topAdj.suggestion}` : "";
  return `前四重合 ${accuracy.top4Overlap}/4 匹（${accuracy.scorePct}%）。${hitText}。${adjText}`;
}

export async function reviewRace(raceId: string): Promise<PostRaceReviewResult | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("*")
    .eq("id", raceId)
    .single();

  if (!race) return null;

  const { data: entries } = await supabase
    .from("race_entries")
    .select("horse_no, draw, win_odds, finish_placing, horses(name)")
    .eq("race_id", raceId)
    .not("finish_placing", "is", null)
    .order("finish_placing", { ascending: true });

  if (!entries?.length) return null;

  const { data: dividends } = await supabase
    .from("dividends")
    .select("pool, winning_combination")
    .eq("race_id", raceId);

  const { data: savedAnalysis } = await supabase
    .from("race_analyses")
    .select("*")
    .eq("race_key", race.external_id)
    .maybeSingle();

  let analysis: RaceAnalysisResult | null = null;
  if (savedAnalysis) {
    analysis = {
      raceKey: savedAnalysis.race_key,
      raceDate: savedAnalysis.race_date,
      venue: savedAnalysis.venue,
      raceNo: savedAnalysis.race_no,
      distanceClass: savedAnalysis.distance_class,
      paceForecast: savedAnalysis.pace_forecast,
      trackBias: {
        band_1_4: 0.25,
        band_5_8: 0.25,
        band_9_14: 0.2,
        bias: savedAnalysis.track_bias ?? "neutral",
      },
      horseScores: savedAnalysis.horse_scores ?? [],
      tiercePrimary: {
        combination: savedAnalysis.tierce_primary ?? "",
        horses: parseHorseCombo(savedAnalysis.tierce_primary) as [
          number,
          number,
          number,
        ],
        label: "主推",
        reason: "",
      },
      tierceBackup: {
        combination: savedAnalysis.tierce_backup ?? "",
        horses: parseHorseCombo(savedAnalysis.tierce_backup) as [
          number,
          number,
          number,
        ],
        label: "防冷",
        reason: "",
      },
      trioPick: savedAnalysis.trio_pick ?? "",
      quartetCombos: savedAnalysis.quartet_combos ?? [],
      winPlaceStrategy: savedAnalysis.win_place_picks ?? {
        budgetLabel: "$50",
        win: { horseNo: 0, horseName: "", display: "", stake: "", reason: "" },
        place: [],
        quinella: [],
        quinellaPlace: {
          horses: [],
          combination: "",
          display: "",
          stake: "",
          reason: "",
        },
      },
      v38Checks: savedAnalysis.v38_checks ?? {},
      oddsCapturedAt: savedAnalysis.odds_captured_at ?? null,
      oddsSnapshot: savedAnalysis.odds_snapshot ?? [],
      oddsSource: savedAnalysis.odds_source ?? undefined,
    };
  } else {
    analysis = await analyzeFromDatabaseRace(raceId, null, {
      refreshOdds: false,
    });
  }

  const finalOddsMap = new Map<number, number>();
  for (const e of entries) {
    if (e.win_odds != null) {
      finalOddsMap.set(e.horse_no, Number(e.win_odds));
    }
  }

  const analysisOddsSnapshot =
    analysis?.oddsSnapshot ??
    (savedAnalysis?.odds_snapshot as Array<{ horseNo: number; winOdds: number }> | null) ??
    [];

  const oddsDrift =
    analysisOddsSnapshot.length > 0
      ? detectOddsDrift(analysisOddsSnapshot, finalOddsMap)
      : [];

  const actualTop4 = entries
    .filter((e) => e.finish_placing <= 4)
    .slice(0, 4)
    .map((e) => e.horse_no);

  const actualTop3 = actualTop4.slice(0, 3);
  const actualTop2 = actualTop4.slice(0, 2);
  const winner = actualTop4[0];

  const divs = dividends ?? [];
  const actualTierce = findDividend(divs, /TIERCE|三重彩/);
  const actualTrio = findDividend(divs, /TRIO|單T|三重/);
  const actualWin = findDividend(divs, /WIN|獨贏/);
  const actualQin = findDividend(divs, /QUINELLA|連贏/);
  const actualQpl = findDividend(divs, /QPL|位置Q|QUINELLA PLACE/);

  const predictedTierce = analysis
    ? parseHorseCombo(analysis.tiercePrimary.combination)
    : [];
  const predictedTrio = analysis
    ? parseHorseCombo(analysis.trioPick.replace(/[^\d,-]/g, " "))
    : [];
  const predictedWin = analysis ? [analysis.winPlaceStrategy.win.horseNo] : [];
  const predictedQin = analysis
    ? parseHorseCombo(analysis.winPlaceStrategy.quinella[0]?.combination)
    : [];

  const poolResults: PoolHitResult[] = [
    {
      pool: "獨贏",
      predicted: predictedWin[0] ? String(predictedWin[0]) : "-",
      actual: actualWin ?? (winner ? String(winner) : null),
      hit: predictedWin[0] === winner,
      note: predictedWin[0] === winner ? "命中" : "未中",
    },
    {
      pool: "連贏",
      predicted: normalizeCombo(predictedQin),
      actual: actualQin,
      hit: quinellaHit(predictedQin, actualTop2),
      note: quinellaHit(predictedQin, actualTop2) ? "命中" : "未中",
    },
    {
      pool: "位置Q",
      predicted: analysis?.winPlaceStrategy.quinellaPlace.display ?? "-",
      actual: actualQpl,
      hit: actualQpl
        ? setsEqual(
            parseHorseCombo(actualQpl),
            analysis?.winPlaceStrategy.quinellaPlace.horses ?? [],
          )
        : false,
      note: "位置Q 需對照實際派彩",
    },
    {
      pool: "單T",
      predicted: normalizeCombo(predictedTrio.slice(0, 3)),
      actual: actualTrio,
      hit: trioHit(predictedTrio, actualTop3),
      note: trioHit(predictedTrio, actualTop3) ? "命中" : "未中",
    },
    {
      pool: "三重彩",
      predicted: normalizeCombo(predictedTierce),
      actual: actualTierce,
      hit: tierceHit(predictedTierce, actualTop3),
      note: tierceHit(predictedTierce, actualTop3) ? "命中" : "未中",
    },
  ];

  const rankedScores = [...(analysis?.horseScores ?? [])].sort(
    (a, b) => (b.adjustedProbability ?? 0) - (a.adjustedProbability ?? 0),
  );
  const scoreMap = new Map(
    rankedScores.map((h, i) => [
      h.horseNo,
      { grade: h.grade, rank: i + 1 },
    ]),
  );

  const horseReviews: HorseReviewItem[] = entries.map((e) => {
    const horse = Array.isArray(e.horses) ? e.horses[0] : e.horses;
    const pred = scoreMap.get(e.horse_no);
    const predictedRank = pred?.rank ?? 99;
    const placing = e.finish_placing as number;
    let verdict: HorseReviewItem["verdict"] = "spot_on";

    if (placing <= 4 && predictedRank > 6) verdict = "underrated";
    else if (placing > 6 && predictedRank <= 4) verdict = "overrated";
    else if (placing <= 4 && predictedRank <= 4) verdict = "spot_on";
    else verdict = "missed";

    return {
      horseNo: e.horse_no,
      horseName: (horse as { name: string } | null)?.name ?? "",
      draw: e.draw ?? 0,
      winOdds: e.win_odds,
      predictedGrade: pred?.grade ?? "-",
      predictedRank,
      actualPlacing: placing,
      verdict,
    };
  });

  const predictedTop4 = rankedScores.slice(0, 4).map((h) => h.horseNo);
  const top4Overlap = predictedTop4.filter((n) => actualTop4.includes(n)).length;

  let lateSteamClusterDetected = false;
  let lateSteamTierceHit = false;
  if (analysis?.horseScores?.length) {
    const history = await getOddsSnapshotHistory(raceId, 40);
    if (history.length >= 2) {
      const names = new Map(
        analysis.horseScores.map((s) => [s.horseNo, s.horseName]),
      );
      const velocities = computeOddsVelocities(history, names);
      const cluster = detectLateSteamCluster(analysis.horseScores, velocities);
      lateSteamClusterDetected = cluster.active;
      const steamPick = buildSteamClusterTiercePick(
        analysis.horseScores,
        cluster,
      );
      if (steamPick) {
        lateSteamTierceHit = tierceHit(
          parseHorseCombo(steamPick.combination),
          actualTop3,
        );
      }
    }
  }

  const fundDecoyHigh = (analysis?.horseScores ?? []).filter(
    (h) => h.fundDecoy?.level === "high",
  );
  const fundDecoyHighTop4 = fundDecoyHigh.filter((h) =>
    actualTop4.includes(h.horseNo),
  ).length;
  const clusterNos = analysis?.lateSteamCluster?.clusterHorseNos ?? [];
  const fundDecoyClusterTop4 = clusterNos.filter((n) =>
    actualTop4.includes(n),
  ).length;

  const fundDecoyReview = {
    highHorses: fundDecoyHigh.map((h) => ({
      horseNo: h.horseNo,
      hitTop4: actualTop4.includes(h.horseNo),
      level: h.fundDecoy!.level,
    })),
    clusterHorses: clusterNos.map((no) => ({
      horseNo: no,
      hitTop4: actualTop4.includes(no),
    })),
  };

  const accuracy = {
    top4Overlap,
    tierceHit: poolResults.find((p) => p.pool === "三重彩")?.hit ?? false,
    trioHit: poolResults.find((p) => p.pool === "單T")?.hit ?? false,
    winHit: poolResults.find((p) => p.pool === "獨贏")?.hit ?? false,
    quinellaHit: poolResults.find((p) => p.pool === "連贏")?.hit ?? false,
    scorePct: Math.round((top4Overlap / 4) * 100),
    lateSteamClusterDetected,
    lateSteamTierceHit,
    fundDecoyHighFlagged: fundDecoyHigh.length,
    fundDecoyHighTop4: fundDecoyHighTop4,
    fundDecoyClusterTop4: fundDecoyClusterTop4,
    fundDecoyClusterSize: clusterNos.length,
  };

  const adjustments = buildAdjustments(
    horseReviews,
    analysis,
    actualTop4,
    poolResults,
    oddsDrift,
  );

  if (
    fundDecoyHigh.length > 0 &&
    fundDecoyHighTop4 === 0 &&
    actualTop4.length >= 4
  ) {
    adjustments.unshift({
      area: "吸資偵測",
      finding: `高吸資標記 #${fundDecoyHigh.map((h) => h.horseNo).join("、")} 均未入前四（實際 ${actualTop4.join("-")}）`,
      suggestion:
        "覆盤正確：四連環避開吸資膽有效。可維持 fundDecoyBlockQuartetBanker=1",
      priority: "high",
    });
  } else if (
    fundDecoyClusterTop4 > 0 &&
    fundDecoyClusterTop4 >= Math.min(2, clusterNos.length)
  ) {
    adjustments.push({
      area: "同步真錢",
      finding: `被買集群 ${clusterNos.length} 匹中有 ${fundDecoyClusterTop4} 匹入前四`,
      suggestion: "臨場集群與模型前排重合時，宜作四連環膽",
      priority: "medium",
    });
  }

  if (lateSteamTierceHit && !accuracy.tierceHit) {
    adjustments.unshift({
      area: "臨場被買集群",
      finding: "被買集群三重彩命中，但模型主推三重彩未中",
      suggestion:
        "開跑前開啟即時刷新；集群信心達標時改跟臨場被買三重彩",
      priority: "high",
      parameter: "lateSteamClusterMinConfidence",
    });
  } else if (lateSteamClusterDetected && !lateSteamTierceHit) {
    adjustments.push({
      area: "臨場被買集群",
      finding: "偵測到被買集群但三重彩未中",
      suggestion: "可略提高 lateSteamClusterDropPct 或縮短刷新間隔",
      priority: "low",
      parameter: "lateSteamClusterDropPct",
    });
  }

  const actualTop4Names = actualTop4.map(
    (no) => horseReviews.find((h) => h.horseNo === no)?.horseName ?? `#${no}`,
  );

  const result: PostRaceReviewResult = {
    raceKey: race.external_id,
    raceDate: race.race_date,
    venue: race.venue,
    raceNo: race.race_no,
    hasPreRaceAnalysis: Boolean(savedAnalysis),
    actualTop4,
    actualTop4Names,
    poolResults,
    horseReviews: horseReviews.filter((h) => h.actualPlacing !== null),
    accuracy,
    adjustments,
    summary: "",
    oddsDrift,
    fundDecoyReview,
  };

  result.summary = buildSummary(accuracy, adjustments);

  await supabase.from("race_post_reviews").upsert(
    {
      race_id: raceId,
      race_key: race.external_id,
      analysis_id: savedAnalysis?.id ?? null,
      actual_top4: actualTop4,
      pool_results: poolResults,
      accuracy,
      adjustments,
      summary: result.summary,
    },
    { onConflict: "race_key" },
  );

  return result;
}

export async function getRecentReviews(limit = 10) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("race_post_reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}
