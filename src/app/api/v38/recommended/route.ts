import { NextResponse } from "next/server";
import { runBacktestReport } from "@/lib/analysis/backtest";
import {
  buildRecommendedV38Config,
  diffFromDefault,
} from "@/lib/analysis/recommended-v38";
import { diffV38Config } from "@/lib/analysis/v38-tune-history";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export async function GET() {
  try {
    const member = await requireApiFeature("racing.settings");
    if (isGuardResponse(member)) return member;
    const report = await runBacktestReport();
    const seeded = buildRecommendedV38Config(null).config;
    const { config, baseLabel } = buildRecommendedV38Config(report);
    const changesFromDefault = diffFromDefault(config);
    const changesFromSeeded = diffV38Config(seeded, config);

    return NextResponse.json({
      config,
      baseLabel,
      report: {
        totalReviews: report.totalReviews,
        avgTop4Overlap: report.avgTop4Overlap,
        tierceHitRate: report.tierceHitRate,
        simulatedWinRoi: report.simulatedWinRoi,
      },
      changesFromDefault,
      changesFromSeeded,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "計算失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}