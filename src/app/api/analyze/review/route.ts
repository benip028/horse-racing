import { NextRequest, NextResponse } from "next/server";
import { getLatestRaceFromDb } from "@/lib/analysis/analyze-race";
import { reviewRace } from "@/lib/analysis/post-race-review";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("racing.review");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    let raceId = body.raceId as string | undefined;

    if (!raceId) {
      const latest = await getLatestRaceFromDb();
      raceId = latest?.id;
    }

    if (!raceId) {
      return NextResponse.json({ error: "請指定 raceId 或先匯入賽事" }, { status: 400 });
    }

    const review = await reviewRace(raceId);
    if (!review) {
      return NextResponse.json(
        { error: "無法覆盤：賽事可能尚未完賽或缺少名次資料" },
        { status: 404 },
      );
    }

    return NextResponse.json(review);
  } catch (error) {
    const message = error instanceof Error ? error.message : "覆盤失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    method: "POST",
    body: { raceId: "optional — 指定賽事 UUID" },
    description: "賽後覆盤：對比預測 vs 實際賽果，輸出調整建議",
  });
}
