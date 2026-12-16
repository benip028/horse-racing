import { createServerClient } from "@/lib/supabase/server";
import type { FbConfig } from "./fb-config";
import { buildOddsSnapshotPayload } from "./odds-snapshot";
import type {
  FootballAnalysisResult,
  FootballMatchResultRow,
  FootballOddsSnapshotPayload,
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

export async function listFootballAnalysisPayloads(limit = 200): Promise<{
  payloads: FootballAnalysisResult[];
  meta: Array<{
    match_id: string;
    match_date: string | null;
    home_team: string;
    away_team: string;
  }>;
}> {
  const supabase = createServerClient();
  if (!supabase) return { payloads: [], meta: [] };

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

function snapshotOddsFingerprint(
  payload: FootballOddsSnapshotPayload,
): string {
  const { capturedAt: _capturedAt, ...rest } = payload;
  return JSON.stringify(rest);
}

export async function saveFootballOddsSnapshot(
  result: FootballAnalysisResult,
): Promise<boolean> {
  const payload = buildOddsSnapshotPayload(result);
  if (!payload) return false;

  const supabase = createServerClient();
  if (!supabase) return false;

  const fingerprint = snapshotOddsFingerprint(payload);

  const { data: latest } = await supabase
    .from("football_odds_snapshots")
    .select("id, payload, captured_at")
    .eq("match_id", result.matchId)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest?.payload && latest.captured_at) {
    const ageMs = Date.now() - new Date(latest.captured_at).getTime();
    const lastFp = snapshotOddsFingerprint(
      latest.payload as FootballOddsSnapshotPayload,
    );
    if (ageMs < 120_000 && lastFp === fingerprint) {
      return false;
    }
  }

  const { count } = await supabase
    .from("football_odds_snapshots")
    .select("id", { count: "exact", head: true })
    .eq("match_id", result.matchId);

  const isOpening = (count ?? 0) === 0;

  const { error } = await supabase.from("football_odds_snapshots").insert({
    match_id: result.matchId,
    match_date: result.row.matchDate || null,
    home_team: result.row.homeTeam,
    away_team: result.row.awayTeam,
    tournament: result.row.tournament,
    captured_at: payload.capturedAt,
    is_opening: isOpening,
    payload,
  });

  return !error;
}

export async function upsertFootballMatchResults(
  rows: FootballMatchResultRow[],
): Promise<number> {
  const supabase = createServerClient();
  if (!supabase || rows.length === 0) return 0;

  const payload = rows.map((r) => ({
    match_id: r.matchId,
    match_date: r.matchDate,
    tournament: r.tournament,
    home_team: r.homeTeam,
    away_team: r.awayTeam,
    home_score: r.homeScore,
    away_score: r.awayScore,
    status: r.status,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from("football_match_results")
    .upsert(payload, { onConflict: "match_id" });

  return error ? 0 : rows.length;
}

export async function listFootballMatchResults(limit = 800) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_match_results")
    .select(
      "match_id, match_date, tournament, home_team, away_team, home_score, away_score, status",
    )
    .order("match_date", { ascending: false })
    .limit(limit);

  return (data ?? []).map(
    (r): FootballMatchResultRow => ({
      matchId: r.match_id as string,
      matchDate: String(r.match_date).slice(0, 10),
      tournament: (r.tournament as string) ?? "",
      homeTeam: r.home_team as string,
      awayTeam: r.away_team as string,
      homeScore: r.home_score as number,
      awayScore: r.away_score as number,
      status: (r.status as string) ?? "",
    }),
  );
}

export async function listFootballOddsSnapshots(matchId: string, limit = 100) {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("football_odds_snapshots")
    .select("captured_at, payload, is_opening")
    .eq("match_id", matchId)
    .order("captured_at", { ascending: true })
    .limit(limit);

  return (data ?? []).map((row) => ({
    captured_at: row.captured_at as string,
    is_opening: row.is_opening as boolean,
    payload: row.payload as FootballOddsSnapshotPayload,
  }));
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