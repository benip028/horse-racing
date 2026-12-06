import type {
  FootballAnalysisResult,
  FootballOddsSnapshotPayload,
} from "@/types/football";

const HAD_KEY = { home: "home", draw: "draw", away: "away" } as const;

function hadSnapshot(
  result: FootballAnalysisResult,
): FootballOddsSnapshotPayload["had"] {
  if (!result.had) return null;
  const homeLeg = result.had.legs.find((l) => l.key === "home");
  const drawLeg = result.had.legs.find((l) => l.key === "draw");
  const awayLeg = result.had.legs.find((l) => l.key === "away");
  if (!homeLeg || !drawLeg || !awayLeg) return null;
  return {
    odds: {
      home: homeLeg.odds,
      draw: drawLeg.odds,
      away: awayLeg.odds,
    },
    fair: {
      home: homeLeg.fairProb,
      draw: drawLeg.fairProb,
      away: awayLeg.fairProb,
    },
    overround: result.had.overround,
  };
}

function hhaSnapshot(
  result: FootballAnalysisResult,
): FootballOddsSnapshotPayload["hha"] {
  if (!result.hha || !result.hhaCondition) return null;
  const homeLeg = result.hha.legs.find((l) => l.key === "home");
  const drawLeg = result.hha.legs.find((l) => l.key === "draw");
  const awayLeg = result.hha.legs.find((l) => l.key === "away");
  if (!homeLeg || !drawLeg || !awayLeg) return null;
  return {
    condition: result.hhaCondition,
    odds: {
      home: homeLeg.odds,
      draw: drawLeg.odds,
      away: awayLeg.odds,
    },
    fair: {
      home: homeLeg.fairProb,
      draw: drawLeg.fairProb,
      away: awayLeg.fairProb,
    },
    overround: result.hha.overround,
  };
}

function hilSnapshot(
  result: FootballAnalysisResult,
): FootballOddsSnapshotPayload["hil"] {
  if (!result.hil || !result.hilCondition) return null;
  const overLeg = result.hil.legs.find((l) => l.key === "over");
  const underLeg = result.hil.legs.find((l) => l.key === "under");
  if (!overLeg || !underLeg) return null;
  return {
    condition: result.hilCondition,
    odds: { over: overLeg.odds, under: underLeg.odds },
    fair: { over: overLeg.fairProb, under: underLeg.fairProb },
    overround: result.hil.overround,
  };
}

export function buildOddsSnapshotPayload(
  result: FootballAnalysisResult,
): FootballOddsSnapshotPayload | null {
  const had = hadSnapshot(result);
  if (!had) return null;

  const modelHil = result.phaseD?.hilModel
    ? {
        line: result.phaseD.hilModel.line,
        over: result.phaseD.hilModel.overProb,
        under: result.phaseD.hilModel.underProb,
      }
    : null;

  return {
    matchId: result.matchId,
    capturedAt: result.analyzedAt,
    status: result.row.status,
    had,
    hhaCondition: result.hhaCondition,
    hilCondition: result.hilCondition,
    modelHad: result.poisson?.modelHad ?? null,
    hha: hhaSnapshot(result),
    hil: hilSnapshot(result),
    modelHil,
  };
}

export function snapshotFromPayload(
  payload: FootballOddsSnapshotPayload,
): {
  hadOdds: Record<keyof typeof HAD_KEY, number>;
  hadFair: Record<keyof typeof HAD_KEY, number>;
} | null {
  if (!payload.had) return null;
  return { hadOdds: payload.had.odds, hadFair: payload.had.fair };
}

export { HAD_KEY };