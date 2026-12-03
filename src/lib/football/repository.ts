import { createServerClient } from "@/lib/supabase/server";
import type { FbConfig } from "./fb-config";
import type {
  FootballAnalysisResult,
  FootballReviewResult,
} from "@/types/football";

export async function saveFootballAnalysis(
  result: FootballAnalysisResult,
  fbConfig: FbConfig,
): Promise<boolean> {
  const supabase = createServerClient();
  if (!supabase) return false;

  const { error } = await supabase.from("football_analyses").upsert(
    {
      match_id: result.matchId,
      match_date: result.row.matchDate || null,
      home_team: result.row.homeTeam,
      away_team: result.row.awayTeam,
      tournament: result.row.tournament,
      analyzed_at: result.analyzedAt,
      fb_config: fbConfig,
      payload: result,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "match_id" },
  );

  return !error;
}

export async function getFootballAnalysis(
  matchId: string,
): Promise<FootballAnalysisResult | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("football_analyses")
    .select("payload")
    .eq("match_id", matchId)
    .maybeSingle();

  return (data?.payload as FootballAnalysisResult) ?? null;
}

export async function listFootballAnalyses(limit = 30) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_analyses")
    .select(
      "id, match_id, match_date, home_team, away_team, tournament, analyzed_at",
    )
    .order("analyzed_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}

export async function saveFootballReview(
  review: FootballReviewResult,
  analysisId: string | null,
): Promise<boolean> {
  const supabase = createServerClient();
  if (!supabase) return false;

  const { error } = await supabase.from("football_reviews").upsert(
    {
      match_id: review.matchId,
      analysis_id: analysisId,
      actual_home_score: review.actualHome,
      actual_away_score: review.actualAway,
      payload: review,
    },
    { onConflict: "match_id" },
  );

  return !error;
}

export async function listFootballReviewPayloads(limit = 200) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_reviews")
    .select("payload, match_id, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => ({
    matchId: row.match_id as string,
    review: row.payload as FootballReviewResult,
    createdAt: row.created_at as string,
  }));
}

export async function listFootballAnalysisPayloads(limit = 200) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_analyses")
    .select("payload, match_id, match_date, home_team, away_team")
    .order("analyzed_at", { ascending: false })
    .limit(limit);

  return {
    payloads: (data ?? []).map((r) => r.payload as FootballAnalysisResult),
    meta: (data ?? []).map((r) => ({
      match_id: r.match_id as string,
      match_date: r.match_date as string | null,
      home_team: r.home_team as string,
      away_team: r.away_team as string,
    })),
  };
}

export async function countFootballAnalyses(): Promise<number> {
  const supabase = createServerClient();
  if (!supabase) return 0;
  const { count } = await supabase
    .from("football_analyses")
    .select("id", { count: "exact", head: true });
  return count ?? 0;
}

export async function listReviewableFootballMatches() {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_analyses")
    .select(
      "match_id, match_date, home_team, away_team, tournament, analyzed_at",
    )
    .order("match_date", { ascending: false })
    .limit(60);

  return data ?? [];
}