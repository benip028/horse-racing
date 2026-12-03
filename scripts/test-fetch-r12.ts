import { fetchRaceUnified } from "../src/lib/collectors/hkjc/fetch-race";

async function main() {
  const r = await fetchRaceUnified("2026/07/08", "HV", 12);
  console.log("entries", r?.entries.length);
  console.log(r?.entries.map((e) => `${e.horseNo} ${e.horse.name}`).join("\n"));
}

main().catch(console.error);
