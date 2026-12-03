import type { RaceAnalysisResult } from "@/types/analysis";
import { createServerClient } from "@/lib/supabase/server";

export async function generateAiNarrative(
  analysis: RaceAnalysisResult,
): Promise<string | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return null;

  const prompt = `你是香港賽馬 V3.8 分析師。根據以下結構化評分結果，用繁體中文簡述：
1. 步速預測與跑道偏差
2. 三重彩主推與防冷理由（順序 ${analysis.tiercePrimary.combination}）
3. 1-2 個風險提示

數據：
${JSON.stringify(
  {
    venue: analysis.venue,
    raceNo: analysis.raceNo,
    distanceClass: analysis.distanceClass,
    pace: analysis.paceForecast,
    bias: analysis.trackBias,
    top5: analysis.horseScores.slice(0, 5).map((h) => ({
      no: h.horseNo,
      name: h.horseName,
      grade: h.grade,
      prob: Math.round(h.adjustedProbability * 100) + "%",
      odds: h.winOdds,
      draw: h.draw,
    })),
    tiercePrimary: analysis.tiercePrimary,
    tierceBackup: analysis.tierceBackup,
  },
  null,
  2,
)}`;

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: "專業香港賽馬分析，繁體中文，簡潔。" },
          { role: "user", content: prompt },
        ],
        max_tokens: 800,
        temperature: 0.4,
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

async function resolveRaceId(raceKey: string): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("races")
    .select("id")
    .eq("external_id", raceKey)
    .maybeSingle();

  return data?.id ?? null;
}

export async function saveAnalysis(
  analysis: RaceAnalysisResult,
  raceId: string | null,
  aiNarrative: string | null,
): Promise<void> {
  const supabase = createServerClient();
  if (!supabase) return;

  const resolvedRaceId = raceId ?? (await resolveRaceId(analysis.raceKey));

  await supabase.from("race_analyses").upsert(
    {
      race_id: resolvedRaceId,
      race_key: analysis.raceKey,
      race_date: analysis.raceDate,
      venue: analysis.venue,
      race_no: analysis.raceNo,
      pace_forecast: analysis.paceForecast,
      track_bias: analysis.trackBias.bias,
      distance_class: analysis.distanceClass,
      field_size: analysis.horseScores.length,
      horse_scores: analysis.horseScores,
      tierce_primary: analysis.tiercePrimary.combination,
      tierce_backup: analysis.tierceBackup.combination,
      trio_pick: analysis.trioPick,
      quartet_combos: analysis.quartetCombos,
      win_place_picks: analysis.winPlaceStrategy,
      v38_checks: analysis.v38Checks,
      ai_narrative: aiNarrative,
      odds_captured_at: analysis.oddsCapturedAt ?? null,
      odds_snapshot: analysis.oddsSnapshot ?? [],
      odds_source: analysis.oddsSource ?? null,
    },
    { onConflict: "race_key" },
  );
}
