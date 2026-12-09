import type { MeetingVenueCode } from "./meeting-venue";

const HORSE_ODDS_QUERY = `
query racing($date: String, $venueCode: String, $oddsTypes: [OddsType], $raceNo: Int) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    pmPools(oddsTypes: $oddsTypes, raceNo: $raceNo) {
      oddsType
      oddsNodes {
        combString
        oddsValue
      }
    }
  }
}`;

function parseComboHorses(comb: string): number[] {
  return comb
    .split(/[-,]/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

/** 連贏池：每匹馬的「資金熱度」≈ 涉及該馬的 1/odds 之和（愈高愈多人買 Q 組合） */
export async function fetchQinInvolvementHeat(params: {
  raceDate: string;
  venue: MeetingVenueCode;
  raceNo: number;
}): Promise<Map<number, number>> {
  const isoDate = params.raceDate.replace(/\//g, "-");
  const response = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://racing.hkjc.com",
      Referer: "https://racing.hkjc.com/",
    },
    body: JSON.stringify({
      query: HORSE_ODDS_QUERY,
      variables: {
        date: isoDate,
        venueCode: params.venue,
        raceNo: params.raceNo,
        oddsTypes: ["QIN"],
      },
    }),
    cache: "no-store",
  });

  const heat = new Map<number, number>();
  if (!response.ok) return heat;

  const json = (await response.json()) as {
    data?: {
      raceMeetings?: Array<{
        pmPools?: Array<{
          oddsType: string;
          oddsNodes?: Array<{ combString: string; oddsValue: string | number }>;
        }>;
      }>;
    };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) return heat;

  const qin = json.data?.raceMeetings?.[0]?.pmPools?.find(
    (p) => p.oddsType === "QIN",
  );
  for (const node of qin?.oddsNodes ?? []) {
    const odds = Number(node.oddsValue);
    if (!Number.isFinite(odds) || odds <= 0) continue;
    const weight = 1 / odds;
    for (const horseNo of parseComboHorses(node.combString)) {
      heat.set(horseNo, (heat.get(horseNo) ?? 0) + weight);
    }
  }
  return heat;
}