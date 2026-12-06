import type {
  FootballAnalysisResult,
  FootballFundamentals,
  FootballHadProbs,
  FootballMatchResultRow,
  FootballPhaseCModel,
} from "@/types/football";
import { dixonColesHad, dixonColesScoreMatrix } from "./dixon-coles";
import { estimateFormLambdas } from "./form-lambdas";
import { type FbConfig, mergeFbConfig } from "./fb-config";

function formBlendCap(samples: number): number {
  return samples >= 5 ? 5 : samples > 0 ? samples : 1;
}

function normalizeHad(p: FootballHadProbs): FootballHadProbs {
  const s = p.home + p.draw + p.away;
  if (s <= 0) return { home: 1 / 3, draw: 1 / 3, away: 1 / 3 };
  return { home: p.home / s, draw: p.draw / s, away: p.away / s };
}

function fuseHadBayesian(
  market: FootballHadProbs,
  model: FootballHadProbs,
  marketWeight: number,
): FootballHadProbs {
  const w = Math.min(1, Math.max(0, marketWeight));
  return normalizeHad({
    home: w * market.home + (1 - w) * model.home,
    draw: w * market.draw + (1 - w) * model.draw,
    away: w * market.away + (1 - w) * model.away,
  });
}

function blendLambdas(
  marketH: number,
  marketA: number,
  formH: number,
  formA: number,
  formWeight: number,
): { lambdaHome: number; lambdaAway: number; formWeight: number } {
  const w = Math.min(1, Math.max(0, formWeight));
  return {
    lambdaHome: (1 - w) * marketH + w * formH,
    lambdaAway: (1 - w) * marketA + w * formA,
    formWeight: w,
  };
}

export function applyFootballPhaseC(
  result: FootballAnalysisResult,
  fundamentals: FootballFundamentals | null,
  results: FootballMatchResultRow[],
  config?: Partial<FbConfig> | null,
): FootballAnalysisResult {
  const cfg = mergeFbConfig(config);
  if (!result.poisson) {
    return { ...result, phaseC: null };
  }

  const marketH = result.poisson.lambdaHome;
  const marketA = result.poisson.lambdaAway;
  const form = estimateFormLambdas(
    result.row.homeTeam,
    result.row.awayTeam,
    result.row.matchDate,
    results,
    result.matchId,
  );

  let formWeight = 0;
  if (form) {
    const samples = Math.min(form.homeVenueSample, form.awayVenueSample);
    formWeight = cfg.formBlendMax * (samples / formBlendCap(samples));
  }

  const blended = form
    ? blendLambdas(
        marketH,
        marketA,
        form.lambdaHome,
        form.lambdaAway,
        formWeight,
      )
    : { lambdaHome: marketH, lambdaAway: marketA, formWeight: 0 };

  const dcMatrix = dixonColesScoreMatrix(
    blended.lambdaHome,
    blended.lambdaAway,
    cfg.poissonMaxGoals,
    cfg.dcRho,
  );
  const dixonHad = dixonColesHad(
    blended.lambdaHome,
    blended.lambdaAway,
    cfg.poissonMaxGoals,
    cfg.dcRho,
  );

  let fusedHad = dixonHad;
  if (result.had) {
    const homeLeg = result.had.legs.find((l) => l.key === "home");
    const drawLeg = result.had.legs.find((l) => l.key === "draw");
    const awayLeg = result.had.legs.find((l) => l.key === "away");
    if (homeLeg && drawLeg && awayLeg) {
      fusedHad = fuseHadBayesian(
        {
          home: homeLeg.fairProb,
          draw: drawLeg.fairProb,
          away: awayLeg.fairProb,
        },
        dixonHad,
        cfg.bayesianMarketWeight,
      );
    }
  }

  const topScores = dcMatrix.slice(0, cfg.crsTopN).map((s) => {
    const existing = result.poisson!.topScores.find(
      (t) => t.home === s.home && t.away === s.away,
    );
    const crsOdds = existing?.crsOdds ?? null;
    const modelEv = crsOdds != null ? s.prob * crsOdds - 1 : null;
    return {
      label: s.label,
      home: s.home,
      away: s.away,
      modelProb: s.prob,
      crsOdds,
      modelEv,
    };
  });

  const phaseC: FootballPhaseCModel = {
    rho: cfg.dcRho,
    marketLambdas: { home: marketH, away: marketA },
    formLambdas: form
      ? {
          home: form.lambdaHome,
          away: form.lambdaAway,
          homeVenueSample: form.homeVenueSample,
          awayVenueSample: form.awayVenueSample,
        }
      : null,
    blendedLambdas: {
      home: blended.lambdaHome,
      away: blended.lambdaAway,
      formWeight: blended.formWeight,
    },
    dixonHad,
    fusedHad,
    bayesianMarketWeight: cfg.bayesianMarketWeight,
    fundamentalsSample: fundamentals?.sampleTotal ?? 0,
    note:
      form == null
        ? "戰績 λ 樣本不足，僅套用 Dixon–Coles（市場 λ）＋貝葉斯融合。"
        : `戰績 λ 權重 ${(blended.formWeight * 100).toFixed(0)}%（主場／客場各近 ${form.homeVenueSample}／${form.awayVenueSample} 場）。`,
  };

  return {
    ...result,
    phaseC,
    poisson: {
      ...result.poisson,
      lambdaHome: blended.lambdaHome,
      lambdaAway: blended.lambdaAway,
      modelHad: fusedHad,
      topScores,
    },
    disclaimer:
      "Phase C：Dixon–Coles 修正低比分、戰績調 λ、市場與模型 HAD 貝葉斯融合；Edge 以融合後模型為準。",
  };
}