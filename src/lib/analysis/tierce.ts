import type { HorseScoreResult, TiercePick } from "@/types/analysis";
import type { V38Config } from "./v38-config";
import { mergeV38Config } from "./v38-config";

function pickDistinct(
  scores: HorseScoreResult[],
  filter: (s: HorseScoreResult) => boolean,
  used: Set<number>,
): HorseScoreResult | null {
  for (const s of scores) {
    if (used.has(s.horseNo)) continue;
    if (filter(s)) return s;
  }
  return null;
}

function tierceSortScore(
  s: HorseScoreResult,
  steamed: Set<number>,
  priority: number,
  upsetBoost: number,
  isAwt: boolean,
): number {
  let score = s.adjustedProbability;
  if (steamed.has(s.horseNo)) score += priority * 0.12;
  const upsetOddsMin = isAwt ? 8 : 12;
  if (upsetBoost > 0 && (s.winOdds ?? 0) >= upsetOddsMin) {
    score += upsetBoost * (isAwt ? 0.1 : 0.08);
  }
  return score;
}

export interface TierceBuildOptions {
  steamedHorses?: Set<number>;
  config?: Partial<V38Config> | null;
  upsetMultiplier?: number;
  tierceUpsetWeight?: number;
  isAwt?: boolean;
}

export function buildTiercePicks(
  scores: HorseScoreResult[],
  options?: TierceBuildOptions,
): {
  primary: TiercePick;
  backup: TiercePick;
  trioPick: string;
} {
  const cfg = mergeV38Config(options?.config);
  const steamed = options?.steamedHorses ?? new Set<number>();
  const priority = cfg.tierceSteamPriority;
  const upsetMult = options?.upsetMultiplier ?? 1;
  const upsetBoost = options?.tierceUpsetWeight ?? 0;
  const isAwt = options?.isAwt === true;
  const longOddsMin = isAwt
    ? upsetMult >= 1.12
      ? 8
      : 10
    : upsetMult >= 1.2
      ? 12
      : 15;

  const sorted = [...scores].sort(
    (a, b) =>
      tierceSortScore(b, steamed, priority, upsetBoost, isAwt) -
      tierceSortScore(a, steamed, priority, upsetBoost, isAwt),
  );

  const usedPrimary = new Set<number>();

  const first =
    pickDistinct(
      sorted,
      (s) => s.grade === "A" || (s.winOdds ?? 99) <= 6 || steamed.has(s.horseNo),
      usedPrimary,
    ) ?? sorted[0];
  usedPrimary.add(first.horseNo);

  const second =
    pickDistinct(
      sorted,
      (s) =>
        (s.grade === "A" || s.grade === "B" || steamed.has(s.horseNo)) &&
        s.runningStyle !== first.runningStyle,
      usedPrimary,
    ) ?? pickDistinct(sorted, () => true, usedPrimary);
  if (second) usedPrimary.add(second.horseNo);

  const third =
    pickDistinct(
      sorted,
      (s) =>
        s.grade === "B" ||
        s.grade === "C" ||
        s.draw >= 8 ||
        steamed.has(s.horseNo),
      usedPrimary,
    ) ?? pickDistinct(sorted, () => true, usedPrimary);

  const primaryHorses: [number, number, number] = [
    first.horseNo,
    second?.horseNo ?? sorted[1]?.horseNo ?? first.horseNo,
    third?.horseNo ?? sorted[2]?.horseNo ?? first.horseNo,
  ];

  const usedBackup = new Set(primaryHorses);
  const hotFavorite = sorted.find((s) => (s.winOdds ?? 99) <= 3);

  const b1 =
    pickDistinct(sorted, (s) => s.draw >= 8 && s.grade !== "D", usedBackup) ??
    sorted.find((s) => !usedBackup.has(s.horseNo))!;
  usedBackup.add(b1.horseNo);

  const b2 =
    pickDistinct(
      sorted,
      (s) => (s.winOdds ?? 0) >= longOddsMin,
      usedBackup,
    ) ?? sorted[3];
  if (b2) usedBackup.add(b2.horseNo);

  const b3 =
    pickDistinct(sorted, (s) => s.runningStyle === "back", usedBackup) ??
    sorted[4];

  const backupHorses: [number, number, number] = [
    b1.horseNo,
    b2?.horseNo ?? sorted[3]?.horseNo ?? b1.horseNo,
    b3?.horseNo ?? sorted[4]?.horseNo ?? b1.horseNo,
  ];

  const steamNote =
    steamed.size > 0
      ? `；含被買馬 ${[...steamed].slice(0, 3).map((n) => `#${n}`).join("、")}`
      : "";

  const upsetNote =
    upsetMult >= 1.15
      ? `；高爆冷場次（×${upsetMult.toFixed(2)}）宜兼買防冷`
      : "";

  return {
    primary: {
      combination: primaryHorses.join(" → "),
      horses: primaryHorses,
      label: "主推三重彩",
      reason: `核心 ${first.horseName}（${first.grade}級）配 ${second?.horseName ?? "-"}、${third?.horseName ?? "-"}，覆蓋步速與馬房戰術${steamNote}`,
    },
    backup: {
      combination: backupHorses.join(" → "),
      horses: backupHorses,
      label: "防冷三重彩",
      reason: hotFavorite
        ? `大熱 ${hotFavorite.horseName}（${hotFavorite.winOdds}倍）失準時，外檔/冷門組合${upsetNote}`
        : `外檔+冷門+後上配搭${upsetNote}`,
    },
    trioPick: `${sorted[0]?.horseNo} 膽 拖 ${sorted[1]?.horseNo},${sorted[2]?.horseNo}（單T）`,
  };
}

export function steamedHorseNos(scores: HorseScoreResult[]): Set<number> {
  const set = new Set<number>();
  for (const s of scores) {
    if (s.factors.oddsSteam && s.factors.oddsSteam > 1) {
      set.add(s.horseNo);
    }
  }
  return set;
}
