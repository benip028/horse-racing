import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { analyzeFromDatabaseRace } from "../src/lib/analysis/analyze-race";
import { scoreRace } from "../src/lib/analysis/v38-scorer";
import { buildTiercePicks } from "../src/lib/analysis/tierce";
import { loadDrawBias, loadJockeyStats } from "../src/lib/analysis/features";
import { computeRaceContext } from "../src/lib/analysis/race-context";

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

const LIVE_ODDS: Record<number, number> = {
  1: 21,
  2: 18,
  3: 5.7,
  4: 4.7,
  5: 32,
  6: 10,
  7: 39,
  8: 56,
  9: 3.3,
  10: 9.4,
  11: 15,
  12: 12,
};

async function main() {
  const result = await analyzeFromDatabaseRace(RACE_ID, null, {
    refreshOdds: false,
  });
  if (!result) {
    console.log("null");
    return;
  }

  console.log("=== WITHOUT ODDS (current bug) ===");
  console.log(result.tiercePrimary.combination);

  const jockeyStats = await loadJockeyStats(
    result.horseScores.map((s) => s.jockey),
  );
  const drawBias = await loadDrawBias("HV", 1200);

  const horses = result.horseScores.map((s) => ({
    horseNo: s.horseNo,
    horseName: s.horseName,
    brandNo: "",
    draw: s.draw,
    jockey: s.jockey,
    trainer: s.trainer,
    winOdds: LIVE_ODDS[s.horseNo] ?? null,
    actualWeight: 0,
    rating: null,
    last6Runs: [] as number[],
    daysSinceLastRun: null,
    priority: null,
    jockeyTrainerTop3Rate: null,
    sameCourseTop3Rate: null,
    oddsMovementPct: null,
  }));

  const input = {
    raceKey: "",
    raceDate: "2026-07-08",
    venue: "HV",
    raceNo: 5,
    distanceM: 1200,
    going: "",
    surface: "turf" as const,
    course: "",
    fieldSize: horses.length,
    horses,
    raceClass: "",
  };

  const raceContext = computeRaceContext(
    {
      raceClass: "",
      course: "",
      distanceM: 1200,
      venue: "HV",
      going: "",
      surface: "turf",
      horses,
    },
    jockeyStats,
  );

  const scored = scoreRace(input, jockeyStats, drawBias, null, { raceContext });
  const tierce = buildTiercePicks(scored, {
    upsetMultiplier: raceContext.upsetMultiplier,
    tierceUpsetWeight: raceContext.tierceUpsetWeight,
  });

  console.log("\n=== WITH LIVE ODDS (HKJC 8:28pm) ===");
  console.log("primary:", tierce.primary.combination);
  console.log("reason:", tierce.primary.reason);
  console.log("trio:", tierce.trioPick);
  console.log("\nTOP 8:");
  for (const s of scored.slice(0, 8)) {
    console.log(
      `#${s.horseNo} ${s.horseName} grade=${s.grade} prob=${s.adjustedProbability.toFixed(4)} odds=${s.winOdds}`,
    );
  }
}

main().catch(console.error);
