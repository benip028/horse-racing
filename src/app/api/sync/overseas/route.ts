import { NextRequest, NextResponse } from "next/server";
import { runOverseasSync } from "@/lib/collectors/hkjc/overseas-sync";
import type { OverseasMeetingPreset } from "@/lib/collectors/hkjc/overseas-pools";
import {
  completeSyncLog,
  createSyncLog,
  saveRacesToDatabase,
  updateMarketSyncTime,
} from "@/lib/racing/repository";
import { assertSyncAuthorized } from "@/lib/auth/api-guard";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const maxDuration = 120;
export const runtime = "nodejs";

function hkTodayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
}

export async function POST(request: NextRequest) {
  try {
    const denied = await assertSyncAuthorized(request);
    if (denied) return denied;

    const body = await request.json().catch(() => ({}));
    const raceDate =
      typeof body.raceDate === "string" ? body.raceDate : hkTodayIso();
    const venueCodes = Array.isArray(body.venueCodes)
      ? body.venueCodes.map(String)
      : body.venueCode
        ? [String(body.venueCode)]
        : undefined;
    const saveToDb = body.saveToDb !== false && isSupabaseConfigured();

    const logId = saveToDb ? await createSyncLog("JP") : null;
    const started = Date.now();

    const meetingPreset: Partial<OverseasMeetingPreset> | undefined =
      body.meetingPreset && typeof body.meetingPreset === "object"
        ? (body.meetingPreset as Partial<OverseasMeetingPreset>)
        : undefined;

    const result = await runOverseasSync({
      raceDate,
      venueCodes,
      meetingPreset,
      onProgress: (msg) => console.log(`[Overseas Sync] ${msg}`),
    });

    let saved = 0;
    if (saveToDb && result.races.length > 0) {
      saved = await saveRacesToDatabase(result.races, (current, total) => {
        console.log(`[Overseas Sync] DB ${current}/${total}`);
      });
      await updateMarketSyncTime("JP");
    }

    if (logId) {
      await completeSyncLog(
        logId,
        result.errors.length && saved === 0 ? "failed" : "success",
        saved || result.races.length,
        result.errors.length > 0 ? result.errors.join("; ") : undefined,
      );
    }

    return NextResponse.json({
      market: "JP",
      status: result.races.length > 0 ? "success" : "partial",
      raceDate,
      racesProcessed: result.races.length,
      savedToDatabase: saved,
      supabaseConfigured: saveToDb,
      errors: result.errors,
      durationMs: Date.now() - started,
      message:
        result.races.length > 0
          ? `已同步海外賽 ${result.races.length} 場（寫入 ${saved}）`
          : "未取得海外賽事，請確認當日是否有 S1 等轉播",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "同步失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    method: "POST",
    body: {
      raceDate: "optional YYYY-MM-DD，預設香港今日",
      venueCode: "optional，例如 S1",
      venueCodes: "optional array",
      saveToDb: "預設 true",
    },
  });
}