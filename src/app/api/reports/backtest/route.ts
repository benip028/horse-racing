import { NextResponse } from "next/server";
import { runBacktestReport } from "@/lib/analysis/backtest";

export async function GET() {
  try {
    const report = await runBacktestReport();
    return NextResponse.json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : "回測失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
