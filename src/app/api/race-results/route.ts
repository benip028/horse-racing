import { NextRequest, NextResponse } from "next/server";
import {
  loadRaceResultsView,
  syncRaceResultsFromHkjc,
} from "@/lib/racing/race-results";

export const maxDuration = 120;
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const raceId = request.nextUrl.searchParams.get("raceId");
  if (!raceId) {
    return NextResponse.json({ error: "缺少 raceId" }, { status: 400 });
  }

  const view = await loadRaceResultsView(raceId);
  if (!view) {
    return NextResponse.json({ error: "找不到賽事" }, { status: 404 });
  }

  return NextResponse.json(view, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const raceId = body.raceId as string | undefined;
    if (!raceId) {
      return NextResponse.json({ error: "缺少 raceId" }, { status: 400 });
    }
    const scope = body.scope === "meeting" ? "meeting" : "race";

    const outcome = await syncRaceResultsFromHkjc(raceId, scope);

    return NextResponse.json({ ...outcome, ok: outcome.racesWithResults > 0 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "同步失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}