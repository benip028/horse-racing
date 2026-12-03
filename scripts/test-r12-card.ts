import { fetchRacecard } from "../src/lib/collectors/hkjc/racecard";
import { fetchRacecardFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";

async function main() {
  const params = { raceDate: "2026/07/08", venue: "HV" as const, raceNo: 12 };
  const gql = await fetchRacecardFromGraphql(params);
  console.log("gql", gql?.entries.length, gql?.entries[0]?.horseName);

  const card = await fetchRacecard(params);
  console.log("card", card?.entries.length, card?.entries[0]?.horseName);
}

main().catch(console.error);
