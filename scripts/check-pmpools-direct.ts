import { fetchWinOddsFromPmPools } from "../src/lib/collectors/hkjc/graphql-racecard";

async function main() {
  const odds = await fetchWinOddsFromPmPools({
    raceDate: "2026/07/08",
    venue: "HV",
    raceNo: 5,
  });
  console.log("pmPools count", odds.size);
  for (const [no, o] of [...odds.entries()].sort((a, b) => a[0] - b[0])) {
    console.log("#" + no, o);
  }
}

main().catch(console.error);
