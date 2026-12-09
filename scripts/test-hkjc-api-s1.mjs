import { HKJCClient } from "hkjc-api";
import { horseQuery, horseOddsQuery } from "hkjc-api/dist/query/horseRacingQuery.js";

const client = new HKJCClient();

async function tryQuery(name, query, variables) {
  try {
    const data = await client.request(query, variables);
    const m = data?.raceMeetings?.[0];
    console.log(name, "ok", m?.venueCode, m?.races?.length ?? m?.pmPools?.length);
    return true;
  } catch (e) {
    console.log(name, e.message?.slice(0, 80));
    return false;
  }
}

await tryQuery("horseQuery ST", horseQuery, {
  date: "2026-12-06",
  venueCode: "ST",
});
await tryQuery("horseQuery S1", horseQuery, {
  date: "2026-12-06",
  venueCode: "S1",
});
await tryQuery("odds S1", horseOddsQuery, {
  date: "2026-12-06",
  venueCode: "S1",
  raceNo: 1,
  oddsTypes: ["WIN"],
});