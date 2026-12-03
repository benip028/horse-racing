import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { analyzeFromDatabaseRace } from "../src/lib/analysis/analyze-race";
import { scoreRace } from "../src/lib/analysis/v38-scorer";
import { buildTiercePicks } from "../src/lib/analysis/tierce";
import { loadDrawBias, loadJockeyStats } from "../src/lib/analysis/features";

function loadEnv() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const RACE_ID = "f3356ec1-6392-4e1b-83a0-3fb3f021316d";

async function main() {
  const result = await analyzeFromDatabaseRace(RACE_ID, null, {
    refreshOdds: true,
  });
  if (!result) {
    console.log("analyze returned null");
    return;
  }
  console.log("=== ANALYZE RESULT ===");
  console.log("primary:", result.tiercePrimary.combination);
  console.log("reason:", result.tiercePrimary.reason);
  console.log("trio:", result.trioPick);
  console.log("oddsSource:", result.oddsSource, "captured:", result.oddsCapturedAt);
  console.log("oddsSnapshot:", result.oddsSnapshot?.slice(0, 5), "... total", result.oddsSnapshot?.length);

  console.log("\n=== TOP 12 SCORES ===");
  for (const s of result.horseScores.slice(0, 12)) {
    console.log(
      `#${s.horseNo} ${s.horseName} grade=${s.grade} prob=${s.adjustedProbability.toFixed(4)} odds=${s.winOdds ?? "null"} draw=${s.draw}`,
    );
  }

  const h10 = result.horseScores.find((s) => s.horseNo === 10);
  const h1 = result.horseScores.find((s) => s.horseNo === 1);
  const h11 = result.horseScores.find((s) => s.horseNo === 11);
  console.log("\n=== TARGET HORSES ===");
  for (const h of [h10, h1, h11]) {
    if (!h) continue;
    console.log(JSON.stringify(h, null, 2));
  }

  // Simulate with 9.3 odds on #10 and typical field odds
  const jockeyStats = await loadJockeyStats(result.horseScores.map((s) => s.jockey));
  const drawBias = await loadDrawBias("HV", 1200);
  const patchedHorses = result.horseScores.map((s) => ({
    horseNo: s.horseNo,
    horseName: s.horseName,
    brandNo: "",
    draw: s.draw,
    jockey: s.jockey,
    trainer: s.trainer,
    winOdds: s.horseNo === 10 ? 9.3 : s.winOdds,
    actualWeight: 0,
    rating: null,
    last6Runs: [] as number[],
    daysSinceLastRun: null,
    priority: null,
  }));
  const rescored = scoreRace(
    {
      raceKey: "",
      raceDate: "2026-07-08",
      venue: "HV",
      raceNo: 5,
      distanceM: 1200,
      going: "",
      surface: "turf",
      course: "",
      fieldSize: patchedHorses.length,
      horses: patchedHorses,
      raceClass: "",
    },
    jockeyStats,
    drawBias,
  );
  const tierce = buildTiercePicks(rescored);
  console.log("\n=== SIMULATE #10 odds=9.3 (others unchanged) ===");
  console.log("primary:", tierce.primary.combination);
  console.log("reason:", tierce.primary.reason);
  for (const s of rescored.slice(0, 8)) {
    console.log(
      `#${s.horseNo} ${s.horseName} grade=${s.grade} prob=${s.adjustedProbability.toFixed(4)} odds=${s.winOdds ?? "null"}`,
    );
  }
}

main().catch(console.error);
