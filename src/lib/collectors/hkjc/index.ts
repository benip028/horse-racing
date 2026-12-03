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

function getHkTodayHkjc(): string {
  return getHkTodayIso().replace(/-/g, "/");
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
  let dates = parseAvailableDates(seedHtml, daysBack);

  const hkTodayHkjc = getHkTodayHkjc();
  if (!dates.includes(hkTodayHkjc)) {
    dates.unshift(hkTodayHkjc);
    onProgress?.(`已加入今日賽馬日 ${hkTodayHkjc}（若馬會有賽事會一併抓取）`);
  }

  if (sinceDate) {
    dates = dates.filter((d) => hkjcDateToIso(d) > sinceDate);
    if (dates.length === 0) {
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
    for (const venue of VENUES) {
      const url = buildHkjcUrl({ raceDate: date, venue, raceNo: 1 });
      await sleep(isFastScan ? 300 : 600);

      try {
        const html = await fetchHkjcHtml(url);
        if (hasRaceData(html)) {
          activeVenues.push({ date, venue });
          onProgress?.(`發現賽馬日: ${date} ${venue}`);
        }
      } catch {
        // skip unavailable venue for this date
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
    const matches = active.filter((m) => m.date === isoDate);
    if (matches.length > 0) {
      return matches.map((m) => {
        const hkjcDate = m.date.replace(/-/g, "/");
        onProgress?.(`刷新賽馬日: ${hkjcDate} ${m.venueCode}`);
        return { date: hkjcDate, venue: m.venueCode };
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
      const url = buildHkjcUrl({ raceDate: hkjcDate, venue, raceNo: 1 });
      const html = await fetchHkjcHtml(url);
      if (hasRaceData(html)) {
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
      onProgress?.(`一併刷新賽馬日 ${alsoRefreshLatestDate} 排位表...`);
      const refreshVenues = await discoverVenuesForDate(
        alsoRefreshLatestDate,
        onProgress,
      );
      for (const v of refreshVenues) {
        if (
          !activeVenues.some((a) => a.date === v.date && a.venue === v.venue)
        ) {
          activeVenues.push(v);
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
    message = "資料庫已是最新，無需更新";
  } else if (syncMode === "bootstrap") {
    message = `初次匯入完成，共 ${races.length} 場`;
  } else if (syncMode === "refresh-latest") {
    message = `本賽馬日刷新完成，共 ${races.length} 場（排位表）`;
  } else {
    message = `增量更新完成，新增 ${races.length} 場`;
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
