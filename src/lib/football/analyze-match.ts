import type { FootballMatch } from "@gikndue/hkjc-api";
import { mapFootballMatchToRow } from "./hkjc-football";
import { hadOdds, hilOdds, mainPoolLine } from "./pools";
import { devigProportional, evFromFairProb } from "./devig";
import { mergeFbConfig, type FbConfig } from "./fb-config";
import { crsKey, extractCrsQuotes } from "./crs";
import { extractTtgBreakdown } from "./ttg";
import {
  estimateLambdas,
  hadProbsFromLambdas,
  scoreProbabilityMatrix,
} from "./poisson";
import type {
  FootballAnalysisResult,
  FootballMarketBreakdown,
  FootballPick,
  FootballPoissonModel,
} from "@/types/football";

const HAD_LABEL: Record<string, string> = {
  home: "主勝",
  draw: "和局",
  away: "客勝",
};

function buildBreakdown(
  odds: Record<string, number>,
  labels: Record<string, string>,
): FootballMarketBreakdown | null {
  const devig = devigProportional(odds);
  if (!devig) return null;
  const legs = Object.keys(odds).map((key) => ({
    key,
    label: labels[key] ?? key,
    odds: odds[key]!,
    fairProb: devig.fair[key] ?? 0,
    ev: evFromFairProb(devig.fair[key] ?? 0, odds[key]!),
  }));
  return { overround: devig.overround, legs };
}

export type HadLegPickBounds = {
  minOdds?: number;
  maxOdds?: number;
  minFairProb?: number;
  minEv?: number;
};

/** 與單場分析相同：去水、EV 門檻、再排序 */
export function pickBestHadLeg(
  breakdown: FootballMarketBreakdown,
  cfg: FbConfig,
  bounds: HadLegPickBounds = {},
): FootballPick | null {
  return pickBestLeg(
    breakdown,
    cfg,
    bounds.minEv ?? cfg.hadMinEv,
    "HAD",
    "主客和",
    bounds,
  );
}

function pickBestLeg(
  breakdown: FootballMarketBreakdown,
  cfg: FbConfig,
  minEv: number,
  type: FootballPick["market"],
  extraLabel: string,
  bounds: HadLegPickBounds = {},
): FootballPick | null {
  const minOdds = bounds.minOdds ?? 1;
  const maxOdds = bounds.maxOdds ?? cfg.maxOdds;
  const minFairProb =
    bounds.minFairProb ??
    (type === "HAD" ? cfg.hadMinFairProb : 0);

  let eligible = breakdown.legs.filter(
    (l) =>
      l.odds >= minOdds &&
      l.odds <= maxOdds &&
      (type !== "HAD" || l.fairProb >= minFairProb),
  );
  const withEv = eligible.filter((l) => l.ev >= minEv);
  if (withEv.length > 0) {
    eligible = withEv;
  }

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    if (cfg.preferMarketFavorite >= 1) {
      const d = b.fairProb - a.fairProb;
      if (Math.abs(d) > 0.001) return d;
    }
    return b.ev - a.ev;
  });

  const top = eligible[0]!;
  const confidence =
    top.fairProb >= 0.45
      ? "high"
      : top.fairProb >= 0.35
        ? "medium"
        : "low";

  return {
    market: type,
    selection: top.label,
    selectionKey: top.key,
    odds: top.odds,
    fairProb: top.fairProb,
    ev: top.ev,
    confidence,
    reason: `${extraLabel}：去水後公平概率 ${(top.fairProb * 100).toFixed(1)}%，EV ${(top.ev * 100).toFixed(1)}%`,
  };
}

export function analyzeFootballMatch(
  match: FootballMatch,
  config?: Partial<FbConfig> | null,
): FootballAnalysisResult {
  const cfg = mergeFbConfig(config);
  const row = mapFootballMatchToRow(match);

  const hadPool = match.foPools?.find((p) => p.oddsType === "HAD");
  const hhaPool = match.foPools?.find((p) => p.oddsType === "HHA");
  const hilPool = match.foPools?.find((p) => p.oddsType === "HIL");

  const hadLine = mainPoolLine(hadPool);
  const hhaLine = mainPoolLine(hhaPool);
  const hilLine = mainPoolLine(hilPool);

  const had = hadOdds(hadLine);
  const hadBreakdown = had
    ? buildBreakdown(
        { home: had.home, draw: had.draw, away: had.away },
        HAD_LABEL,
      )
    : null;

  const hhaRaw = hhaLine ? hadOdds(hhaLine) : null;
  const hhaBreakdown = hhaRaw
    ? buildBreakdown(
        { home: hhaRaw.home, draw: hhaRaw.draw, away: hhaRaw.away },
        {
          home: `主（讓${hhaLine?.condition ?? ""}）`,
          draw: "和",
          away: `客（讓${hhaLine?.condition ?? ""}）`,
        },
      )
    : null;

  const hilRaw = hilOdds(hilLine);
  const hilBreakdown = hilRaw
    ? buildBreakdown(
        { over: hilRaw.over, under: hilRaw.under },
        { over: "大球", under: "細球" },
      )
    : null;

  const picks: FootballPick[] = [];
  if (hadBreakdown) {
    const p = pickBestLeg(hadBreakdown, cfg, cfg.hadMinEv, "HAD", "主客和");
    if (p) picks.push(p);
  }
  if (hhaBreakdown && hhaLine) {
    const p = pickBestLeg(
      hhaBreakdown,
      cfg,
      cfg.hhaMinEv,
      "HHA",
      `讓球 ${hhaLine.condition}`,
    );
    if (p) picks.push(p);
  }
  if (hilBreakdown && hilLine) {
    const p = pickBestLeg(
      hilBreakdown,
      cfg,
      cfg.hilMinEv,
      "HIL",
      `大細 ${hilLine.condition}`,
    );
    if (p) picks.push(p);
  }

  const ttg = extractTtgBreakdown(match);
  let poisson: FootballPoissonModel | null = null;
  const crsQuotes = extractCrsQuotes(match);
  const crsByScore = new Map<string, number>();
  for (const q of crsQuotes) {
    if (q.home != null && q.away != null) {
      crsByScore.set(crsKey(q.home, q.away), q.odds);
    }
  }

  const crsPicks: FootballPick[] = [];

  if (hadBreakdown && ttg?.meanGoals) {
    const homeLeg = hadBreakdown.legs.find((l) => l.key === "home");
    const drawLeg = hadBreakdown.legs.find((l) => l.key === "draw");
    const awayLeg = hadBreakdown.legs.find((l) => l.key === "away");
    if (homeLeg && drawLeg && awayLeg) {
      const { lambdaHome, lambdaAway } = estimateLambdas(
        homeLeg.fairProb,
        drawLeg.fairProb,
        awayLeg.fairProb,
        ttg.meanGoals,
      );
      const matrix = scoreProbabilityMatrix(
        lambdaHome,
        lambdaAway,
        cfg.poissonMaxGoals,
      );
      const topScores = matrix
        .slice(0, cfg.crsTopN)
        .map((s) => {
          const key = crsKey(s.home, s.away);
          const crsOdds = crsByScore.get(key) ?? null;
          const modelEv =
            crsOdds != null ? s.prob * crsOdds - 1 : null;
          return {
            label: s.label,
            home: s.home,
            away: s.away,
            modelProb: s.prob,
            crsOdds,
            modelEv,
          };
        })
        .filter(
          (s) =>
            s.modelProb >= cfg.crsMinModelProb &&
            (s.crsOdds == null || s.crsOdds <= cfg.crsMaxOdds),
        );

      poisson = {
        lambdaHome,
        lambdaAway,
        meanGoals: ttg.meanGoals,
        modelHad: hadProbsFromLambdas(
          lambdaHome,
          lambdaAway,
          cfg.poissonMaxGoals,
        ),
        topScores,
      };

      for (const s of topScores) {
        if (s.crsOdds == null) continue;
        const confidence =
          s.modelProb >= 0.14
            ? "high"
            : s.modelProb >= 0.08
              ? "medium"
              : "low";
        crsPicks.push({
          market: "CRS",
          selection: `波膽 ${s.label}`,
          selectionKey: crsKey(s.home, s.away),
          odds: s.crsOdds,
          fairProb: s.modelProb,
          ev: s.modelEv ?? s.modelProb * s.crsOdds - 1,
          confidence,
          reason: `Poisson λ主${lambdaHome.toFixed(2)}/客${lambdaAway.toFixed(2)}，模型概率 ${(s.modelProb * 100).toFixed(1)}%`,
        });
      }
    }
  }

  const allPicks = [...picks, ...crsPicks];
  const primary = picks[0] ?? crsPicks[0] ?? null;
  let summary = "暫無達標建議；請調低門檻或選其他場次。";
  if (primary) {
    summary = `建議留意【${primary.market}】${primary.selection} @ ${primary.odds.toFixed(2)}（信心 ${primary.confidence}）`;
    if (hadBreakdown) {
      const fav = [...hadBreakdown.legs].sort(
        (a, b) => b.fairProb - a.fairProb,
      )[0];
      summary += `。市場隱含熱門（主客和）：${fav?.label} ${(fav!.fairProb * 100).toFixed(1)}%`;
    }
    if (poisson?.topScores[0]) {
      summary += `。波膽模型首推 ${poisson.topScores[0].label}`;
    }
  }

  return {
    matchId: match.id,
    row,
    analyzedAt: new Date().toISOString(),
    fundamentals: null,
    had: hadBreakdown,
    hha: hhaBreakdown,
    hhaCondition: hhaLine?.condition ?? null,
    hil: hilBreakdown,
    hilCondition: hilLine?.condition ?? null,
    ttg,
    poisson,
    phaseC: null,
    phaseD: null,
    crsPicks,
    picks: allPicks,
    primary,
    summary,
    disclaimer:
      "Phase 2：Poisson 由主客和＋總入球賠率推導；波膽僅在馬會有開盤時顯示賠率與 EV。",
  };
}