import { NextRequest, NextResponse } from "next/server";
import {
  getLatestStoredSnapshot,
  getOddsSnapshotHistory,
  refreshLiveOdds,
} from "@/lib/analysis/odds-service";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("racing.analyze");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    const raceId = body.raceId as string | undefined;

    if (!raceId) {
      return NextResponse.json({ error: "請提供 raceId" }, { status: 400 });
    }

    const result = await refreshLiveOdds(raceId);
    if (!result) {
      return NextResponse.json({ error: "刷新賠率失敗" }, { status: 500 });
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "刷新賠率失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const raceId = request.nextUrl.searchParams.get("raceId");
  if (!raceId) {
    return NextResponse.json({
      method: "POST",
      body: { raceId: "賽事 UUID" },
      description: "從 HKJC 抓取即時獨贏賠率並存入快照",
    });
  }

  const [latest, history] = await Promise.all([
    getLatestStoredSnapshot(raceId),
    getOddsSnapshotHistory(raceId, 10),
  ]);

  return NextResponse.json({
    latest,
    history,
  });
}
