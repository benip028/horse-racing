import type {
  HorseScoreResult,
  QuartetBankerPick,
  QuartetDoubleBankerPlan,
  QuartetDoubleBankerTicket,
} from "@/types/analysis";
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

/** 四連環策略表每行必須 4 匹 distinct；偏好不足時按模型順序補滿 */
function pickFourDistinct(
  preferred: Array<number | undefined | null>,
  sorted: HorseScoreResult[],
): number[] {
  const out: number[] = [];
  const add = (n: number | undefined | null) => {
    if (n == null || n <= 0 || out.includes(n)) return;
    out.push(n);
  };
  for (const n of preferred) add(n);
  if (out.length < 4) {
    for (const s of sorted) {
      add(s.horseNo);
      if (out.length >= 4) break;
    }
  }
  return out.slice(0, 4);
}

function scoreByNo(
  scores: HorseScoreResult[],
  horseNo: number,
): HorseScoreResult | undefined {
  return scores.find((s) => s.horseNo === horseNo);
}

function fundDecoyRemark(s: HorseScoreResult): string | undefined {
  const d = s.fundDecoy;
  if (!d || d.level === "none") return undefined;
  const label = d.level === "high" ? "吸資馬（高）" : "吸資馬（中）";
  const sig = d.signals[0];
  return sig ? `${label}：${sig}` : label;
}

function toBankerPick(
  s: HorseScoreResult,
  role: QuartetBankerPick["role"],
  reason: string,
  extraRemark?: string,
): QuartetBankerPick {
  const decoyRemark = fundDecoyRemark(s);
  const remark =
    [extraRemark, decoyRemark].filter(Boolean).join(" · ") || undefined;
  return {
    horseNo: s.horseNo,
    horseName: s.horseName,
    winOdds: s.winOdds,
    grade: s.grade,
    role,
    reason,
    fundDecoyLevel: s.fundDecoy?.level ?? "none",
    remark,
  };
}

/** 副膽須 A/B 級且概率 ≥ 主膽 85%；吸資（含中）不作副膽 */
function qualifiesSecondaryBanker(
  primary: HorseScoreResult,
  candidate: HorseScoreResult | undefined,
  avoidDecoy: boolean,
): boolean {
  if (!candidate || candidate.horseNo === primary.horseNo) return false;
  if (isBlockedBanker(candidate, avoidDecoy)) return false;
  if (candidate.fundDecoy?.level === "watch") return false;
  if (candidate.grade !== "A" && candidate.grade !== "B") return false;
  const ratio =
    primary.adjustedProbability > 0
      ? candidate.adjustedProbability / primary.adjustedProbability
      : 0;
  return ratio >= 0.85;
}

function pickQualifiedSecondary(
  sorted: HorseScoreResult[],
  primary: HorseScoreResult,
  tierce: [number, number, number] | undefined,
  used: Set<number>,
  avoidDecoy: boolean,
): {
  secondaryNo: number;
  demotedToLeg: number[];
  secondaryReason: string;
} {
  const demotedToLeg: number[] = [];
  const tryOrder: number[] = [];
  if (tierce?.[1]) tryOrder.push(tierce[1]);
  if (tierce?.[2]) tryOrder.push(tierce[2]);
  for (const s of sorted) {
    if (!tryOrder.includes(s.horseNo)) tryOrder.push(s.horseNo);
  }

  let tierceSecondRejected = false;
  for (const no of tryOrder) {
    if (used.has(no)) continue;
    const s = scoreByNo(sorted, no);
    if (!s || s.horseNo === primary.horseNo) continue;

    if (tierce?.[1] === no && !qualifiesSecondaryBanker(primary, s, avoidDecoy)) {
      tierceSecondRejected = true;
      if (!demotedToLeg.includes(no)) demotedToLeg.push(no);
      continue;
    }

    if (qualifiesSecondaryBanker(primary, s, avoidDecoy)) {
      if (tierceSecondRejected && tierce?.[1] && tierce[1] !== no) {
        const demoted = scoreByNo(sorted, tierce[1]);
        if (demoted) {
          // demoted already in list
        }
      }
      const fromTierce =
        tierce?.[1] === no
          ? "三重彩次選"
          : tierce?.[2] === no
            ? "三重彩第三席升副膽"
            : `模型第 ${sorted.findIndex((x) => x.horseNo === no) + 1} 位`;
      return {
        secondaryNo: no,
        demotedToLeg,
        secondaryReason: `${fromTierce} · ${s.grade}級 · 概率為頭膽 ${(
          (s.adjustedProbability / primary.adjustedProbability) *
          100
        ).toFixed(0)}%`,
      };
    }

    if (tierce?.[1] === no && !demotedToLeg.includes(no)) {
      demotedToLeg.push(no);
    }
  }

  const fallback = sorted.find(
    (s) =>
      !used.has(s.horseNo) &&
      s.horseNo !== primary.horseNo &&
      qualifiesSecondaryBanker(primary, s, avoidDecoy),
  );
  const abAny = sorted.find(
    (s) =>
      !used.has(s.horseNo) &&
      s.horseNo !== primary.horseNo &&
      (s.grade === "A" || s.grade === "B"),
  );
  const secondaryNo =
    fallback?.horseNo ?? abAny?.horseNo ?? pickBankerNo(sorted, undefined, used, avoidDecoy);
  return {
    secondaryNo,
    demotedToLeg,
    secondaryReason: fallback
      ? `備選副膽 · ${fallback.grade}級`
      : abAny
        ? `僅達 ${abAny.grade} 級門檻，概率略低於 85% 仍作副膽（請審慎）`
        : "全場無合格副膽，請改單膽或縮腳（不建議硬用 C 級）",
  };
}

function legPairs(pool: number[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      pairs.push([pool[i], pool[j]]);
    }
  }
  return pairs;
}

export interface QuartetDoubleBankerOptions {
  tiercePrimary?: [number, number, number];
  tierceBackup?: [number, number, number];
  budget?: number;
  maxCombos?: number;
  /** 高吸資風險馬不當主／副膽 */
  avoidHighFundDecoyBanker?: boolean;
}

function isBlockedBanker(
  s: HorseScoreResult | undefined,
  avoid: boolean,
): boolean {
  if (!avoid || !s) return false;
  return s.fundDecoy?.level === "high";
}

function pickBankerNo(
  sorted: HorseScoreResult[],
  preferred: number | undefined,
  used: Set<number>,
  avoidDecoy: boolean,
): number {
  if (
    preferred &&
    !used.has(preferred) &&
    !isBlockedBanker(scoreByNo(sorted, preferred), avoidDecoy)
  ) {
    return preferred;
  }
  const alt = sorted.find(
    (s) =>
      !used.has(s.horseNo) && !isBlockedBanker(s, avoidDecoy),
  );
  return alt?.horseNo ?? preferred ?? sorted[0]?.horseNo ?? 0;
}

/** 四連環雙膽：2 膽 + 腳池 C(n,2) 注 */
export function buildQuartetDoubleBanker(
  scores: HorseScoreResult[],
  options?: QuartetDoubleBankerOptions,
): QuartetDoubleBankerPlan {
  const budget = options?.budget ?? 100;
  const maxCombos = options?.maxCombos ?? 10;
  const sorted = [...scores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );
  const tierce = options?.tiercePrimary;
  const backup = options?.tierceBackup;
  const avoidDecoy = options?.avoidHighFundDecoyBanker === true;

  const used = new Set<number>();
  const primaryNo = pickBankerNo(sorted, tierce?.[0] ?? sorted[0]?.horseNo, used, avoidDecoy);
  used.add(primaryNo);

  const primary = scoreByNo(sorted, primaryNo) ?? sorted[0];
  const {
    secondaryNo,
    demotedToLeg,
    secondaryReason,
  } = pickQualifiedSecondary(sorted, primary, tierce, used, avoidDecoy);
  used.add(secondaryNo);

  const secondary = scoreByNo(sorted, secondaryNo) ?? sorted[1];
  const primarySwapped =
    avoidDecoy && tierce?.[0] != null && tierce[0] !== primaryNo;

  const bankers: [QuartetBankerPick, QuartetBankerPick] = [
    toBankerPick(
      primary,
      "主膽",
      primarySwapped
        ? `避開吸資高風險 #${tierce![0]}，改以 #${primaryNo} 為膽`
        : tierce
          ? `三重彩首推頭馬 · ${primary.grade}級 · 概率 ${(primary.adjustedProbability * 100).toFixed(0)}%`
          : `模型概率最高 · ${primary.grade}級`,
    ),
    toBankerPick(secondary, "副膽", secondaryReason),
  ];

  const bankerSet = new Set([primary.horseNo, secondary.horseNo]);
  const legCandidates: HorseScoreResult[] = [];
  const pushLeg = (no: number | undefined) => {
    if (!no || bankerSet.has(no)) return;
    const s = scoreByNo(sorted, no);
    if (s && !legCandidates.some((x) => x.horseNo === no)) {
      legCandidates.push(s);
    }
  };

  for (const no of demotedToLeg) pushLeg(no);
  pushLeg(tierce?.[2]);
  if (avoidDecoy && tierce?.[0]) pushLeg(tierce[0]);
  if (backup) backup.forEach((n) => pushLeg(n));
  for (const s of sorted) {
    if (
      s.fundDecoy &&
      s.fundDecoy.level !== "none" &&
      !bankerSet.has(s.horseNo)
    ) {
      pushLeg(s.horseNo);
    }
  }
  for (const s of sorted) {
    if (legCandidates.length >= 7) break;
    if (bankerSet.has(s.horseNo)) continue;
    if (legCandidates.some((x) => x.horseNo === s.horseNo)) continue;
    legCandidates.push(s);
  }
  const cold = sorted.find(
    (s) => !bankerSet.has(s.horseNo) && (s.winOdds ?? 0) >= 15,
  );
  if (cold && !legCandidates.some((x) => x.horseNo === cold.horseNo)) {
    legCandidates.push(cold);
  }

  const protectedLegNos = new Set<number>();
  if (tierce?.[2]) protectedLegNos.add(tierce[2]);
  if (cold?.horseNo) protectedLegNos.add(cold.horseNo);

  const legSorted = legCandidates
    .sort((a, b) => b.adjustedProbability - a.adjustedProbability)
    .slice(0, 6);
  let poolNos = legSorted.map((s) => s.horseNo);

  let pairs = legPairs(poolNos);
  while (pairs.length > maxCombos && poolNos.length > 3) {
    const dropNo = [...poolNos]
      .reverse()
      .find((no) => !protectedLegNos.has(no));
    if (dropNo == null) break;
    poolNos = poolNos.filter((n) => n !== dropNo);
    pairs = legPairs(poolNos);
  }

  const comboCount = pairs.length;
  const perStake = Math.max(
    10,
    Math.floor(budget / Math.max(1, comboCount) / 10) * 10,
  );

  const tickets: QuartetDoubleBankerTicket[] = pairs.map(([a, b]) => {
    const four = [primary.horseNo, secondary.horseNo, a, b].sort(
      (x, y) => x - y,
    ) as [number, number, number, number];
    return {
      horses: four,
      combination: four.join(","),
      stakeAmount: `$${perStake}`,
      note: `膽 ${primary.horseNo}+${secondary.horseNo} 配腳 ${a},${b}`,
    };
  });

  const legPool: QuartetBankerPick[] = legSorted
    .filter((s) => poolNos.includes(s.horseNo))
    .map((s) => {
      let legReason = `${s.grade}級${s.winOdds ? ` · ${s.winOdds}倍` : ""}${s.draw >= 8 ? " · 外檔" : ""}`;
      if (demotedToLeg.includes(s.horseNo)) {
        const fail =
          s.grade === "C" || s.grade === "D"
            ? `${s.grade}級不達副膽`
            : s.fundDecoy?.level !== "none"
              ? "吸資不宜作膽"
              : "三重彩次選降腳";
        legReason = `原副膽候選 · ${fail} · ${legReason}`;
      }
      return {
        ...toBankerPick(s, "腳", legReason),
        role: "腳" as const,
      };
    });

  const hkjcNotation = `膽 ${primary.horseNo},${secondary.horseNo} × 腳 ${poolNos.join(",")}（共 ${comboCount} 注四連環）`;

  return {
    bankers,
    legPool,
    tickets,
    hkjcNotation,
    comboCount,
    budgetTotal: perStake * comboCount,
    stakePerCombo: `$${perStake}`,
    summary: `雙膽 ${primary.horseNo}+${secondary.horseNo}（副膽須 A/B 且概率≥頭膽85%）· ${poolNos.length} 匹腳 ${comboCount} 注 · 每注 $${perStake}（約 $${perStake * comboCount}）${
      demotedToLeg.length
        ? ` · #${demotedToLeg.join("、")} 已降腳${demotedToLeg.some((n) => (scoreByNo(sorted, n)?.fundDecoy?.level ?? "none") !== "none") ? "（含吸資馬標註）" : ""}`
        : ""
    }。`,
  };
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

  const core = pickFourDistinct(
    under10.length >= 3 ? under10.slice(0, 4) : top.slice(0, 4),
    sorted,
  );
  const antiHot = pickFourDistinct(
    hot
      ? [...core.filter((n) => n !== hot.horseNo), top[1], top[2], top[3]]
      : top.slice(1, 5),
    sorted,
  );
  const miracle = pickFourDistinct(
    [top[0], top[2], cold[0] ?? top[4], cold[1] ?? top[5]],
    sorted,
  );
  const medium = pickFourDistinct(
    [top[0], top[1], top[2], front?.horseNo ?? top[3], top[4]],
    sorted,
  );
  const conservative = pickFourDistinct(
    [...under10.slice(0, 3), top[1] ?? top[2], front?.horseNo ?? top[3]],
    sorted,
  );
  const coldOnly = cold.filter((n) => !under10.includes(n));
  const allCold = pickFourDistinct(
    coldOnly.length >= 3 ? coldOnly.slice(0, 4) : top.slice(4, 8),
    sorted,
  );

  const defs = [
    {
      label: "A（核心集中）",
      horses: core,
      reason: `含≥3匹≤10倍馬（${under10.slice(0, 3).join(",")}），最強核心`,
      pct: 25,
    },
    {
      label: "B（中概率）",
      horses: medium,
      reason: `核心＋中位／前置馬 ${medium[3] ?? "-"}，平衡風險`,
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
      reason: `≤10倍熱門為主（${under10.slice(0, 3).join(",") || "-"}），補 ${conservative[3] ?? "-"}`,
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
    horses: d.horses,
    combination: fmtCombo(d.horses),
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
