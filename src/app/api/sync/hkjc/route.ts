import { NextRequest, NextResponse } from "next/server";
import {
  clearIncrementalPeekCache,
  getHkTodayIso,
  hasLocalMeetingOnIsoDate,
  runHkjcSync,
  type HkjcSyncMode,
} from "@/lib/collectors/hkjc";
import {
  completeSyncLog,
  createSyncLog,
  getLatestRaceDate,
  saveRacesToDatabase,
  updateMarketSyncTime,
} from "@/lib/racing/repository";
import { assertSyncAuthorized } from "@/lib/auth/api-guard";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const maxDuration = 300;
export const runtime = "nodejs";

const BOOTSTRAP_DAYS = 90;
const INCREMENTAL_LOOKBACK_DAYS = 60;

function parseMode(body: Record<string, unknown>): HkjcSyncMode {
  if (body.mode === "bootstrap") return "bootstrap";
  if (body.mode === "refresh-latest") return "refresh-latest";
  return "incremental";
}

export async function POST(request: NextRequest) {
  try {
    const denied = await assertSyncAuthorized(request);
    if (denied) return denied;

    const body = await request.json().catch(() => ({}));
    const mode = parseMode(body);
    const dryRun = Boolean(body.dryRun);
    const saveToDb = body.saveToDb !== false && isSupabaseConfigured();

    const latestDate = saveToDb ? await getLatestRaceDate("HK") : null;

    if (mode === "incremental" && saveToDb && !latestDate) {
      return NextResponse.json(
        {
          error: "資料庫尚無賽事，請先執行「初次匯入歷史（約 3 個月）」",
          needsBootstrap: true,
        },
        { status: 400 },
      );
    }

    if (mode === "refresh-latest" && saveToDb && !latestDate) {
      return NextResponse.json(
        {
          error: "資料庫尚無賽事，無法刷新本賽馬日",
          needsBootstrap: true,
        },
        { status: 400 },
      );
    }

    const logId = saveToDb ? await createSyncLog("HK") : null;
    const hkToday = getHkTodayIso();
  /** 增量只補「晚於 DB 最新日」的賽馬日；勿每次重抓已入庫的舊賽馬日（避免重複 9 場） */
    const incrementalAlsoRefreshLatest =
      latestDate && latestDate.slice(0, 10) === hkToday ? latestDate : null;

    const collectorOptions =
      mode === "bootstrap"
        ? {
            mode: "bootstrap" as const,
            daysBack: Number(body.daysBack) || BOOTSTRAP_DAYS,
            delayMs: 1500,
            onProgress: (msg: string) => console.log(`[HKJC Sync] ${msg}`),
          }
        : mode === "refresh-latest"
          ? {
              mode: "refresh-latest" as const,
              refreshLatestDate:
                typeof body.raceDate === "string"
                  ? body.raceDate.slice(0, 10)
                  : latestDate,
              delayMs: 1500,
              onProgress: (msg: string) => console.log(`[HKJC Sync] ${msg}`),
            }
          : {
              mode: "incremental" as const,
              daysBack: INCREMENTAL_LOOKBACK_DAYS,
              sinceDate: latestDate,
              alsoRefreshLatestDate: incrementalAlsoRefreshLatest,
              delayMs: 1500,
              onProgress: (msg: string) => console.log(`[HKJC Sync] ${msg}`),
            };

    const result = await runHkjcSync(collectorOptions);

    let savedCount = 0;

    if (saveToDb && !dryRun && result.races.length > 0) {
      console.log(`[HKJC Sync] 抓取完成，開始寫入 ${result.races.length} 場至 Supabase...`);
      savedCount = await saveRacesToDatabase(result.races, (saved, total) => {
        if (saved === 1 || saved === total || saved % 10 === 0) {
          console.log(`[HKJC Sync] 寫入資料庫 ${saved}/${total} 場`);
        }
      });
      await updateMarketSyncTime("HK");
    }

    if (logId) {
      await completeSyncLog(
        logId,
        result.status,
        savedCount || result.racesProcessed,
        result.errors.length > 0 ? result.errors.join("; ") : undefined,
      );
    }

    clearIncrementalPeekCache();

    const { races, ...summary } = result;

    const syncedRaceDates = [
      ...new Set(
        races.map((r) => r.raceDate).filter((d): d is string => Boolean(d)),
      ),
    ].sort();
    const latestSynced =
      syncedRaceDates.length > 0
        ? syncedRaceDates[syncedRaceDates.length - 1]!
        : null;
    const todayHasLocalMeeting = await hasLocalMeetingOnIsoDate(hkToday);

    let calendarNote: string | undefined;
    if (todayHasLocalMeeting && latestSynced === hkToday) {
      calendarNote = `已包含今日（${hkToday}）賽馬日；若剛開排，請用「刷新本賽馬日排位」更新賠率。`;
    } else if (!todayHasLocalMeeting && latestSynced && latestSynced < hkToday) {
      calendarNote = `香港今日（${hkToday}）馬會賽果／排位頁均無本地賽事；本次最近賽馬日為 ${latestSynced}。`;
    } else if (!todayHasLocalMeeting && result.upToDate) {
      calendarNote = `香港今日（${hkToday}）無本地賽馬，資料庫已對齊最近賽馬日。`;
    }

    return NextResponse.json({
      ...summary,
      savedToDatabase: savedCount,
      supabaseConfigured: isSupabaseConfigured(),
      sampleRace: races[0] ?? null,
      dryRun,
      hkToday,
      latestSyncedRaceDate: latestSynced,
      todayHasLocalMeeting,
      calendarNote,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  const latestDate = await getLatestRaceDate("HK");
  return NextResponse.json({
    market: "HK",
    description: "Hong Kong Jockey Club 資料同步",
    method: "POST",
    modes: {
      bootstrap: {
        mode: "bootstrap",
        daysBack: BOOTSTRAP_DAYS,
        description: "初次匯入約 3 個月歷史（僅需執行一次）",
      },
      incremental: {
        mode: "incremental",
        description:
          "只補晚於資料庫最新日的賽馬日；已完場賽馬日不會重抓。臨場排位請用 refresh-latest",
        latestRaceDate: latestDate,
      },
      "refresh-latest": {
        mode: "refresh-latest",
        description: "只重抓資料庫最新賽馬日（完整 RaceCard 排位）",
        latestRaceDate: latestDate,
      },
    },
  });
}
