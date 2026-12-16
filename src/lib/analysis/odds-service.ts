import { fetchWinOddsMap } from "@/lib/collectors/hkjc/racecard";
import type { HkjcVenue } from "@/lib/collectors/hkjc/parser";
import {
  isOverseasMarket,
  type MeetingVenueCode,
} from "@/lib/collectors/hkjc/meeting-venue";
import { createServerClient } from "@/lib/supabase/server";

export type OddsSource = "live" | "final" | "snapshot";

export interface OddsSnapshotItem {
  horseNo: number;
  winOdds: number;
}

export interface RefreshOddsResult {
  raceId: string;
  capturedAt: string;
  source: string;
  snapshots: OddsSnapshotItem[];
  count: number;
  /** 90 秒內賠率與上一筆完全相同，未再 insert */
  skippedDuplicate?: boolean;
}

export interface ResolvedOdds {
  oddsMap: Map<number, number>;
  capturedAt: string | null;
  snapshot: OddsSnapshotItem[];
  source: OddsSource;
}

interface RaceRow {
  id: string;
  race_date: string;
  venue: string;
  race_no: number;
  status?: string | null;
  raw_metadata?: { venueCode?: string } | null;
  market?: string;
}

export function venueToCode(venue: string): HkjcVenue {
  return venue.toLowerCase().includes("happy") ? "HV" : "ST";
}

export function resolveMeetingVenueCode(
  race: Pick<RaceRow, "venue"> &
    Partial<Pick<RaceRow, "market" | "raw_metadata">>,
): MeetingVenueCode {
  const code = race.raw_metadata?.venueCode;
  if (code && typeof code === "string") return code;
  if (isOverseasMarket(race.market)) {
    return "S1";
  }
  return venueToCode(race.venue);
}

export function toHkjcDate(isoDate: string): string {
  return isoDate.replace(/-/g, "/");
}

export function snapshotFromMap(odds: Map<number, number>): OddsSnapshotItem[] {
  return [...odds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([horseNo, winOdds]) => ({ horseNo, winOdds }));
}

export async function isRaceCompleted(raceId: string): Promise<boolean> {
  const supabase = createServerClient();
  if (!supabase) return false;

  const { count } = await supabase
    .from("race_entries")
    .select("id", { count: "exact", head: true })
    .eq("race_id", raceId)
    .not("finish_placing", "is", null);

  return (count ?? 0) > 0;
}

export async function fetchLiveOddsForRace(
  race: Pick<RaceRow, "race_date" | "venue" | "race_no"> &
    Partial<Pick<RaceRow, "id" | "market" | "raw_metadata">>,
): Promise<Map<number, number>> {
  const venueCode = resolveMeetingVenueCode(race);
  return fetchWinOddsMap({
    raceDate: toHkjcDate(race.race_date),
    venue: venueCode,
    raceNo: race.race_no,
  });
}

function oddsFingerprint(odds: Map<number, number>): string {
  const pairs = [...odds.entries()].sort((a, b) => a[0] - b[0]);
  return pairs.map(([no, o]) => `${no}:${o}`).join("|");
}

export async function saveOddsSnapshot(
  raceId: string,
  odds: Map<number, number>,
  source = "hkjc_win_odds",
): Promise<RefreshOddsResult | null> {
  const supabase = createServerClient();
  if (!supabase || odds.size === 0) return null;

  const fingerprint = oddsFingerprint(odds);
  const { data: latestMeta } = await supabase
    .from("odds_snapshots")
    .select("captured_at")
    .eq("race_id", raceId)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestMeta?.captured_at) {
    const ageMs =
      Date.now() - new Date(latestMeta.captured_at).getTime();
    const { data: latestRows } = await supabase
      .from("odds_snapshots")
      .select("horse_no, win_odds")
      .eq("race_id", raceId)
      .eq("captured_at", latestMeta.captured_at);

    const latestMap = new Map<number, number>();
    for (const row of latestRows ?? []) {
      if (row.win_odds != null) {
        latestMap.set(row.horse_no, Number(row.win_odds));
      }
    }
    if (
      ageMs < 90_000 &&
      oddsFingerprint(latestMap) === fingerprint
    ) {
      return {
        raceId,
        capturedAt: latestMeta.captured_at,
        source,
        snapshots: snapshotFromMap(odds),
        count: odds.size,
        skippedDuplicate: true,
      };
    }
  }

  const capturedAt = new Date().toISOString();
  const snapshots = snapshotFromMap(odds);

  const rows = snapshots.map((s) => ({
    race_id: raceId,
    horse_no: s.horseNo,
    win_odds: s.winOdds,
    source,
    captured_at: capturedAt,
  }));

  const { error: snapError } = await supabase.from("odds_snapshots").insert(rows);
  if (snapError) throw snapError;

  for (const s of snapshots) {
    await supabase
      .from("race_entries")
      .update({
        win_odds_snapshot: s.winOdds,
        odds_captured_at: capturedAt,
      })
      .eq("race_id", raceId)
      .eq("horse_no", s.horseNo);
  }

  await supabase
    .from("races")
    .update({ status: "upcoming", updated_at: capturedAt })
    .eq("id", raceId);

  return {
    raceId,
    capturedAt,
    source,
    snapshots,
    count: snapshots.length,
  };
}

export async function refreshLiveOdds(raceId: string): Promise<RefreshOddsResult | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no, market, raw_metadata")
    .eq("id", raceId)
    .single();

  if (!race) return null;

  const odds = await fetchLiveOddsForRace(race);
  if (odds.size === 0) {
    throw new Error("HKJC 暫無即時賠率（可能尚未開售或賽事已結束）");
  }

  return saveOddsSnapshot(race.id, odds);
}

export async function getLatestStoredSnapshot(
  raceId: string,
): Promise<ResolvedOdds | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: latest } = await supabase
    .from("odds_snapshots")
    .select("captured_at")
    .eq("race_id", raceId)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latest?.captured_at) return null;

  const { data: rows } = await supabase
    .from("odds_snapshots")
    .select("horse_no, win_odds")
    .eq("race_id", raceId)
    .eq("captured_at", latest.captured_at);

  if (!rows?.length) return null;

  const oddsMap = new Map<number, number>();
  const snapshot: OddsSnapshotItem[] = [];
  for (const r of rows) {
    oddsMap.set(r.horse_no, Number(r.win_odds));
    snapshot.push({ horseNo: r.horse_no, winOdds: Number(r.win_odds) });
  }

  return {
    oddsMap,
    capturedAt: latest.captured_at,
    snapshot,
    source: "snapshot",
  };
}

export async function resolveOddsForAnalysis(
  raceId: string,
  race: RaceRow,
  entries: Array<{
    horse_no: number;
    win_odds: number | null;
    win_odds_snapshot?: number | null;
    odds_captured_at?: string | null;
    finish_placing: number | null;
  }>,
  options: { refreshLive?: boolean } = {},
): Promise<ResolvedOdds> {
  const completed = entries.some((e) => e.finish_placing != null);

  if (completed) {
    const oddsMap = new Map<number, number>();
    const snapshot: OddsSnapshotItem[] = [];
    for (const e of entries) {
      if (e.win_odds != null) {
        oddsMap.set(e.horse_no, Number(e.win_odds));
        snapshot.push({ horseNo: e.horse_no, winOdds: Number(e.win_odds) });
      }
    }
    return {
      oddsMap,
      capturedAt: null,
      snapshot,
      source: "final",
    };
  }

  const shouldRefresh = options.refreshLive !== false;

  if (shouldRefresh) {
    try {
      const refreshed = await refreshLiveOdds(raceId);
      if (refreshed) {
        return {
          oddsMap: new Map(
            refreshed.snapshots.map((s) => [s.horseNo, s.winOdds]),
          ),
          capturedAt: refreshed.capturedAt,
          snapshot: refreshed.snapshots,
          source: "live",
        };
      }
    } catch {
      // fall through to stored snapshot / entry snapshot
    }
  }

  const stored = await getLatestStoredSnapshot(raceId);
  if (stored && stored.oddsMap.size > 0) return stored;

  const supabase = createServerClient();
  const oddsMap = new Map<number, number>();
  const snapshot: OddsSnapshotItem[] = [];
  let capturedAt: string | null = null;

  for (const e of entries) {
    const val = e.win_odds_snapshot ?? e.win_odds;
    if (val != null) {
      oddsMap.set(e.horse_no, Number(val));
      snapshot.push({ horseNo: e.horse_no, winOdds: Number(val) });
    }
    if (!capturedAt && e.odds_captured_at) {
      capturedAt = e.odds_captured_at;
    }
  }

  if (supabase && !capturedAt) {
    const { data: capRow } = await supabase
      .from("race_entries")
      .select("odds_captured_at")
      .eq("race_id", raceId)
      .not("odds_captured_at", "is", null)
      .order("odds_captured_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    capturedAt = capRow?.odds_captured_at ?? null;
  }

  return {
    oddsMap,
    capturedAt,
    snapshot,
    source: oddsMap.size > 0 ? "snapshot" : "live",
  };
}

export async function getOddsSnapshotHistory(
  raceId: string,
  limit = 20,
): Promise<Array<{ capturedAt: string; snapshots: OddsSnapshotItem[] }>> {
  const supabase = createServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("odds_snapshots")
    .select("horse_no, win_odds, captured_at")
    .eq("race_id", raceId)
    .order("captured_at", { ascending: false })
    .limit(limit * 20);

  if (!data?.length) return [];

  const grouped = new Map<string, OddsSnapshotItem[]>();
  for (const row of data) {
    const key = row.captured_at as string;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push({
      horseNo: row.horse_no,
      winOdds: Number(row.win_odds),
    });
  }

  return [...grouped.entries()]
    .slice(0, limit)
    .map(([capturedAt, snapshots]) => ({
      capturedAt,
      snapshots: snapshots.sort((a, b) => a.horseNo - b.horseNo),
    }));
}

export function detectOddsDrift(
  analysisOdds: OddsSnapshotItem[],
  finalOdds: Map<number, number>,
  thresholdPct = 0.2,
): Array<{ horseNo: number; analysisOdds: number; finalOdds: number; changePct: number }> {
  const drifts: Array<{
    horseNo: number;
    analysisOdds: number;
    finalOdds: number;
    changePct: number;
  }> = [];

  for (const item of analysisOdds) {
    const final = finalOdds.get(item.horseNo);
    if (!final || final <= 0 || item.winOdds <= 0) continue;
    const changePct = (final - item.winOdds) / item.winOdds;
    if (Math.abs(changePct) >= thresholdPct) {
      drifts.push({
        horseNo: item.horseNo,
        analysisOdds: item.winOdds,
        finalOdds: final,
        changePct,
      });
    }
  }

  return drifts.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
}

/** Compare latest vs previous odds snapshot; negative = odds dropped (steamed) */
export async function loadOddsMovement(
  raceId: string,
  config?: Partial<import("./v38-config").V38Config> | null,
): Promise<Map<number, number>> {
  const history = await getOddsSnapshotHistory(raceId, 40);
  if (history.length >= 3) {
    const { computeOddsVelocities } = await import("./steam-cluster");
    const names = new Map<number, string>();
    for (const snap of history[0]?.snapshots ?? []) {
      names.set(snap.horseNo, `#${snap.horseNo}`);
    }
    const velocities = computeOddsVelocities(history, names, config);
    const map = new Map<number, number>();
    for (const [horseNo, item] of velocities) {
      map.set(horseNo, item.velocityScore);
    }
    if (map.size > 0) return map;
  }

  const supabase = createServerClient();
  const map = new Map<number, number>();
  if (!supabase) return map;

  const { data: times } = await supabase
    .from("odds_snapshots")
    .select("captured_at")
    .eq("race_id", raceId)
    .order("captured_at", { ascending: false })
    .limit(2);

  if (!times || times.length < 2) return map;

  const [latest, prev] = times;
  const fetchAt = async (at: string) => {
    const { data } = await supabase
      .from("odds_snapshots")
      .select("horse_no, win_odds")
      .eq("race_id", raceId)
      .eq("captured_at", at);
    return new Map(
      (data ?? []).map((r) => [r.horse_no, Number(r.win_odds)]),
    );
  };

  const latestMap = await fetchAt(latest.captured_at);
  const prevMap = await fetchAt(prev.captured_at);

  for (const [horseNo, now] of latestMap) {
    const before = prevMap.get(horseNo);
    if (!before || before <= 0) continue;
    map.set(horseNo, (now - before) / before);
  }

  return map;
}

export async function loadOddsVelocityHistory(
  raceId: string,
): Promise<import("./steam-cluster").SnapshotHistoryPoint[]> {
  return getOddsSnapshotHistory(raceId, 40);
}
