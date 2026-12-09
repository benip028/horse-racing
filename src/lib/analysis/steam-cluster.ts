import type { HorseScoreResult, TiercePick } from "@/types/analysis";
import type { OddsSnapshotItem } from "./odds-service";
import { mergeV38Config, type V38Config } from "./v38-config";

export interface SnapshotHistoryPoint {
  capturedAt: string;
  snapshots: OddsSnapshotItem[];
}

export interface OddsVelocityItem {
  horseNo: number;
  horseName: string;
  shortDropPct: number;
  windowDropPct: number;
  /** 開跑前最後 N 秒（fundDecoyFinalSecWindow）獨贏變化率 */
  finalMinuteDropPct: number;
  velocityScore: number;
  currentOdds: number | null;
  steamed: boolean;
}

export interface LateSteamCluster {
  active: boolean;
  confidence: number;
  horses: OddsVelocityItem[];
  clusterHorseNos: number[];
}

function snapshotNearOffset(
  history: SnapshotHistoryPoint[],
  offsetMs: number,
): OddsSnapshotItem[] | null {
  if (!history.length) return null;
  const latestMs = new Date(history[0].capturedAt).getTime();
  const target = latestMs - offsetMs;
  const tolerance = Math.max(offsetMs * 0.6, 15_000);

  let best: SnapshotHistoryPoint | null = null;
  let bestDiff = Infinity;
  for (const point of history) {
    const t = new Date(point.capturedAt).getTime();
    if (t > latestMs) continue;
    const diff = Math.abs(t - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = point;
    }
  }

  if (!best || bestDiff > tolerance) return null;
  return best.snapshots;
}

export function computeOddsVelocities(
  history: SnapshotHistoryPoint[],
  horseNames: Map<number, string>,
  config?: Partial<V38Config> | null,
): Map<number, OddsVelocityItem> {
  const cfg = mergeV38Config(config);
  const latest = history[0]?.snapshots ?? [];
  const shortSnaps = snapshotNearOffset(
    history,
    cfg.lateSteamVelocityWindowSec * 1000,
  );
  const windowSnaps = snapshotNearOffset(
    history,
    cfg.lateSteamClusterWindowMin * 60 * 1000,
  );
  const finalSnaps = snapshotNearOffset(
    history,
    cfg.fundDecoyFinalSecWindow * 1000,
  );

  const shortMap = new Map(
    (shortSnaps ?? []).map((s) => [s.horseNo, s.winOdds]),
  );
  const windowMap = new Map(
    (windowSnaps ?? []).map((s) => [s.horseNo, s.winOdds]),
  );
  const finalMap = new Map(
    (finalSnaps ?? []).map((s) => [s.horseNo, s.winOdds]),
  );
  const latestMap = new Map(latest.map((s) => [s.horseNo, s.winOdds]));

  const result = new Map<number, OddsVelocityItem>();
  for (const [horseNo, now] of latestMap) {
    if (now <= 0) continue;

    let shortDrop = 0;
    let windowDrop = 0;
    let finalMinuteDrop = 0;
    const shortBefore = shortMap.get(horseNo);
    const windowBefore = windowMap.get(horseNo);
    const finalBefore = finalMap.get(horseNo);
    if (shortBefore && shortBefore > 0) {
      shortDrop = (now - shortBefore) / shortBefore;
    }
    if (windowBefore && windowBefore > 0) {
      windowDrop = (now - windowBefore) / windowBefore;
    }
    if (finalBefore && finalBefore > 0) {
      finalMinuteDrop = (now - finalBefore) / finalBefore;
    }

    const wFinal = cfg.fundDecoyFinalMinuteWeight;
    const velocityScore =
      cfg.lateSteamVelocityWeight * shortDrop +
      (1 - cfg.lateSteamVelocityWeight) * windowDrop +
      wFinal * 0.35 * finalMinuteDrop;

    const steamed =
      velocityScore <= -cfg.lateSteamClusterDropPct ||
      shortDrop <= -cfg.lateOddsSteamThreshold;

    result.set(horseNo, {
      horseNo,
      horseName: horseNames.get(horseNo) ?? `#${horseNo}`,
      shortDropPct: shortDrop,
      windowDropPct: windowDrop,
      finalMinuteDropPct: finalMinuteDrop,
      velocityScore,
      currentOdds: now,
      steamed,
    });
  }

  return result;
}

export function detectLateSteamCluster(
  scores: HorseScoreResult[],
  velocities: Map<number, OddsVelocityItem>,
  config?: Partial<V38Config> | null,
): LateSteamCluster {
  const cfg = mergeV38Config(config);
  const rankMap = new Map(scores.map((s, i) => [s.horseNo, i + 1]));

  const steamed = [...velocities.values()]
    .filter((v) => v.steamed)
    .sort((a, b) => a.velocityScore - b.velocityScore);

  const eligible = steamed.filter(
    (v) => (rankMap.get(v.horseNo) ?? 99) <= cfg.lateSteamClusterProbRank,
  );

  const active = eligible.length >= cfg.lateSteamClusterMinHorses;
  const clusterHorseNos = active
    ? eligible.slice(0, 3).map((v) => v.horseNo)
    : [];

  const avgDrop = active
    ? eligible
        .slice(0, Math.max(cfg.lateSteamClusterMinHorses, 3))
        .reduce((sum, v) => sum + Math.abs(v.velocityScore), 0) /
      Math.max(cfg.lateSteamClusterMinHorses, 3)
    : 0;

  const confidence = active
    ? Math.min(
        1,
        (avgDrop / cfg.lateSteamClusterDropPct) *
          (eligible.length / cfg.lateSteamClusterMinHorses) *
          0.45 +
          (eligible.length >= cfg.lateSteamClusterMinHorses ? 0.25 : 0),
      )
    : 0;

  return {
    active,
    confidence,
    horses: steamed,
    clusterHorseNos,
  };
}

export function buildSteamClusterTiercePick(
  scores: HorseScoreResult[],
  cluster: LateSteamCluster,
  config?: Partial<V38Config> | null,
): TiercePick | null {
  if (!cluster.active || cluster.clusterHorseNos.length < 3) return null;

  const velMap = new Map(cluster.horses.map((h) => [h.horseNo, h]));
  const scoreRank = new Map(scores.map((s, i) => [s.horseNo, i]));
  const ordered = cluster.clusterHorseNos
    .map((no) => {
      const v = velMap.get(no);
      const s = scores.find((x) => x.horseNo === no);
      return {
        no,
        rank: scoreRank.get(no) ?? 99,
        velocity: v?.velocityScore ?? 0,
        name: s?.horseName ?? v?.horseName ?? `#${no}`,
        shortDrop: v?.shortDropPct ?? 0,
      };
    })
    .sort((a, b) => a.rank - b.rank || a.velocity - b.velocity);

  const horses: [number, number, number] = [
    ordered[0]!.no,
    ordered[1]!.no,
    ordered[2]!.no,
  ];

  const dropNote = ordered
    .map(
      (h) =>
        `#${h.no}${h.name}（60s ${Math.round(Math.abs(h.shortDrop) * 100)}%）`,
    )
    .join("、");

  return {
    combination: `${horses[0]} → ${horses[1]} → ${horses[2]}`,
    horses,
    label: "臨場被買三重彩",
    reason: `同步被買集群 ${cluster.horses.filter((h) => h.steamed).length} 匹，取跌幅最大三匹：${dropNote}`,
  };
}

export function shouldOverrideWithSteamCluster(
  cluster: LateSteamCluster,
  config?: Partial<V38Config> | null,
): boolean {
  const cfg = mergeV38Config(config);
  return (
    cfg.lateSteamClusterAutoOverride >= 1 &&
    cluster.active &&
    cluster.clusterHorseNos.length >= 3 &&
    cluster.confidence >= cfg.lateSteamClusterMinConfidence
  );
}

export function steamClusterTrioPick(horses: [number, number, number]): string {
  return `${horses[0]} 膽 拖 ${horses[1]},${horses[2]}（單T·被買）`;
}
