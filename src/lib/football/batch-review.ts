import { fetchHkjcFootballMatch, fetchHkjcFootballMatches } from "./hkjc-football";
import {
  getFootballAnalysis,
  saveFootballReview,
} from "./repository";
import { reviewFootballMatch } from "./review-football";
import { createServerClient } from "@/lib/supabase/server";

export interface BatchReviewResult {
  processed: number;
  reviewed: number;
  skippedNoAnalysis: number;
  skippedNoScore: number;
  errors: string[];
}

export async function batchReviewFootballMatches(options?: {
  limit?: number;
}): Promise<BatchReviewResult> {
  const limit = options?.limit ?? 30;
  const matches = await fetchHkjcFootballMatches();
  const completed = matches.filter((m) => m.score != null).slice(0, limit);

  const result: BatchReviewResult = {
    processed: 0,
    reviewed: 0,
    skippedNoAnalysis: 0,
    skippedNoScore: 0,
    errors: [],
  };

  const supabase = createServerClient();

  for (const row of completed) {
    result.processed++;
    const full = await fetchHkjcFootballMatch(row.id);
    if (!full?.runningResult) {
      result.skippedNoScore++;
      continue;
    }

    const analysis = await getFootballAnalysis(row.id);
    if (!analysis) {
      result.skippedNoAnalysis++;
      continue;
    }

    const review = reviewFootballMatch(full, analysis);
    if (!review) {
      result.skippedNoScore++;
      continue;
    }

    let analysisId: string | null = null;
    if (supabase) {
      const { data } = await supabase
        .from("football_analyses")
        .select("id")
        .eq("match_id", row.id)
        .maybeSingle();
      analysisId = data?.id ?? null;
    }

    const ok = await saveFootballReview(review, analysisId);
    if (ok) result.reviewed++;
    else result.errors.push(`${row.id}: 寫入失敗`);
  }

  return result;
}