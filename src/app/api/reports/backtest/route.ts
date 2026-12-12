import { NextResponse } from "next/server";
import { runBacktestReport } from "@/lib/analysis/backtest";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export async function GET() {
  const member = await requireApiFeature("racing.reports");
  if (isGuardResponse(member)) return member;
  try {
    const report = await runBacktestReport();
    return NextResponse.json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : "回測失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
