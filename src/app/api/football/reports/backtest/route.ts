import { NextRequest, NextResponse } from "next/server";
import { batchReviewFootballMatches } from "@/lib/football/batch-review";
import {
  applyFbTuningHints,
  buildFootballBacktestSummary,
  suggestFbTuning,
} from "@/lib/football/football-backtest";
import { mergeFbConfig } from "@/lib/football/fb-config";
import {
  getRuntimeFbConfig,
  isAdminMember,
  saveRuntimeFbConfig,
} from "@/lib/settings/system-settings";
import {
  countFootballAnalyses,
  listFootballAnalysisPayloads,
  listFootballReviewPayloads,
} from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";
export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET() {
  const member = await requireApiFeature("football.reports");
  if (isGuardResponse(member)) return member;
  const configured = isSupabaseConfigured();
  if (!configured) {
    return NextResponse.json(
      buildFootballBacktestSummary([], 0, [], [], false),
    );
  }

  const reviewRows = await listFootballReviewPayloads(200);
  const reviews = reviewRows.map((r) => r.review);
  const { payloads, meta } = await listFootballAnalysisPayloads(200);
  const analysesCount = await countFootballAnalyses();

  const summary = buildFootballBacktestSummary(
    reviews,
    analysesCount,
    payloads,
    meta,
    true,
  );

  const fbConfig = mergeFbConfig(null);
  const tuningHints = suggestFbTuning(summary, fbConfig);

  return NextResponse.json({
    ...summary,
    tuningHints,
  });
}

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("football.reports");
    if (isGuardResponse(member)) return member;

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase 未設定" },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));

    if (body.action === "batch-review") {
      const batch = await batchReviewFootballMatches({
        limit: Number(body.limit) || 30,
      });
      return NextResponse.json(batch);
    }

    if (body.action === "auto-tune") {
      if (!isAdminMember(member)) {
        return NextResponse.json(
          { error: "僅管理員可套用足球參數自動調整" },
          { status: 403 },
        );
      }
      const reviewRows = await listFootballReviewPayloads(200);
      const reviews = reviewRows.map((r) => r.review);
      const { payloads } = await listFootballAnalysisPayloads(200);
      const analysesCount = await countFootballAnalyses();
      const summary = buildFootballBacktestSummary(
        reviews,
        analysesCount,
        payloads,
        [],
        true,
      );
      const current = await getRuntimeFbConfig();
      const hints = suggestFbTuning(summary, current);
      const next = applyFbTuningHints(current, hints);
      if (hints.length > 0) {
        await saveRuntimeFbConfig(next);
      }
      return NextResponse.json({ hints, config: next, applied: hints.length });
    }

    return NextResponse.json({ error: "未知 action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "操作失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}