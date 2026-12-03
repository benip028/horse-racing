import { fetchRacecardFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";

async function main() {
  for (const venue of ["HV", "ST"] as const) {
    for (let raceNo = 1; raceNo <= 9; raceNo++) {
      const c = await fetchRacecardFromGraphql({
        raceDate: "2026/07/08",
        venue,
        raceNo,
      });
      const names = c?.entries.map((e) => e.horseName).join(" ") ?? "";
      if (names.includes("朗日") || names.includes("JEDI")) {
        console.log(venue, "R" + raceNo, c?.entries.length, names);
      }
    }
  }
}

main().catch(console.error);
