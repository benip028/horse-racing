import { horseOddsQuery } from "hkjc-api/dist/query/horseRacingQuery.js";

const tries = [
  {
    name: "meta-only",
    query: `query raceMeetings($date: String, $venueCode: String) {
      raceMeetings(date: $date, venueCode: $venueCode) {
        venueCode
        totalNumberOfRace
        country { namech }
      }
    }`,
    vars: { date: "2026-12-06", venueCode: "S1" },
  },
  {
    name: "active-only",
    query: `query raceMeetings {
      activeMeetings: raceMeetings { venueCode date status }
    }`,
    vars: {},
  },
];

for (const t of tries) {
  const r = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: t.query, variables: t.vars }),
  });
  const j = await r.json();
  console.log(t.name, j.errors?.[0]?.message ?? JSON.stringify(j.data).slice(0, 120));
}

// odds count per race
for (let raceNo = 1; raceNo <= 3; raceNo++) {
  const r = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: horseOddsQuery,
      variables: {
        date: "2026-12-06",
        venueCode: "S1",
        raceNo,
        oddsTypes: ["WIN"],
      },
    }),
  });
  const j = await r.json();
  const n = j.data?.raceMeetings?.[0]?.pmPools?.[0]?.oddsNodes?.length ?? 0;
  console.log("race", raceNo, "nodes", n, j.errors?.[0]?.message?.slice(0, 40) ?? "");
}