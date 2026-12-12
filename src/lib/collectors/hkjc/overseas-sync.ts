import type { CanonicalRace } from "@/types/racing";
import { fetchActiveMeetings, fetchGraphqlMeeting } from "./graphql";
import { isOverseasVenueCode } from "./meeting-venue";
import {
  fetchOverseasMeetingFromPools,
  type OverseasMeetingPreset,
} from "./overseas-pools";
import {
  graphqlMeetingRaceToCard,
  overseasCardToCanonical,
  winOddsFromGraphqlRace,
} from "./overseas-racecard";

export interface OverseasSyncOptions {
  /** YYYY-MM-DD，預設香港今日 */
  raceDate?: string;
  /** 只同步指定 venueCode（如 S1）；省略則同步當日所有海外會場 */
  venueCodes?: string[];
  /** Phase A：完整排位失敗時，pmPools 中繼資料覆寫 */
  meetingPreset?: Partial<OverseasMeetingPreset>;
  onProgress?: (msg: string) => void;
}

export interface OverseasSyncResult {
  /** 寫入 DB 的 market 代碼（現階段海外轉播統一用 JP bucket） */
  market: "JP";
  races: CanonicalRace[];
  errors: string[];
  venueCodesSynced: string[];
}

function hkTodayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
}

export async function runOverseasSync(
  options: OverseasSyncOptions = {},
): Promise<OverseasSyncResult> {
  const isoDate = options.raceDate ?? hkTodayIso();
  const errors: string[] = [];
  const races: CanonicalRace[] = [];
  const venueCodesSynced: string[] = [];
  const progress = options.onProgress ?? (() => {});

  let targets: Array<{ date: string; venueCode: string }> = [];

  if (options.venueCodes?.length) {
    targets = options.venueCodes.map((venueCode) => ({ date: isoDate, venueCode }));
  } else {
    const active = await fetchActiveMeetings();
    targets = active
      .filter((m) => m.date === isoDate && isOverseasVenueCode(m.venueCode))
      .map((m) => ({ date: m.date, venueCode: m.venueCode }));
    if (targets.length === 0) {
      errors.push(
        `香港曆 ${isoDate}：馬會未列出海外轉播會場（可能今日無轉播或排位尚未公佈）`,
      );
    }
  }

  for (const t of targets) {
    try {
      progress(`海外 ${t.venueCode} · ${t.date}`);
      let meeting = null;
      try {
        meeting = await fetchGraphqlMeeting(t.date, t.venueCode);
      } catch (gqlErr) {
        const msg = gqlErr instanceof Error ? gqlErr.message : String(gqlErr);
        if (msg.includes("WHITELIST")) {
          progress(
            `${t.venueCode} 完整 GraphQL 受限，改用 pmPools 獨贏（Phase A）`,
          );
          meeting = await fetchOverseasMeetingFromPools(
            t.date,
            t.venueCode,
            options.meetingPreset,
          );
        } else {
          throw gqlErr;
        }
      }
      if (!meeting) {
        meeting = await fetchOverseasMeetingFromPools(
          t.date,
          t.venueCode,
          options.meetingPreset,
        );
      }
      if (!meeting) {
        errors.push(`${t.venueCode} ${t.date}: 無會議資料`);
        continue;
      }
      for (const race of meeting.races) {
        const card = graphqlMeetingRaceToCard(meeting, race, isoDate);
        const odds = winOddsFromGraphqlRace(race);
        races.push(overseasCardToCanonical(card, odds));
      }
      progress(
        `已解析 ${meeting.venueCode} ${meeting.country?.namech ?? ""} ${meeting.races.length} 場`,
      );
      if (!venueCodesSynced.includes(t.venueCode)) {
        venueCodesSynced.push(t.venueCode);
      }
    } catch (e) {
      errors.push(
        `${t.venueCode}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  return { market: "JP", races, errors, venueCodesSynced };
}