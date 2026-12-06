import { NextRequest, NextResponse } from "next/server";
import { fetchHkjcFootballMatches } from "@/lib/football/hkjc-football";
import { syncFootballResultsFromMatchRows } from "@/lib/football/sync-results";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import type { FootballMatchesResponse } from "@/types/football";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const startDate = searchParams.get("startDate") ?? undefined;
    const endDate = searchParams.get("endDate") ?? undefined;
    const featuredOnly = searchParams.get("featuredOnly") === "1";

    const matches = await fetchHkjcFootballMatches({
      startDate,
      endDate,
      featuredOnly,
    });

    if (isSupabaseConfigured() && searchParams.get("syncResults") !== "0") {
      void syncFootballResultsFromMatchRows(matches).catch(() => undefined);
    }

    const body: FootballMatchesResponse = {
      matches,
      fetchedAt: new Date().toISOString(),
      total: matches.length,
      source: "hkjc",
    };

    return NextResponse.json(body, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "無法取得足球資料";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}