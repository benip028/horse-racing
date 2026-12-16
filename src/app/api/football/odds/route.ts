import { NextRequest, NextResponse } from "next/server";
import { buildMarketReport } from "@/lib/football/market-edge";
import {
  getFootballAnalysis,
  listFootballOddsSnapshots,
} from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const matchId = request.nextUrl.searchParams.get("matchId");
  if (!matchId) {
    return NextResponse.json({ error: "請提供 matchId" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      report: null,
      supabaseConfigured: false,
      message: "未設定 Supabase，無法讀取盤口快照",
    });
  }

  const snapshots = await listFootballOddsSnapshots(matchId);
  const analysis = await getFootballAnalysis(matchId);

  let hadOutcome: "home" | "draw" | "away" | undefined;
  const supabase = (await import("@/lib/supabase/server")).createServerClient();
  if (supabase) {
    const { data: row } = await supabase
      .from("football_match_results")
      .select("home_score, away_score")
      .eq("match_id", matchId)
      .maybeSingle();
    if (row && row.home_score != null && row.away_score != null) {
      const h = Number(row.home_score);
      const a = Number(row.away_score);
      hadOutcome = h > a ? "home" : h < a ? "away" : "draw";
    }
  }

  const report = buildMarketReport(matchId, snapshots, {
    modelHad:
      analysis?.phaseC?.fusedHad ??
      analysis?.poisson?.modelHad ??
      null,
    modelHil: analysis?.phaseD?.hilModel
      ? {
          line: analysis.phaseD.hilModel.line,
          over: analysis.phaseD.hilModel.overProb,
          under: analysis.phaseD.hilModel.underProb,
        }
      : null,
    hadOutcome,
  });

  return NextResponse.json(
    { report, supabaseConfigured: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}