import { fetchRacecardFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";
import { fetchWinOddsFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";

async function main() {
  const card = await fetchRacecardFromGraphql({
    raceDate: "2026/07/08",
    venue: "HV",
    raceNo: 5,
  });
  const odds = await fetchWinOddsFromGraphql({
    raceDate: "2026/07/08",
    venue: "HV",
    raceNo: 5,
  });
  console.log("GraphQL R5 entries", card?.entries.length);
  for (const e of card?.entries ?? []) {
    console.log("#" + e.horseNo, e.horseName, "odds", odds.get(e.horseNo), "draw", e.draw);
  }
}

main().catch(console.error);
