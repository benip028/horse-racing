import type {
  FootballHilEdgeLeg,
  FootballMarketEdgeLeg,
  FootballMarketReport,
  FootballOddsMovementLeg,
  FootballOddsSnapshotPayload,
  FootballTwoWayMovementLeg,
} from "@/types/football";
import { assessIntegrityRisk } from "./integrity-assessment";

const LABELS: Record<"home" | "draw" | "away", string> = {
  home: "主勝",
  draw: "和局",
  away: "客勝",
};

function impliedRaw(odds: number): number {
  return odds > 0 ? 1 / odds : 0;
}

function movePct(open: number | null, latest: number | null): number | null {
  if (open == null || latest == null || open <= 0) return null;
  return ((latest - open) / open) * 100;
}

function hadMovement(
  openHad: NonNullable<FootballOddsSnapshotPayload["had"]> | null | undefined,
  latestHad: NonNullable<FootballOddsSnapshotPayload["had"]> | null | undefined,
): FootballOddsMovementLeg[] {
  return (["home", "draw", "away"] as const).map((key) => {
    const openOdds = openHad?.odds[key] ?? null;
    const latestOdds = latestHad?.odds[key] ?? null;
    return {
      key,
      label: LABELS[key],
      openOdds,
      latestOdds,
      movePct: movePct(openOdds, latestOdds),
      openImplied: openOdds != null ? impliedRaw(openOdds) : null,
      latestImplied: latestOdds != null ? impliedRaw(latestOdds) : null,
    };
  });
}

function hhaMovement(
  opening: FootballOddsSnapshotPayload | null,
  latest: FootballOddsSnapshotPayload | null,
): FootballOddsMovementLeg[] {
  const latestHha = latest?.hha ?? null;
  if (!latestHha) return [];
  const openHha =
    opening?.hha?.condition === latestHha.condition ? opening.hha : null;

  return (["home", "draw", "away"] as const).map((key) => {
    const openOdds =
      openHha && openHha.condition === latestHha.condition
        ? openHha.odds[key]
        : null;
    const latestOdds = latestHha.odds[key];
    const label =
      key === "home"
        ? `主（讓${latestHha.condition}）`
        : key === "away"
          ? `客（讓${latestHha.condition}）`
          : "和";
    return {
      key,
      label,
      openOdds,
      latestOdds,
      movePct: movePct(openOdds, latestOdds),
      openImplied: openOdds != null ? impliedRaw(openOdds) : null,
      latestImplied: impliedRaw(latestOdds),
    };
  });
}

function hilMovement(
  opening: FootballOddsSnapshotPayload | null,
  latest: FootballOddsSnapshotPayload | null,
): FootballTwoWayMovementLeg[] {
  const latestHil = latest?.hil ?? null;
  if (!latestHil) return [];
  const openHil =
    opening?.hil?.condition === latestHil.condition ? opening.hil : null;

  return (["over", "under"] as const).map((key) => {
    const openOdds = openHil?.odds[key] ?? null;
    const latestOdds = latestHil.odds[key];
    return {
      key,
      label: key === "over" ? `大（${latestHil.condition}）` : `細（${latestHil.condition}）`,
      openOdds,
      latestOdds,
      movePct: movePct(openOdds, latestOdds),
    };
  });
}

export function buildMarketReport(
  matchId: string,
  snapshots: Array<{ captured_at: string; payload: FootballOddsSnapshotPayload }>,
  latestAnalysis: {
    modelHad: {
      home: number;
      draw: number;
      away: number;
    } | null;
    modelHil: {
      over: number;
      under: number;
      line: number;
    } | null;
    hadOutcome?: "home" | "draw" | "away";
  } | null,
): FootballMarketReport {
  const sorted = [...snapshots].sort(
    (a, b) =>
      new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime(),
  );
  const opening = sorted[0]?.payload ?? null;
  const latest = sorted[sorted.length - 1]?.payload ?? null;

  const openHad = opening?.had;
  const latestHad = latest?.had;
  const modelHad =
    latestAnalysis?.modelHad ??
    latest?.modelHad ??
    opening?.modelHad ??
    null;

  const movement = hadMovement(openHad, latestHad);

  const edges: FootballMarketEdgeLeg[] = [];
  if (latestHad) {
    for (const key of ["home", "draw", "away"] as const) {
      const odds = latestHad.odds[key];
      const marketFair = latestHad.fair[key];
      const modelProb = modelHad?.[key] ?? null;
      edges.push({
        key,
        label: LABELS[key],
        odds,
        marketFair,
        modelProb,
        edgePp: modelProb != null ? (modelProb - marketFair) * 100 : null,
        rawImplied: impliedRaw(odds),
      });
    }
  }

  const modelHil =
    latestAnalysis?.modelHil ??
    latest?.modelHil ??
    opening?.modelHil ??
    null;

  const hilEdges: FootballHilEdgeLeg[] = [];
  const latestHil = latest?.hil ?? null;
  if (latestHil) {
    for (const key of ["over", "under"] as const) {
      const odds = latestHil.odds[key];
      const marketFair = latestHil.fair[key];
      const modelProb = modelHil?.[key] ?? null;
      hilEdges.push({
        key,
        label: key === "over" ? "大球" : "細球",
        odds,
        marketFair,
        modelProb,
        edgePp: modelProb != null ? (modelProb - marketFair) * 100 : null,
      });
    }
  }

  const hhaMov = hhaMovement(opening, latest);
  const hilMov = hilMovement(opening, latest);

  let steamAlert: string | null = null;
  if (movement.length && openHad && latestHad && sorted.length >= 2) {
    const drops = movement.filter((m) => m.movePct != null && m.movePct < -8);
    const hhaDrops = hhaMov.filter((m) => m.movePct != null && m.movePct < -8);
    const hilDrops = hilMov.filter((m) => m.movePct != null && m.movePct < -8);
    if (drops.length === 1 && hhaDrops.length === 0 && hilDrops.length === 0) {
      const leg = drops[0]!;
      steamAlert = `HAD：${leg.label} 較初盤降約 ${Math.abs(leg.movePct!).toFixed(1)}%，留意資金流向。`;
    } else if (drops.length >= 2) {
      steamAlert = `HAD 多選項同時下移，波動較大。`;
    } else if (hhaDrops.length === 1) {
      const leg = hhaDrops[0]!;
      steamAlert = `HHA：${leg.label} 較初盤降約 ${Math.abs(leg.movePct!).toFixed(1)}%。`;
    } else if (hilDrops.length === 1) {
      const leg = hilDrops[0]!;
      steamAlert = `大細：${leg.label} 較初盤降約 ${Math.abs(leg.movePct!).toFixed(1)}%。`;
    }
  }

  const integrity = assessIntegrityRisk({
    movement,
    actualOutcome: latestAnalysis?.hadOutcome,
    modelHad: modelHad,
    snapshotCount: sorted.length,
  });

  return {
    matchId,
    openingAt: sorted[0]?.captured_at ?? null,
    latestAt: sorted[sorted.length - 1]?.captured_at ?? null,
    snapshotCount: sorted.length,
    movement,
    edges,
    hhaCondition: latest?.hha?.condition ?? latest?.hhaCondition ?? null,
    hhaMovement: hhaMov,
    hilCondition: latest?.hil?.condition ?? latest?.hilCondition ?? null,
    hilMovement: hilMov,
    hilEdges,
    overroundLatest: latestHad?.overround ?? null,
    steamAlert,
    integrity,
  };
}