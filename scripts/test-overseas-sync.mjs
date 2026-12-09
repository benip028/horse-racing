import { runOverseasSync } from "../src/lib/collectors/hkjc/overseas-sync.ts";

const r = await runOverseasSync({
  raceDate: "2026-12-06",
  venueCodes: ["S1"],
});
console.log("races", r.races.length);
console.log("entries", r.races[0]?.entries?.length);
console.log("errors", r.errors);
console.log("sample", r.races[0]?.entries?.slice(0, 3).map((e) => [e.horseNo, e.winOdds, e.horse.name]));