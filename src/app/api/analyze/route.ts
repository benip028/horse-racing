import { NextRequest, NextResponse } from "next/server";
import {
  analyzeFromDatabaseRace,
  analyzeRacecard,
  getLatestRaceFromDb,
} from "@/lib/analysis/analyze-race";
import { generateAiNarrative, saveAnalysis } from "@/lib/analysis/deepseek";
import { mergeV38Config } from "@/lib/analysis/v38-config";
import { fetchRacecard } from "@/lib/collectors/hkjc/racecard";
import type { HkjcVenue } from "@/lib/collectors/hkjc/parser";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";

export const maxDuration = 120;
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("racing.analyze");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    const v38Config = mergeV38Config(body.v38Config);
    const useAi = body.useAi !== false;
    let analysis;
    let resolvedRaceId: string | null = body.raceId ?? null;

    if (body.raceId) {
      analysis = await analyzeFromDatabaseRace(body.raceId, v38Config, {
        refreshOdds: body.refreshOdds !== false,
        lateOddsMode: body.lateOddsMode === true,
      });
    } else if (body.raceDate && body.venue && body.raceNo) {
      const venue = body.venue as HkjcVenue;
      const hkjcDate = String(body.raceDate).replace(/-/g, "/");
      const card = await fetchRacecard({
        raceDate: hkjcDate,
        venue,
        raceNo: Number(body.raceNo),
      });
      if (!card) {
        return NextResponse.json({ error: "找不到賽事卡" }, { status: 404 });
      }
      analysis = await analyzeRacecard(card, v38Config);
    } else {
      const latest = await getLatestRaceFromDb();
      if (latest) {
        resolvedRaceId = latest.id;
        analysis = await analyzeFromDatabaseRace(latest.id, v38Config, {
          refreshOdds: body.refreshOdds !== false,
          lateOddsMode: body.lateOddsMode === true,
        });
      } else {
        return NextResponse.json(
          { error: "資料庫無賽事，請先提取資料或指定 raceDate/venue/raceNo" },
          { status: 400 },
        );
      }
    }

    if (!analysis) {
      return NextResponse.json({ error: "分析失敗" }, { status: 500 });
    }

    const aiNarrative = useAi ? await generateAiNarrative(analysis) : null;
    if (body.saveAnalysis !== false) {
      await saveAnalysis(analysis, resolvedRaceId, aiNarrative);
    }

    return NextResponse.json({ ...analysis, aiNarrative });
  } catch (error) {
    const message = error instanceof Error ? error.message : "分析失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    method: "POST",
    body: {
      raceId: "optional — 分析指定賽事",
      raceDate: "optional — YYYY-MM-DD",
      venue: "optional — ST | HV",
      raceNo: "optional — 場次",
      useAi: "optional — 是否呼叫 DeepSeek（預設 true）",
    },
    description: "V3.8 三重彩分析 — 不帶參數則分析資料庫最新一場",
  });
}
