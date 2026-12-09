import { fetchRaceUnified } from "../src/lib/collectors/hkjc/fetch-race";

async function main() {
  const r = await fetchRaceUnified("2026/12/06", "ST", 1);
  if (!r) {
    console.log("NO_RACE");
    return;
  }
  const placed = r.entries
    .filter((e) => e.placing != null && e.placing > 0)
    .sort((a, b) => (a.placing ?? 99) - (b.placing ?? 99));
  console.log("date", r.raceDate, "R", r.raceNo, "entries", r.entries.length);
  console.log(
    "placings",
    placed.map((e) => `${e.placing}:${e.horseNo}`).join(" "),
  );
  console.log(
    "top4_nums",
    placed
      .slice(0, 4)
      .map((e) => e.horseNo)
      .join(","),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});