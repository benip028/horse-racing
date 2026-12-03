import { fetchRacecardFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";

async function main() {
  const c = await fetchRacecardFromGraphql({
    raceDate: "2026/07/08",
    venue: "HV",
    raceNo: 5,
  });
  console.log("count", c?.entries.length);
  console.log(c?.entries.map((e) => `${e.horseNo} ${e.horseName}`).join("\n"));
}

main().catch(console.error);
