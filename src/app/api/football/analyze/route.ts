import { NextRequest, NextResponse } from "next/server";
import { analyzeFootballMatch } from "@/lib/football/analyze-match";
import { mergeFbConfig } from "@/lib/football/fb-config";
import { buildFootballFundamentals } from "@/lib/football/fundamentals";
import {
  fetchHkjcFootballMatch,
  fetchHkjcFootballMatches,
} from "@/lib/football/hkjc-football";
import { syncFootballResultsFromMatchRows } from "@/lib/football/sync-results";
import { applyFootballPhaseC } from "@/lib/football/phase-c";
import { applyFootballPhaseD } from "@/lib/football/phase-d";
import {
  listFootballMatchResults,
  saveFootballAnalysis,
  saveFootballOddsSnapshot,
} from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("football.analyze");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    const matchId = body.matchId as string | undefined;
    if (!matchId) {
      return NextResponse.json({ error: "請提供 matchId" }, { status: 400 });
    }

    const match = await fetchHkjcFootballMatch(matchId);
    if (!match) {
      return NextResponse.json({ error: "找不到賽事或馬會無資料" }, { status: 404 });
    }

    const fbConfig = mergeFbConfig(body.fbConfig);
    let result = analyzeFootballMatch(match, fbConfig);

    let matchResults: Awaited<ReturnType<typeof listFootballMatchResults>> = [];
    if (isSupabaseConfigured()) {
      try {
        const rows = await fetchHkjcFootballMatches();
        await syncFootballResultsFromMatchRows(rows);
      } catch {
        /* 同步失敗仍嘗試用庫內賽果 */
      }
      matchResults = await listFootballMatchResults();
      result.fundamentals = buildFootballFundamentals(
        result.row.homeTeam,
        result.row.awayTeam,
        result.row.matchDate,
        matchResults,
        result.matchId,
      );
    }

    result = applyFootballPhaseC(
      result,
      result.fundamentals,
      matchResults,
      fbConfig,
    );

    result = applyFootballPhaseD(result, matchResults, fbConfig);

    const saveToDb =
      body.saveAnalysis !== false && isSupabaseConfigured() && !body.dryRun;
    let saved = false;
    let snapshotSaved = false;
    if (saveToDb) {
      saved = await saveFootballAnalysis(result, fbConfig);
      snapshotSaved = await saveFootballOddsSnapshot(result);
    }
    return NextResponse.json(
      {
        ...result,
        savedToDatabase: saved,
        oddsSnapshotSaved: snapshotSaved,
        supabaseConfigured: isSupabaseConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "分析失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    method: "POST",
    body: { matchId: "string", fbConfig: "optional partial FbConfig" },
  });
}