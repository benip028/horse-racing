import type { CanonicalRace, SyncResult } from "@/types/racing";
import {
  buildHkjcUrl,
  fetchHkjcHtml,
  hasRaceData,
  parseAvailableDates,
  parseHkjcRacePage,
  type HkjcVenue,
} from "./parser";
import { fetchRaceUnified } from "./fetch-race";
import { fetchRacecard } from "./racecard";
import { fetchActiveMeetings, fetchGraphqlMeeting } from "./graphql";

const VENUES: HkjcVenue[] = ["ST", "HV"];
const MAX_RACES_PER_MEETING = 12;
const REQUEST_DELAY_MS = 2000;

export type HkjcSyncMode = "bootstrap" | "incremental" | "refresh-latest";

export interface HkjcCollectorOptions {
  mode?: HkjcSyncMode;
  daysBack?: number;
  delayMs?: number;
  maxDates?: number;
  /** ISO date YYYY-MM-DD — only fetch race days strictly after this */
  sinceDate?: string | null;
  /** ISO date YYYY-MM-DD — re-fetch this entire race day (RaceCard for upcoming) */
  refreshLatestDate?: string | null;
  /** ISO date — incremental 時一併重抓此賽馬日（更新排位） */
  alsoRefreshLatestDate?: string | null;
  onProgress?: (message: string) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hkjcDateToIso(date: string): string {
  return date.replace(/\//g, "-");
}

/** 香港賽馬日曆（Asia/Hong_Kong） */
export function getHkTodayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
}

/** 賽果頁或排位表任一有資料即視為該場地有賽事（臨場賽果頁可能仍空白） */
async function venueHasMeeting(
  hkjcDate: string,
  venue: HkjcVenue,
): Promise<boolean> {
  try {
    const url = buildHkjcUrl({ raceDate: hkjcDate, venue, raceNo: 1 });
    const html = await fetchHkjcHtml(url);
    if (hasRaceData(html)) return true;
  } catch {
    /* fallback racecard */
  }
  try {
    const card = await fetchRacecard({
      raceDate: hkjcDate,
      venue,
      raceNo: 1,
    });
    return (card?.entries.length ?? 0) > 0;
  } catch {
    return false;
  }
}

/** 馬會該曆日是否有本地賽事（ST 或 HV） */
export async function hasLocalMeetingOnIsoDate(
  isoDate: string,
): Promise<boolean> {
  const hkjcDate = isoDate.replace(/-/g, "/");
  for (const venue of VENUES) {
    if (await venueHasMeeting(hkjcDate, venue)) return true;
  }
  return false;
}

function getHkTodayHkjc(): string {
  return getHkTodayIso().replace(/-/g, "/");
}

const INCREMENTAL_PEEK_TTL_MS = 90_000;
let incrementalPeekCache: {
  since: string;
  hkToday: string;
  at: number;
  hasNew: boolean;
} | null = null;

export function clearIncrementalPeekCache(): void {
  incrementalPeekCache = null;
}

/** 馬會是否仍有晚於 sinceDate 的新賽馬日（僅查賽期，不抓排位；供首頁停用「增量」按鈕） */
export async function hasIncrementalNewDays(
  sinceDate: string,
  daysBack = 60,
): Promise<boolean> {
  const hkToday = getHkTodayIso();
  const now = Date.now();
  if (
    incrementalPeekCache &&
    incrementalPeekCache.since === sinceDate &&
    incrementalPeekCache.hkToday === hkToday &&
    now - incrementalPeekCache.at < INCREMENTAL_PEEK_TTL_MS
  ) {
    return incrementalPeekCache.hasNew;
  }

  const seedUrl = buildHkjcUrl({
    raceDate: "2025/01/01",
    venue: "ST",
    raceNo: 1,
  });
  const seedHtml = await fetchHkjcHtml(seedUrl);
  let dates = parseAvailableDates(seedHtml, daysBack, sinceDate);

  const hkTodayHkjc = getHkTodayHkjc();
  if (!dates.includes(hkTodayHkjc)) {
    dates.unshift(hkTodayHkjc);
  }

  dates = dates.filter((d) => hkjcDateToIso(d) > sinceDate);
  let hasNew = dates.length > 0;

  if (!hasNew && hkToday > sinceDate) {
    hasNew = await hasLocalMeetingOnIsoDate(hkToday);
  }

  incrementalPeekCache = { since: sinceDate, hkToday, at: now, hasNew };
  return hasNew;
}

async function discoverActiveVenues(
  options: {
    daysBack: number;
    maxDates?: number;
    sinceDate?: string | null;
    mode?: HkjcSyncMode;
    onProgress?: (message: string) => void;
  },
): Promise<Array<{ date: string; venue: HkjcVenue }>> {
  const { daysBack, maxDates, sinceDate, mode, onProgress } = options;

  const seedUrl = buildHkjcUrl({
    raceDate: "2025/01/01",
    venue: "ST",
    raceNo: 1,
  });

  onProgress?.("正在取得可用賽馬日期...");
  const seedHtml = await fetchHkjcHtml(seedUrl);
  let dates = parseAvailableDates(seedHtml, daysBack, sinceDate);

  const hkTodayHkjc = getHkTodayHkjc();
  if (!dates.includes(hkTodayHkjc)) {
    dates.unshift(hkTodayHkjc);
    onProgress?.(`已加入今日賽馬日 ${hkTodayHkjc}（若馬會有賽事會一併抓取）`);
  }

  if (sinceDate) {
    dates = dates.filter((d) => hkjcDateToIso(d) > sinceDate);
    if (dates.length === 0) {
      const hkToday = getHkTodayIso();
      if (hkToday > sinceDate) {
        onProgress?.(
          `馬會下拉未列出晚於 ${sinceDate} 的日期，改查今日 ${hkToday} GraphQL…`,
        );
        return discoverVenuesForDate(hkToday, onProgress);
      }
      onProgress?.(`資料庫已至 ${sinceDate}，無更新的賽馬日`);
      return [];
    }
    onProgress?.(
      `增量模式：將抓取 ${dates.length} 個新賽馬日（晚於 ${sinceDate}）`,
    );
  } else if (mode === "bootstrap") {
    onProgress?.(`初次匯入：將掃描過去 ${daysBack} 天內的 ${dates.length} 個賽馬日`);
  } else if (maxDates === 1) {
    dates = dates.slice(0, 1);
    onProgress?.("將抓取最新 1 個賽馬日");
  } else if (maxDates) {
    dates = dates.slice(0, maxDates);
    onProgress?.(
      `將掃描 ${dates.length} 個賽馬日（過去 ${daysBack} 天，限制 ${maxDates} 日）`,
    );
  } else {
    onProgress?.(`將掃描 ${dates.length} 個賽馬日（過去 ${daysBack} 天）`);
  }

  const activeVenues: Array<{ date: string; venue: HkjcVenue }> = [];
  const isFastScan = maxDates === 1 || sinceDate;

  for (const date of dates) {
    const foundForDate: Array<{ date: string; venue: HkjcVenue }> = [];
    for (const venue of VENUES) {
      await sleep(isFastScan ? 300 : 600);
      try {
        if (await venueHasMeeting(date, venue)) {
          foundForDate.push({ date, venue });
          onProgress?.(`發現賽馬日: ${date} ${venue}`);
        }
      } catch {
        // skip unavailable venue for this date
      }
    }
    if (foundForDate.length === 0) {
      const iso = hkjcDateToIso(date);
      onProgress?.(`${date} 賽果頁未開，改查 GraphQL／排位表…`);
      const fallback = await discoverVenuesForDate(iso, onProgress);
      foundForDate.push(...fallback);
    }
    for (const v of foundForDate) {
      if (
        !activeVenues.some((a) => a.date === v.date && a.venue === v.venue)
      ) {
        activeVenues.push(v);
      }
    }
  }

  return activeVenues;
}

async function discoverVenuesForDate(
  isoDate: string,
  onProgress?: (message: string) => void,
): Promise<Array<{ date: string; venue: HkjcVenue }>> {
  try {
    const active = await fetchActiveMeetings();
    const matches = active.filter(
      (m) => m.date === isoDate && (m.venueCode === "ST" || m.venueCode === "HV"),
    );
    if (matches.length > 0) {
      return matches.map((m) => {
        const hkjcDate = m.date.replace(/-/g, "/");
        const venue = m.venueCode as HkjcVenue;
        onProgress?.(`刷新賽馬日: ${hkjcDate} ${venue}`);
        return { date: hkjcDate, venue };
      });
    }
  } catch {
    /* fallback HTML */
  }

  const hkjcDate = isoDate.replace(/-/g, "/");
  const found: Array<{ date: string; venue: HkjcVenue }> = [];

  for (const venue of VENUES) {
    await sleep(300);
    try {
      if (await venueHasMeeting(hkjcDate, venue)) {
        found.push({ date: hkjcDate, venue });
        onProgress?.(`刷新賽馬日: ${hkjcDate} ${venue}`);
      }
    } catch {
      /* skip */
    }
  }

  return found;
}

async function fetchRace(
  date: string,
  venue: HkjcVenue,
  raceNo: number,
): Promise<CanonicalRace | null> {
  return fetchRaceUnified(date, venue, raceNo);
}

export async function collectHkjcRaces(
  options: HkjcCollectorOptions = {},
): Promise<{ races: CanonicalRace[]; errors: string[]; upToDate?: boolean }> {
  const {
    mode = "incremental",
    daysBack = 7,
    delayMs = REQUEST_DELAY_MS,
    maxDates,
    sinceDate,
    refreshLatestDate,
    alsoRefreshLatestDate,
    onProgress,
  } = options;

  const errors: string[] = [];
  const races: CanonicalRace[] = [];
  const seen = new Set<string>();

  let activeVenues: Array<{ date: string; venue: HkjcVenue }> = [];

  if (refreshLatestDate) {
    onProgress?.(`重新抓取賽馬日 ${refreshLatestDate}（含完整排位表）...`);
    activeVenues = await discoverVenuesForDate(refreshLatestDate, onProgress);
    if (activeVenues.length === 0) {
      onProgress?.(`賽馬日 ${refreshLatestDate} 在 HKJC 尚無可用資料`);
      return { races, errors, upToDate: true };
    }
  } else {
    activeVenues = await discoverActiveVenues({
      daysBack,
      maxDates,
      sinceDate,
      mode,
      onProgress,
    });

    if (alsoRefreshLatestDate) {
      const refreshIso = alsoRefreshLatestDate.slice(0, 10);
      const alreadyHasRefresh = activeVenues.some(
        (v) => hkjcDateToIso(v.date) === refreshIso,
      );
      if (alreadyHasRefresh) {
        onProgress?.(
          `賽馬日 ${alsoRefreshLatestDate} 已在本次增量清單，略過重複刷新`,
        );
      } else {
        onProgress?.(
          `今日賽馬日：刷新 ${alsoRefreshLatestDate} 排位表（僅在 DB 最新日=今日時）...`,
        );
      }
      const refreshVenues = alreadyHasRefresh
        ? []
        : await discoverVenuesForDate(alsoRefreshLatestDate, onProgress);
      for (const v of refreshVenues) {
        if (
          !activeVenues.some((a) => a.date === v.date && a.venue === v.venue)
        ) {
          activeVenues.push(v);
        }
      }
    }

    if (sinceDate) {
      const hkToday = getHkTodayIso();
      if (hkToday > sinceDate) {
        const hasToday = activeVenues.some(
          (v) => hkjcDateToIso(v.date) === hkToday,
        );
        if (!hasToday) {
          onProgress?.(
            `增量尚未包含今日 ${hkToday}，改以 GraphQL 補抓…`,
          );
          const todayVenues = await discoverVenuesForDate(hkToday, onProgress);
          for (const v of todayVenues) {
            if (
              !activeVenues.some(
                (a) => a.date === v.date && a.venue === v.venue,
              )
            ) {
              activeVenues.push(v);
            }
          }
        }
      }
    }
  }

  if (activeVenues.length === 0) {
    return { races, errors, upToDate: Boolean(sinceDate && !refreshLatestDate) };
  }

  onProgress?.(`開始抓取 ${activeVenues.length} 個賽馬日的賽事...`);

  let processed = 0;
  const isBootstrap = mode === "bootstrap";

  for (const { date, venue } of activeVenues) {
    const isoDate = date.replace(/\//g, "-");
    let maxRaces = MAX_RACES_PER_MEETING;
    try {
      const meeting = await fetchGraphqlMeeting(isoDate, venue);
      if (meeting?.totalNumberOfRace) {
        maxRaces = meeting.totalNumberOfRace;
      }
    } catch {
      /* use default max */
    }

    for (let raceNo = 1; raceNo <= maxRaces; raceNo++) {
      const key = `${date}_${venue}_${raceNo}`;
      if (seen.has(key)) continue;

      try {
        const race = await fetchRace(date, venue, raceNo);
        if (!race) break;

        seen.add(key);
        races.push(race);
        processed++;
        onProgress?.(
          `[${processed}] ${race.raceDate} ${race.venue} R${race.raceNo} - ${race.entries.length} 匹`,
        );
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`${key}: ${msg}`);
        if (raceNo === 1) break;
      }

      await sleep(isBootstrap ? delayMs : Math.min(delayMs, 1500));
    }
  }

  return { races, errors };
}

export async function runHkjcSync(
  options: HkjcCollectorOptions = {},
): Promise<
  SyncResult & {
    races: CanonicalRace[];
    syncMode: HkjcSyncMode;
    upToDate?: boolean;
    message?: string;
  }
> {
  const start = Date.now();
  const syncMode = options.mode ?? "incremental";
  const { races, errors, upToDate } = await collectHkjcRaces(options);

  let message: string | undefined;
  if (upToDate && races.length === 0) {
    message =
      syncMode === "incremental"
        ? "無新賽馬日，已略過重複抓取"
        : "資料庫已是最新，無需更新";
  } else if (syncMode === "bootstrap") {
    message = `初次匯入完成，共 ${races.length} 場`;
  } else if (syncMode === "refresh-latest") {
    message = `本賽馬日刷新完成，共 ${races.length} 場（排位表）`;
  } else {
    message = `增量更新完成，寫入 ${races.length} 場（僅新賽馬日或今日排位）`;
  }

  return {
    market: "HK",
    status:
      errors.length > 0 && races.length === 0 && !upToDate ? "failed" : "success",
    racesProcessed: races.length,
    entriesProcessed: races.reduce((sum, r) => sum + r.entries.length, 0),
    errors,
    durationMs: Date.now() - start,
    races,
    syncMode,
    upToDate,
    message,
  };
}
