import { NextRequest, NextResponse } from "next/server";
import { runFullFootballAnalysis } from "@/lib/football/analyze-pipeline";
import { resolveFbConfigForRequest } from "@/lib/settings/system-settings";
import {
  fetchHkjcFootballMatch,
  fetchHkjcFootballMatches,
} from "@/lib/football/hkjc-football";
import { syncFootballResultsFromMatchRows } from "@/lib/football/sync-results";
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

    const fbConfig = await resolveFbConfigForRequest();

    let matchResults: Awaited<ReturnType<typeof listFootballMatchResults>> = [];
    if (isSupabaseConfigured()) {
      try {
        const rows = await fetchHkjcFootballMatches();
        await syncFootballResultsFromMatchRows(rows);
      } catch {
        /* 同步失敗仍嘗試用庫內賽果 */
      }
      matchResults = await listFootballMatchResults();
    }

    const finalized = runFullFootballAnalysis(match, matchResults, fbConfig);

    const saveToDb =
      body.saveAnalysis !== false && isSupabaseConfigured() && !body.dryRun;
    let saved = false;
    let snapshotSaved = false;
    if (saveToDb) {
      saved = await saveFootballAnalysis(finalized, fbConfig);
      snapshotSaved = await saveFootballOddsSnapshot(finalized);
    }
    return NextResponse.json(
      {
        ...finalized,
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