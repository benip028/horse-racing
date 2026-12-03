import { fetchRaceUnified } from "@/lib/collectors/hkjc/fetch-race";
import { raceExistsInMeeting, venueNameToCode } from "@/lib/collectors/hkjc/graphql";
import {
  completeSyncLog,
  createSyncLog,
  saveRaceToDatabase,
  updateMarketSyncTime,
} from "@/lib/racing/repository";
import { createServerClient } from "@/lib/supabase/server";

const DEFAULT_DELAY_MS = 400;

function hasChineseText(value: string): boolean {
  return /[\u3400-\u9fff]/.test(value);
}

async function loadRaceIdsNeedingChineseNames(
  supabase: NonNullable<ReturnType<typeof createServerClient>>,
): Promise<Set<string>> {
  const needUpdate = new Set<string>();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("race_entries")
      .select("race_id, horses(name)")
      .range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data?.length) break;

    for (const row of data) {
      const horse = Array.isArray(row.horses) ? row.horses[0] : row.horses;
      const name = (horse as { name?: string } | null)?.name ?? "";
      if (name && !hasChineseText(name)) {
        needUpdate.add(row.race_id);
      }
    }

    if (data.length < pageSize) break;
    from += pageSize;
  }

  return needUpdate;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface ChineseNameBackfillResult {
  status: "success" | "failed";
  totalRaces: number;
  updatedRaces: number;
  skippedRaces: number;
  failedRaces: number;
  removedRaces: number;
  durationMs: number;
  errors: string[];
  message: string;
}

export async function runChineseNameBackfill(options: {
  delayMs?: number;
  dryRun?: boolean;
  onProgress?: (message: string) => void;
} = {}): Promise<ChineseNameBackfillResult> {
  const start = Date.now();
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const dryRun = Boolean(options.dryRun);
  const errors: string[] = [];

  const supabase = createServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured");
  }

  const { data: races, error } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no, status")
    .eq("market", "HK")
    .order("race_date", { ascending: true })
    .order("race_no", { ascending: true });

  if (error) throw error;
  const dbRaces = races ?? [];
  const needUpdateIds = await loadRaceIdsNeedingChineseNames(supabase);

  let updatedRaces = 0;
  let skippedRaces = 0;
  let failedRaces = 0;
  let removedRaces = 0;

  options.onProgress?.(`檢查並移除無效場次（共 ${dbRaces.length} 場）...`);

  const removedIds = new Set<string>();

  for (const race of dbRaces) {
    const venueCode = venueNameToCode(race.venue);
    const exists = await raceExistsInMeeting(
      race.race_date,
      venueCode,
      race.race_no,
    );
    if (!exists) {
      const label = `${race.race_date} ${race.venue} R${race.race_no}`;
      if (!dryRun) {
        await supabase.from("race_entries").delete().eq("race_id", race.id);
        await supabase.from("dividends").delete().eq("race_id", race.id);
        await supabase.from("races").delete().eq("id", race.id);
      }
      needUpdateIds.delete(race.id);
      removedIds.add(race.id);
      removedRaces++;
      options.onProgress?.(`移除無效場次 ${label}`);
    }
  }

  const racesToUpdate = dbRaces.filter(
    (r) => needUpdateIds.has(r.id) && !removedIds.has(r.id),
  );

  options.onProgress?.(
    `開始重刷 ${racesToUpdate.length} 場含英文馬名的賽事...`,
  );

  for (let i = 0; i < racesToUpdate.length; i++) {
    const race = racesToUpdate[i];
    const label = `${race.race_date} ${race.venue} R${race.race_no}`;
    const venueCode = venueNameToCode(race.venue);
    const hkjcDate = race.race_date.replace(/-/g, "/");

    try {
      const exists = await raceExistsInMeeting(
        race.race_date,
        venueCode,
        race.race_no,
      );
      if (!exists) {
        skippedRaces++;
        continue;
      }

      const canonical = await fetchRaceUnified(hkjcDate, venueCode, race.race_no);
      if (!canonical || canonical.entries.length === 0) {
        skippedRaces++;
        options.onProgress?.(
          `[${i + 1}/${racesToUpdate.length}] 略過 ${label}（HKJC 無資料）`,
        );
        await sleep(delayMs);
        continue;
      }

      if (!dryRun) {
        await saveRaceToDatabase(canonical);
      }
      updatedRaces++;
      options.onProgress?.(
        `[${i + 1}/${racesToUpdate.length}] 已更新 ${label}（${canonical.entries.length} 匹）`,
      );
    } catch (err) {
      failedRaces++;
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${label}: ${msg}`);
      options.onProgress?.(
        `[${i + 1}/${racesToUpdate.length}] 失敗 ${label}: ${msg}`,
      );
    }

    await sleep(delayMs);
  }

  if (!dryRun && updatedRaces > 0) {
    await updateMarketSyncTime("HK");
  }

  const durationMs = Date.now() - start;
  const message =
    dryRun
      ? `試跑完成：可更新 ${updatedRaces} 場，略過 ${skippedRaces} 場，移除無效 ${removedRaces} 場`
      : `中文馬名重刷完成：更新 ${updatedRaces} 場，略過 ${skippedRaces} 場，移除無效 ${removedRaces} 場`;

  return {
    status: failedRaces > 0 && updatedRaces === 0 ? "failed" : "success",
    totalRaces: dbRaces.length,
    updatedRaces,
    skippedRaces,
    failedRaces,
    removedRaces,
    durationMs,
    errors,
    message,
  };
}

export async function runChineseNameBackfillWithLog(
  options: Parameters<typeof runChineseNameBackfill>[0] = {},
): Promise<ChineseNameBackfillResult> {
  const logId = await createSyncLog("HK");
  try {
    const result = await runChineseNameBackfill(options);
    if (logId) {
      await completeSyncLog(
        logId,
        result.status,
        result.updatedRaces,
        result.errors.length > 0 ? result.errors.slice(0, 5).join("; ") : undefined,
      );
    }
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (logId) {
      await completeSyncLog(logId, "failed", 0, message);
    }
    throw error;
  }
}
