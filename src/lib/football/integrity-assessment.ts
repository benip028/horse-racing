import type {
  FootballHadProbs,
  FootballIntegrityAssessment,
  FootballIntegritySignal,
  FootballOddsMovementLeg,
} from "@/types/football";

const DISCLAIMER =
  "此為「盤面與賽果脫節」的統計提示，不能證明假球、踢假或操縱；傷停、戰術、天氣、球隊狀態或彩池偏差均可造成類似現象。僅供風險評估，勿作公開指控依據。";

type Outcome = "home" | "draw" | "away";

function favoriteKeyFromOpen(
  movement: FootballOddsMovementLeg[],
): { key: Outcome; odds: number } | null {
  let best: { key: Outcome; odds: number } | null = null;
  for (const m of movement) {
    const key = m.key as Outcome;
    if (key !== "home" && key !== "draw" && key !== "away") continue;
    if (m.openOdds == null || m.openOdds <= 1) continue;
    if (!best || m.openOdds < best.odds) {
      best = { key, odds: m.openOdds };
    }
  }
  return best;
}

function leg(movement: FootballOddsMovementLeg[], key: Outcome) {
  return movement.find((m) => m.key === key);
}

function modelFavorite(model: FootballHadProbs): Outcome {
  const entries: [Outcome, number][] = [
    ["home", model.home],
    ["draw", model.draw],
    ["away", model.away],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]![0];
}

function levelFromScore(score: number): FootballIntegrityAssessment["level"] {
  if (score >= 70) return "high";
  if (score >= 50) return "elevated";
  if (score >= 28) return "moderate";
  return "low";
}

const LEVEL_LABEL: Record<FootballIntegrityAssessment["level"], string> = {
  low: "低",
  moderate: "中等",
  elevated: "偏高",
  high: "高",
};

export function assessIntegrityRisk(input: {
  movement: FootballOddsMovementLeg[];
  actualOutcome?: Outcome;
  modelHad?: FootballHadProbs | null;
  snapshotCount: number;
}): FootballIntegrityAssessment {
  if (input.snapshotCount < 1 || input.movement.length === 0) {
    return {
      computed: false,
      score: 0,
      level: "low",
      levelLabel: "無法評估",
      summary: "缺少初盤快照；請在開賽前至少執行一次「專業分析」以記錄開盤賠率。",
      signals: [],
      disclaimer: DISCLAIMER,
    };
  }

  const signals: FootballIntegritySignal[] = [];
  let score = 0;

  const fav = favoriteKeyFromOpen(input.movement);
  const outcome = input.actualOutcome;

  if (fav) {
    const winnerLeg = outcome ? leg(input.movement, outcome) : null;
    const favLeg = leg(input.movement, fav.key);

    if (outcome && fav.key !== outcome) {
      score += 18;
      signals.push({
        id: "upset",
        weight: 18,
        text: `初盤熱門為${favLeg?.label ?? fav.key}（約 ${fav.odds.toFixed(2)} 倍），賽果為${winnerLeg?.label ?? outcome}，屬熱門落敗。`,
      });

      const winOpen = winnerLeg?.openOdds ?? null;
      if (fav.odds <= 1.85 && winOpen != null && winOpen >= 8) {
        score += 22;
        signals.push({
          id: "big_longshot_win",
          weight: 22,
          text: `熱門開盤約 ${fav.odds.toFixed(2)} 倍，勝方初盤約 ${winOpen.toFixed(2)} 倍（大冷門兌現）。`,
        });
      }

      if (
        favLeg?.movePct != null &&
        favLeg.movePct < -8 &&
        outcome !== fav.key
      ) {
        score += 18;
        signals.push({
          id: "steamed_fav_lost",
          weight: 18,
          text: `${favLeg.label}臨場賠率較初盤下跌約 ${Math.abs(favLeg.movePct).toFixed(1)}%（資金傾向熱門）但仍輸，盤路與賽果反差大。`,
        });
      }

      if (winnerLeg && winOpen != null && winOpen >= 12) {
        const drift = winnerLeg.movePct;
        if (drift == null || drift > -5) {
          score += 12;
          signals.push({
            id: "longshot_no_steam",
            weight: 12,
            text: `勝方初盤 ≥12 倍且臨場未明顯下調（約 ${winOpen.toFixed(2)}→${winnerLeg.latestOdds?.toFixed(2) ?? "?"}），市場直至臨場仍低估冷門。`,
          });
        }
      }
    }

    if (
      winnerLeg &&
      outcome &&
      winnerLeg.movePct != null &&
      winnerLeg.movePct <= -12
    ) {
      score -= 12;
      signals.push({
        id: "winner_steam",
        weight: -12,
        text: `勝方臨場賠率明顯下探（約 ${Math.abs(winnerLeg.movePct).toFixed(1)}%），屬市場後期調整，降低「完全被動」解讀。`,
      });
    }
  }

  if (input.modelHad && outcome) {
    const mf = modelFavorite(input.modelHad);
    const peak = Math.max(
      input.modelHad.home,
      input.modelHad.draw,
      input.modelHad.away,
    );
    if (mf !== outcome && peak >= 0.42) {
      score += 10;
      signals.push({
        id: "model_miss",
        weight: 10,
        text: `賽前融合模型最看好${mf === "home" ? "主勝" : mf === "away" ? "客勝" : "和局"}（約 ${(peak * 100).toFixed(0)}%），與實際賽果不符。`,
      });
    }
  }

  if (!outcome && fav) {
    const away = leg(input.movement, "away");
    const home = leg(input.movement, "home");
    if (
      home?.openOdds != null &&
      away?.openOdds != null &&
      home.openOdds <= 2 &&
      away.openOdds >= 10
    ) {
      signals.push({
        id: "structure",
        weight: 0,
        text: `盤口結構為強主弱客（主 ${home.openOdds.toFixed(2)}／客 ${away.openOdds.toFixed(2)}），僅反映開盤時市場看法，本身不構成假球證據。`,
      });
    }
  }

  score = Math.min(100, Math.max(0, score));
  const level = levelFromScore(score);

  let summary: string;
  if (!outcome) {
    summary =
      signals.length > 0
        ? "已記錄開盤結構；完場後覆盤可計算操盤疑雲指數。"
        : "開盤結構未見極端異常。";
  } else if (level === "low") {
    summary =
      "操盤疑雲指數偏低：較像一般冷門或盤面可解釋的結果，無需過度解讀為假球。";
  } else if (level === "moderate") {
    summary =
      "操盤疑雲指數中等：熱門落敗或盤路有反差，建議結合賽事層級與新聞再判斷。";
  } else if (level === "elevated") {
    summary =
      "操盤疑雲指數偏高：多項盤面與賽果脫節訊號疊加，宜提高警覺，但仍非假球認定。";
  } else {
    summary =
      "操盤疑雲指數高：初盤熱門、臨場走向與冷門賽果高度不一致；僅供內部風控參考，不構成法律指控。";
  }

  return {
    computed: true,
    score,
    level,
    levelLabel: LEVEL_LABEL[level],
    summary,
    signals,
    disclaimer: DISCLAIMER,
  };
}