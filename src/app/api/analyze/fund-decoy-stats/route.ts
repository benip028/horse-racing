import { NextResponse } from "next/server";
import { computeFundDecoyAggregateStats } from "@/lib/analysis/fund-decoy-stats";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(
    80,
    Math.max(5, Number(searchParams.get("limit") ?? 30)),
  );

  try {
    const stats = await computeFundDecoyAggregateStats(limit);
    return NextResponse.json(stats);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "統計失敗" },
      { status: 500 },
    );
  }
}