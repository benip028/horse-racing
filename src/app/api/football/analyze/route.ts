import { NextRequest, NextResponse } from "next/server";
import { analyzeFootballMatch } from "@/lib/football/analyze-match";
import { mergeFbConfig } from "@/lib/football/fb-config";
import { fetchHkjcFootballMatch } from "@/lib/football/hkjc-football";
import { saveFootballAnalysis } from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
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
    const result = analyzeFootballMatch(match, fbConfig);
    const saveToDb =
      body.saveAnalysis !== false && isSupabaseConfigured() && !body.dryRun;
    let saved = false;
    if (saveToDb) {
      saved = await saveFootballAnalysis(result, fbConfig);
    }
    return NextResponse.json(
      {
        ...result,
        savedToDatabase: saved,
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