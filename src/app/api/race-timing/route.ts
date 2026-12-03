import { NextRequest, NextResponse } from "next/server";
import { fetchRacePostTimeMs } from "@/lib/racing/race-timing";

export async function GET(request: NextRequest) {
  const raceId = request.nextUrl.searchParams.get("raceId");
  if (!raceId) {
    return NextResponse.json({ error: "請提供 raceId" }, { status: 400 });
  }

  const postTimeMs = await fetchRacePostTimeMs(raceId);
  return NextResponse.json({
    raceId,
    postTimeMs,
    postTime: postTimeMs ? new Date(postTimeMs).toISOString() : null,
  });
}
