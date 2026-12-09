import type { HkjcVenue } from "./parser";
import type { MeetingVenueCode } from "./meeting-venue";

const GRAPHQL_URL = "https://info.cld.hkjc.com/graphql/base/";

/** HKJC 白名單 GraphQL 查詢（與官網前端相同，不可精簡否則 WHITELIST_ERROR） */
const RACE_MEETINGS_QUERY = `
fragment raceFragment on Race {
  id
  no
  status
  raceName_en
  raceName_ch
  postTime
  country_en
  country_ch
  distance
  wageringFieldSize
  go_en
  go_ch
  ratingType
  raceTrack {
    description_en
    description_ch
  }
  raceCourse {
    description_en
    description_ch
    displayCode
  }
  claCode
  raceClass_en
  raceClass_ch
  judgeSigns {
    value_en
  }
}

fragment racingBlockFragment on RaceMeeting {
  jpEsts: pmPools(
    oddsTypes: [WIN, PLA, TCE, TRI, FF, QTT, DT, TT, SixUP]
    filters: ["jackpot", "estimatedDividend"]
  ) {
    leg {
      number
      races
    }
    oddsType
    jackpot
    estimatedDividend
    mergedPoolId
  }
  poolInvs: pmPools(
    oddsTypes: [WIN, PLA, QIN, QPL, CWA, CWB, CWC, IWN, FCT, TCE, TRI, FF, QTT, DBL, TBL, DT, TT, SixUP]
  ) {
    id
    leg {
      races
    }
  }
  penetrometerReadings(filters: ["first"]) {
    reading
    readingTime
  }
  hammerReadings(filters: ["first"]) {
    reading
    readingTime
  }
  changeHistories(filters: ["top3"]) {
    type
    time
    raceNo
    runnerNo
    horseName_ch
    horseName_en
    jockeyName_ch
    jockeyName_en
    scratchHorseName_ch
    scratchHorseName_en
    handicapWeight
    scrResvIndicator
  }
}

query raceMeetings($date: String, $venueCode: String) {
  timeOffset {
    rc
  }
  activeMeetings: raceMeetings {
    id
    venueCode
    date
    status
    races {
      no
      postTime
      status
      wageringFieldSize
    }
  }
  raceMeetings(date: $date, venueCode: $venueCode) {
    id
    status
    venueCode
    date
    totalNumberOfRace
    currentNumberOfRace
    dateOfWeek
    meetingType
    totalInvestment
    country {
      code
      namech
      nameen
      seq
    }
    races {
      ...raceFragment
      runners {
        id
        no
        standbyNo
        status
        name_ch
        name_en
        horse {
          id
          code
        }
        color
        barrierDrawNumber
        handicapWeight
        currentWeight
        currentRating
        internationalRating
        gearInfo
        racingColorFileName
        allowance
        trainerPreference
        last6run
        saddleClothNo
        trumpCard
        priority
        finalPosition
        deadHeat
        winOdds
        jockey {
          code
          name_en
          name_ch
        }
        trainer {
          code
          name_en
          name_ch
        }
      }
    }
    obSt: pmPools(oddsTypes: [WIN, PLA]) {
      leg {
        races
      }
      oddsType
      comingleStatus
    }
    poolInvs: pmPools(
      oddsTypes: [WIN, PLA, QIN, QPL, CWA, CWB, CWC, IWN, FCT, TCE, TRI, FF, QTT, DBL, TBL, DT, TT, SixUP]
    ) {
      id
      leg {
        number
        races
      }
      status
      sellStatus
      oddsType
      investment
      mergedPoolId
      lastUpdateTime
    }
    ...racingBlockFragment
    pmPools(oddsTypes: []) {
      id
    }
    jkcInstNo: foPools(oddsTypes: [JKC], filters: ["top"]) {
      instNo
    }
    tncInstNo: foPools(oddsTypes: [TNC], filters: ["top"]) {
      instNo
    }
  }
}`;

export interface GraphqlRunner {
  no: string;
  status: string;
  name_ch: string;
  name_en: string;
  horse: { id: string; code: string };
  barrierDrawNumber: string;
  handicapWeight: string;
  currentRating: string;
  last6run: string;
  priority: string | null;
  winOdds: string | null;
  jockey: { name_ch: string; name_en: string };
  trainer: { name_ch: string; name_en: string };
}

export interface GraphqlRace {
  no: number | string;
  status: string;
  postTime?: string | null;
  raceName_ch: string;
  raceName_en: string;
  distance: number;
  go_ch: string;
  go_en: string;
  raceTrack: { description_ch: string; description_en: string };
  raceCourse: { description_ch: string; displayCode: string };
  raceClass_ch: string;
  raceClass_en: string;
  runners: GraphqlRunner[];
}

export interface GraphqlMeeting {
  venueCode: string;
  date: string;
  status: string;
  totalNumberOfRace: number;
  country?: { code?: string; namech?: string; nameen?: string };
  races: GraphqlRace[];
}

interface GraphqlResponse {
  data?: {
    activeMeetings?: Array<{ venueCode: string; date: string; status: string }>;
    raceMeetings?: GraphqlMeeting[];
  };
  errors?: Array<{ message: string }>;
}

async function graphqlRequest(
  variables: { date?: string; venueCode?: string } = {},
): Promise<GraphqlResponse["data"]> {
  const response = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://racing.hkjc.com",
      Referer: "https://racing.hkjc.com/",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({
      query: RACE_MEETINGS_QUERY,
      variables,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`HKJC GraphQL failed: ${response.status}`);
  }

  const json = (await response.json()) as GraphqlResponse;
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }

  return json.data;
}

export async function fetchActiveMeetings(): Promise<
  Array<{ date: string; venueCode: MeetingVenueCode }>
> {
  const data = await graphqlRequest({});
  return (data?.activeMeetings ?? []).map((m) => ({
    date: m.date,
    venueCode: m.venueCode,
  }));
}

export async function fetchGraphqlMeeting(
  isoDate: string,
  venueCode: MeetingVenueCode,
): Promise<GraphqlMeeting | null> {
  const data = await graphqlRequest({ date: isoDate, venueCode });
  const meeting = data?.raceMeetings?.[0] ?? null;
  if (!meeting) return null;
  if (meeting.venueCode !== venueCode) return null;
  return meeting;
}

export async function raceExistsInMeeting(
  isoDate: string,
  venueCode: MeetingVenueCode,
  raceNo: number,
): Promise<boolean> {
  try {
    const meeting = await fetchGraphqlMeeting(isoDate, venueCode);
    if (!meeting) return true;
    if (raceNo > meeting.totalNumberOfRace) return false;
    return meeting.races.some(
      (r) => Number(r.no) === raceNo || r.no === String(raceNo),
    );
  } catch {
    return true;
  }
}

export async function fetchGraphqlRace(
  isoDate: string,
  venueCode: MeetingVenueCode,
  raceNo: number,
): Promise<{ meeting: GraphqlMeeting; race: GraphqlRace } | null> {
  let meeting = await fetchGraphqlMeeting(isoDate, venueCode);

  if (!meeting) {
    const active = await fetchActiveMeetings();
    const alt = active.find((m) => m.date === isoDate);
    if (alt && alt.venueCode !== venueCode) {
      meeting = await fetchGraphqlMeeting(isoDate, alt.venueCode);
    }
  }

  if (!meeting) return null;

  const race = meeting.races.find(
    (r) => Number(r.no) === raceNo || r.no === String(raceNo),
  );
  if (!race) return null;

  return { meeting, race };
}

export function activeRunners(runners: GraphqlRunner[]): GraphqlRunner[] {
  return runners.filter(
    (r) => r.status === "Declared" && Number(r.no) > 0 && Number(r.no) <= 14,
  );
}

export function venueCodeToName(code: HkjcVenue): string {
  return code === "HV" ? "Happy Valley" : "Sha Tin";
}

export function venueNameToCode(venue: string): HkjcVenue {
  if (venue === "Happy Valley" || venue === "HV") return "HV";
  return "ST";
}
