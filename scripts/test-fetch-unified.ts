import { fetchRaceUnified } from "../src/lib/collectors/hkjc/fetch-race";

async function test(label: string, date: string, venue: "HV" | "ST", raceNo: number) {
  const r = await fetchRaceUnified(date, venue, raceNo);
  console.log(
    label,
    r?.entries.length ?? 0,
    r?.entries.slice(0, 2).map((e) => e.horse.name).join(","),
  );
}

async function main() {
  await test("HV R6 upcoming", "2026/07/08", "HV", 6);
  await test("HV R12 invalid", "2026/07/08", "HV", 12);
  await test("HV R5 upcoming", "2026/07/08", "HV", 5);
  await test("past results", "2025/07/08", "ST", 5);
}

main().catch(console.error);
