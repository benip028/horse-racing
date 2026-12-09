import { NextResponse } from "next/server";
import { fetchHkjcFootballMatches } from "@/lib/football/hkjc-football";
import { syncFootballResultsFromMatchRows } from "@/lib/football/sync-results";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "未設定 Supabase，無法寫入賽果" },
        { status: 400 },
      );
    }

    const matches = await fetchHkjcFootballMatches({});
    const synced = await syncFootballResultsFromMatchRows(matches);
    const withScore = matches.filter((m) => m.score != null).length;

    return NextResponse.json({
      ok: true,
      message: `已同步 ${synced} 場已完賽比分（馬會列表 ${matches.length} 場，${withScore} 場有比分）`,
      synced,
      total: matches.length,
      withScore,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "同步失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}