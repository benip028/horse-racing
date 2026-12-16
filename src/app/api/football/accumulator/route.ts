import { NextRequest, NextResponse } from "next/server";
import { buildFootballAccumulatorResult } from "@/lib/football/accumulator";
import { fetchHkjcFootballMatchEntities } from "@/lib/football/hkjc-football";
import { listFootballMatchResults } from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { isGuardResponse, requireApiFeature } from "@/lib/auth/api-guard";
import { resolveFbConfigForRequest } from "@/lib/settings/system-settings";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const member = await requireApiFeature("football.analyze");
    if (isGuardResponse(member)) return member;

    const body = await request.json().catch(() => ({}));
    const matches = await fetchHkjcFootballMatchEntities();
    const matchResults = isSupabaseConfigured()
      ? await listFootballMatchResults()
      : [];
    const fbConfig = await resolveFbConfigForRequest();
    const result = buildFootballAccumulatorResult({
      matches,
      matchResults,
      fbConfig,
      accaMinFairProb:
        typeof body.accaMinFairProb === "number"
          ? body.accaMinFairProb
          : undefined,
      accaMinOdds:
        typeof body.accaMinOdds === "number" ? body.accaMinOdds : undefined,
      minFold: typeof body.minFold === "number" ? body.minFold : 3,
      maxFold: typeof body.maxFold === "number" ? body.maxFold : 7,
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "過關掃描失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}