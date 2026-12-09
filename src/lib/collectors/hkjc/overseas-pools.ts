import { horseOddsQuery } from "hkjc-api/dist/query/horseRacingQuery.js";
import type { GraphqlMeeting, GraphqlRace } from "./graphql";
import type { MeetingVenueCode } from "./meeting-venue";

const GRAPHQL_URL = "https://info.cld.hkjc.com/graphql/base/";

export interface OverseasMeetingPreset {
  venueLabel: string;
  countryName: string;
  countryCode: string;
  raceName: string;
  raceClass: string;
  distanceM: number;
  going: string;
  course: string;
  surfaceTrack: string;
  /** 預期場次數；實際以賠率池偵測為準 */
  maxRaceNo?: number;
}

/** bet.hkjc S1 日本冠軍盃等（Phase A 中繼資料；賠率來自 pmPools） */
export const OVERSEAS_PRESETS: Record<string, OverseasMeetingPreset> = {
  S1: {
    venueLabel: "日本 · 中京",
    countryName: "日本",
    countryCode: "JP",
    raceName: "日本冠軍盃",
    raceClass: "國際一級賽",
    distanceM: 1800,
    going: "濕快地",
    course: "中京",
    surfaceTrack: "泥地",
    maxRaceNo: 3,
  },
};

type OddsNode = {
  combString: string;
  oddsValue: string | number;
};

async function requestHorseOdds(
  isoDate: string,
  venueCode: MeetingVenueCode,
  raceNo: number,
): Promise<OddsNode[]> {
  const response = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://bet.hkjc.com",
      Referer: "https://bet.hkjc.com/ch/racing/",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({
      query: horseOddsQuery,
      variables: {
        date: isoDate,
        venueCode,
        raceNo,
        oddsTypes: ["WIN"],
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`HKJC pmPools HTTP ${response.status}`);
  }

  const json = (await response.json()) as {
    errors?: Array<{ message: string }>;
    data?: {
      raceMeetings?: Array<{
        pmPools?: Array<{
          oddsType: string;
          oddsNodes?: OddsNode[];
        }>;
      }>;
    };
  };

  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }

  const pools = json.data?.raceMeetings?.[0]?.pmPools ?? [];
  const win = pools.find((p) => p.oddsType === "WIN");
  return win?.oddsNodes ?? [];
}

function parseHorseNo(combString: string): number {
  const n = Number(combString.replace(/^0+/, "") || combString);
  return Number.isFinite(n) ? n : 0;
}

/** 海外會場：用已白名單的 pmPools WIN 查詢組裝排位（馬會完整 raceMeetings 對 S1 常 WHITELIST_ERROR） */
export async function fetchOverseasMeetingFromPools(
  isoDate: string,
  venueCode: MeetingVenueCode,
  preset?: Partial<OverseasMeetingPreset>,
): Promise<GraphqlMeeting | null> {
  const base = OVERSEAS_PRESETS[venueCode] ?? {
    venueLabel: `海外 · ${venueCode}`,
    countryName: "海外",
    countryCode: "JP",
    raceName: "海外讓賽",
    raceClass: "",
    distanceM: 0,
    going: "",
    course: venueCode,
    surfaceTrack: "",
    maxRaceNo: 12,
  };
  const meta = { ...base, ...preset };
  const maxTry = meta.maxRaceNo ?? 12;
  const races: GraphqlRace[] = [];

  for (let raceNo = 1; raceNo <= maxTry; raceNo++) {
    let nodes: OddsNode[];
    try {
      nodes = await requestHorseOdds(isoDate, venueCode, raceNo);
    } catch (e) {
      if (raceNo === 1) throw e;
      break;
    }
    if (nodes.length === 0) break;

    const runners = nodes
      .map((node) => {
        const horseNo = parseHorseNo(node.combString);
        if (horseNo <= 0) return null;
        const val = Number(node.oddsValue);
        return {
          no: String(horseNo),
          status: "Declared",
          name_ch: `馬${horseNo}`,
          name_en: `Horse ${horseNo}`,
          horse: { id: "", code: "" },
          barrierDrawNumber: "0",
          handicapWeight: "0",
          currentRating: "",
          last6run: "",
          priority: null,
          winOdds: Number.isFinite(val) && val > 0 ? String(val) : null,
          jockey: { name_ch: "", name_en: "" },
          trainer: { name_ch: "", name_en: "" },
        };
      })
      .filter((r): r is NonNullable<typeof r> => r != null);

    if (runners.length === 0) break;

    races.push({
      no: raceNo,
      status: "Declared",
      raceName_ch: races.length === 0 ? meta.raceName : `${meta.raceName} R${raceNo}`,
      raceName_en: meta.raceName,
      distance: meta.distanceM || 0,
      go_ch: meta.going,
      go_en: meta.going,
      raceTrack: {
        description_ch: meta.surfaceTrack,
        description_en: meta.surfaceTrack.includes("泥") ? "Dirt" : meta.surfaceTrack,
      },
      raceCourse: {
        description_ch: meta.course,
        displayCode: meta.course,
      },
      raceClass_ch: meta.raceClass,
      raceClass_en: meta.raceClass,
      runners,
    });
  }

  if (races.length === 0) return null;

  return {
    venueCode,
    date: isoDate,
    status: "ACTIVE",
    totalNumberOfRace: races.length,
    country: { namech: meta.countryName, code: meta.countryCode },
    races,
  };
}