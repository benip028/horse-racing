import type { CanonicalRace } from "@/types/racing";
import { createServerClient } from "@/lib/supabase/server";
import {
  buildRaceExternalId,
  canonicalizeRace,
  resolveRaceVenueCode,
} from "@/lib/racing/race-key";
import { throwIfSupabaseError } from "@/lib/supabase/error-message";

async function upsertJockey(market: string, name: string): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("jockeys")
    .upsert({ market, name }, { onConflict: "market,name" })
    .select("id")
    .single();

  throwIfSupabaseError(error);
  return data!.id;
}

async function upsertTrainer(market: string, name: string): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("trainers")
    .upsert({ market, name }, { onConflict: "market,name" })
    .select("id")
    .single();

  throwIfSupabaseError(error);
  return data!.id;
}

async function upsertHorse(
  market: string,
  externalId: string,
  name: string,
  sire?: string,
  dam?: string,
): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("horses")
    .upsert(
      { market, external_id: externalId, name, sire, dam },
      { onConflict: "market,external_id" },
    )
    .select("id")
    .single();

  throwIfSupabaseError(error);
  return data!.id;
}

function isMissingVenueCodeColumn(
  error: { message?: string; code?: string } | null,
): boolean {
  if (!error) return false;
  if (error.code === "PGRST204") return true;
  const msg = error.message ?? "";
  return msg.includes("venue_code");
}

export async function saveRaceToDatabase(race: CanonicalRace): Promise<void> {
  const supabase = createServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured");
  }

  const normalized = canonicalizeRace(race);
  const venueCode = resolveRaceVenueCode(normalized);
  const canonicalExternalId = buildRaceExternalId(
    normalized.market,
    normalized.raceDate,
    venueCode,
    normalized.raceNo,
  );

  let useVenueCodeColumn = true;

  const existingLookup = await supabase
    .from("races")
    .select("id, external_id")
    .eq("market", normalized.market)
    .eq("race_date", normalized.raceDate.slice(0, 10))
    .eq("race_no", normalized.raceNo)
    .eq("venue_code", venueCode)
    .maybeSingle();

  if (isMissingVenueCodeColumn(existingLookup.error)) {
    useVenueCodeColumn = false;
  } else {
    throwIfSupabaseError(existingLookup.error, "查詢賽事");
  }

  const existingByKey = useVenueCodeColumn ? existingLookup.data : null;

  if (
    existingByKey &&
    existingByKey.external_id !== canonicalExternalId
  ) {
    const { error: extFixError } = await supabase
      .from("races")
      .update({ external_id: canonicalExternalId })
      .eq("id", existingByKey.id);
    if (extFixError && extFixError.code !== "23505") {
      throwIfSupabaseError(extFixError, "對齊賽事 external_id");
    }
  }

  const racePayload: Record<string, unknown> = {
        market: normalized.market,
        external_id: canonicalExternalId,
        race_date: normalized.raceDate,
        venue: normalized.venue,
        race_no: normalized.raceNo,
        race_name: normalized.raceName,
        race_class: normalized.raceClass,
        distance_m: normalized.distanceM,
        surface: normalized.surface,
        going: normalized.going,
        course: normalized.course,
        race_type: normalized.raceType,
        breed: normalized.breed,
        purse: normalized.purse,
        sectional_times: normalized.sectionalTimes,
        winning_time: normalized.winningTime,
        raw_metadata: normalized.rawMetadata,
        status: normalized.entries.some((e) => e.placing != null && e.placing > 0)
          ? "completed"
          : "upcoming",
  };

  if (useVenueCodeColumn) {
    racePayload.venue_code = venueCode;
  }

  let upsertResult = await supabase
    .from("races")
    .upsert(racePayload, { onConflict: "market,external_id" })
    .select("id")
    .single();

  let raceRow = upsertResult.data;
  let raceError = upsertResult.error;

  if (raceError && isMissingVenueCodeColumn(raceError)) {
    useVenueCodeColumn = false;
    delete racePayload.venue_code;
    const retry = await supabase
      .from("races")
      .upsert(racePayload, { onConflict: "market,external_id" })
      .select("id")
      .single();
    raceRow = retry.data;
    raceError = retry.error;
  }

  throwIfSupabaseError(raceError, "寫入賽事");

  if (!raceRow) {
    throw new Error("寫入賽事後未取得 id");
  }

  const raceId = raceRow.id;
  const isUpcoming = !normalized.entries.some(
    (e) => e.placing != null && e.placing > 0,
  );

  for (const entry of normalized.entries) {
    const horseId = await upsertHorse(
      normalized.market,
      entry.horse.externalId,
      entry.horse.name,
      entry.horse.sire,
      entry.horse.dam,
    );
    const jockeyId = await upsertJockey(normalized.market, entry.jockey);
    const trainerId = await upsertTrainer(normalized.market, entry.trainer);

    const { error: entryError } = await supabase.from("race_entries").upsert(
      {
        race_id: raceId,
        horse_id: horseId,
        jockey_id: jockeyId,
        trainer_id: trainerId,
        horse_no: entry.horseNo,
        finish_placing: entry.placing,
        draw: entry.draw,
        actual_weight: entry.actualWeight,
        declared_weight: entry.declaredWeight,
        lbw: entry.lbw,
        finish_time: entry.finishTime,
        win_odds: entry.winOdds,
        running_position: entry.runningPosition,
        incident: entry.incident,
        rating: entry.rating ?? null,
      },
      { onConflict: "race_id,horse_no" },
    );

    throwIfSupabaseError(entryError, "寫入參賽馬");
  }

  if (isUpcoming && normalized.entries.length > 0) {
    const keepNos = new Set(normalized.entries.map((e) => e.horseNo));
    const { data: existing } = await supabase
      .from("race_entries")
      .select("id, horse_no")
      .eq("race_id", raceId);

    const staleIds = (existing ?? [])
      .filter((e) => !keepNos.has(e.horse_no))
      .map((e) => e.id);

    if (staleIds.length > 0) {
      const { error: pruneError } = await supabase
        .from("race_entries")
        .delete()
        .in("id", staleIds);
      throwIfSupabaseError(pruneError, "清理舊排位");
    }
  }

  for (const dividend of normalized.dividends) {
    const { error: divError } = await supabase.from("dividends").upsert(
      {
        race_id: raceId,
        pool: dividend.pool,
        winning_combination: dividend.winningCombination,
        dividend: dividend.dividend,
      },
      { onConflict: "race_id,pool,winning_combination" },
    );

    throwIfSupabaseError(divError, "寫入派彩");
  }
}

export async function saveRacesToDatabase(
  races: CanonicalRace[],
  onProgress?: (saved: number, total: number) => void,
): Promise<number> {
  let saved = 0;
  for (const race of races) {
    await saveRaceToDatabase(race);
    saved++;
    onProgress?.(saved, races.length);
  }
  return saved;
}

export async function createSyncLog(market: string): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("sync_logs")
    .insert({ market, status: "running" })
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
}

export async function completeSyncLog(
  logId: string,
  status: "success" | "failed",
  recordsCount: number,
  errorMessage?: string,
): Promise<void> {
  const supabase = createServerClient();
  if (!supabase) return;

  await supabase
    .from("sync_logs")
    .update({
      status,
      records_count: recordsCount,
      error_message: errorMessage,
      completed_at: new Date().toISOString(),
    })
    .eq("id", logId);
}

export async function getLatestRaceDate(market = "HK"): Promise<string | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("races")
    .select("race_date")
    .eq("market", market)
    .order("race_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.race_date ?? null;
}

export async function updateMarketSyncTime(market: string): Promise<void> {
  const supabase = createServerClient();
  if (!supabase) return;

  await supabase
    .from("markets")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("code", market);
}

export async function getCompletedRaces(limit = 30) {
  const supabase = createServerClient();
  if (!supabase) return [];

  // 不可先掃全表 race_entries（Supabase 預設最多 1000 列），改由 races 內連已有名次的場次
  const { data: rows, error } = await supabase
    .from("races")
    .select(
      "id, market, race_date, venue, race_no, race_class, distance_m, going, race_entries!inner(finish_placing)",
    )
    .gt("race_entries.finish_placing", 0)
    .order("race_date", { ascending: false })
    .order("race_no", { ascending: true })
    .limit(Math.min(limit * 20, 1000));

  if (error || !rows?.length) return [];

  const seen = new Set<string>();
  const races: Array<{
    id: string;
    market: string;
    race_date: string;
    venue: string;
    race_no: number;
    race_class: string | null;
    distance_m: number | null;
    going: string | null;
  }> = [];

  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    races.push({
      id: row.id,
      market: row.market,
      race_date: row.race_date,
      venue: row.venue,
      race_no: row.race_no,
      race_class: row.race_class,
      distance_m: row.distance_m,
      going: row.going,
    });
    if (races.length >= limit) break;
  }

  return races;
}

function hkTodayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
}

type AnalyzeRaceRow = {
  id: string;
  market?: string;
  race_date: string;
  venue: string;
  race_no: number;
  race_class: string | null;
  distance_m: number | null;
  going: string | null;
  status?: string | null;
  surface?: string | null;
};

/** 香港今日場次 + 海外轉播（今日或未決賽），以 id 去重 */
function mergeAnalyzeRaceList(
  hkToday: AnalyzeRaceRow[],
  overseasToday: AnalyzeRaceRow[],
  overseasUpcoming: AnalyzeRaceRow[],
): AnalyzeRaceRow[] {
  const seen = new Set<string>();
  const out: AnalyzeRaceRow[] = [];
  const push = (r: AnalyzeRaceRow) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    out.push(r);
  };
  for (const r of hkToday) push(r);
  for (const r of overseasToday) push(r);
  for (const r of overseasUpcoming) push(r);
  return out;
}

export async function getDashboardStats() {
  const supabase = createServerClient();
  const hkToday = hkTodayIso();

  if (!supabase) {
    return {
      configured: false,
      totalRaces: 0,
      totalEntries: 0,
      latestRaceDate: null,
      hkToday,
      incrementalUpToDate: false,
      markets: [],
      recentRaces: [],
      todayRaces: [],
      todayOverseasRaces: [],
      /** @deprecated 使用 todayOverseasRaces */
      todayJpRaces: [],
      analyzeRaces: [],
      completedRaces: [],
      lastSync: null,
    };
  }

  const [
    racesCount,
    entriesCount,
    markets,
    recentRaces,
    todayRaces,
    todayOverseasRaces,
    upcomingOverseasRaces,
    completedRaces,
    lastSync,
    latestRace,
  ] = await Promise.all([
      supabase.from("races").select("id", { count: "exact", head: true }),
      supabase.from("race_entries").select("id", { count: "exact", head: true }),
      supabase.from("markets").select("*").order("code"),
      supabase
        .from("races")
        .select("id, market, race_date, venue, race_no, race_class, distance_m, going, status")
        .order("race_date", { ascending: false })
        .order("race_no", { ascending: true })
        .limit(30),
      supabase
        .from("races")
        .select("id, market, race_date, venue, race_no, race_class, distance_m, going, status, surface")
        .eq("market", "HK")
        .eq("race_date", hkToday)
        .order("race_no", { ascending: true }),
      supabase
        .from("races")
        .select("id, market, race_date, venue, race_no, race_class, distance_m, going, status, surface")
        .neq("market", "HK")
        .eq("race_date", hkToday)
        .order("race_no", { ascending: true }),
      supabase
        .from("races")
        .select("id, market, race_date, venue, race_no, race_class, distance_m, going, status, surface")
        .neq("market", "HK")
        .gte("race_date", hkToday)
        .neq("status", "completed")
        .order("race_date", { ascending: true })
        .order("race_no", { ascending: true })
        .limit(10),
      getCompletedRaces(60),
      supabase
        .from("sync_logs")
        .select("*")
        .eq("market", "HK")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("races")
        .select("race_date")
        .eq("market", "HK")
        .order("race_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const totalRaces = racesCount.count ?? 0;
  const latestRaceDate = latestRace.data?.race_date ?? null;
  const latestIso = latestRaceDate ? String(latestRaceDate).slice(0, 10) : null;

  let incrementalUpToDate = false;
  if (totalRaces >= 50 && latestIso) {
    try {
      const { hasIncrementalNewDays } = await import("@/lib/collectors/hkjc");
      const hasNew = await hasIncrementalNewDays(latestIso);
      incrementalUpToDate = !hasNew;
    } catch {
      incrementalUpToDate = false;
    }
  }

  return {
    configured: true,
    totalRaces,
    totalEntries: entriesCount.count ?? 0,
    latestRaceDate,
    hkToday,
    incrementalUpToDate,
    markets: markets.data ?? [],
    recentRaces: recentRaces.data ?? [],
    todayRaces: todayRaces.data ?? [],
    todayOverseasRaces: todayOverseasRaces.data ?? [],
    todayJpRaces: todayOverseasRaces.data ?? [],
    analyzeRaces: mergeAnalyzeRaceList(
      todayRaces.data ?? [],
      todayOverseasRaces.data ?? [],
      upcomingOverseasRaces.data ?? [],
    ),
    completedRaces,
    lastSync: lastSync.data,
  };
}
