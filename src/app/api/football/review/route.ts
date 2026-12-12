import { NextRequest, NextResponse } from "next/server";
import { analyzeFootballMatch } from "@/lib/football/analyze-match";
import { fetchHkjcFootballMatch } from "@/lib/football/hkjc-football";
import {
  getFootballAnalysis,
  saveFootballReview,
} from "@/lib/football/repository";
import { reviewFootballMatch } from "@/lib/football/review-football";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("football.review");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    const matchId = body.matchId as string | undefined;
    if (!matchId) {
      return NextResponse.json({ error: "請提供 matchId" }, { status: 400 });
    }

    const match = await fetchHkjcFootballMatch(matchId);
    if (!match) {
      return NextResponse.json({ error: "找不到賽事" }, { status: 404 });
    }

    let analysis = await getFootballAnalysis(matchId);
    if (!analysis && body.useLiveAnalysis) {
      analysis = analyzeFootballMatch(match, null);
    }

    const review = reviewFootballMatch(match, analysis);
    if (!review) {
      return NextResponse.json(
        { error: "賽事尚未完場或缺少比分" },
        { status: 404 },
      );
    }

    let saved = false;
    let analysisRowId: string | null = null;
    if (isSupabaseConfigured()) {
      const supabase = (await import("@/lib/supabase/server")).createServerClient();
      if (supabase) {
        const { data: row } = await supabase
          .from("football_analyses")
          .select("id")
          .eq("match_id", matchId)
          .maybeSingle();
        analysisRowId = row?.id ?? null;
      }
    }
    if (isSupabaseConfigured() && body.saveReview !== false) {
      saved = await saveFootballReview(review, analysisRowId);
    }

    return NextResponse.json({
      ...review,
      hadAnalysis: Boolean(analysis),
      savedToDatabase: saved,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "覆盤失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}