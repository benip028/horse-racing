import { fetchRacecard } from "../src/lib/collectors/hkjc/racecard";
import { analyzeRacecard } from "../src/lib/analysis/analyze-race";

async function main() {
  const card = await fetchRacecard({
    raceDate: "2026/12/06",
    venue: "ST",
    raceNo: 1,
  });
  if (!card) {
    console.log("NO_CARD");
    return;
  }

  const result = await analyzeRacecard(card);
  const sorted = [...result.horseScores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );

  console.log("=== R1 ST 2026-12-06 模型排序（前6）===");
  for (const h of sorted.slice(0, 6)) {
    console.log(
      `#${h.horseNo} ${h.horseName}`,
      `檔${h.draw}`,
      `賠${h.winOdds ?? "?"}`,
      `級${h.grade}`,
      `P${(h.adjustedProbability * 100).toFixed(1)}%`,
      h.runningStyle,
      h.factors.oddsSteam > 1 ? "被買↑" : "",
    );
  }

  console.log("\n三重彩主推:", result.tiercePrimary.combination);
  console.log("理由:", result.tiercePrimary.reason);
  console.log("單T:", result.trioPick);
  console.log(
    "獨贏:",
    result.winPlaceStrategy.win.horseNo,
    result.winPlaceStrategy.win.reason,
  );
  console.log(
    "連贏:",
    result.winPlaceStrategy.quinella.map((q) => q.display).join(" | "),
  );
  for (const q of result.winPlaceStrategy.quinella) {
    console.log(" ", q.reason);
  }

  console.log("\n實際頭四名: 8,10,5,9");
  for (const n of [8, 10, 5, 9, 1, 7]) {
    const h = sorted.find((s) => s.horseNo === n);
    if (h) {
      console.log(
        `#${n} 排序第${sorted.findIndex((s) => s.horseNo === n) + 1}位`,
        `P${(h.adjustedProbability * 100).toFixed(1)}%`,
        `檔${h.draw}`,
        `賠${h.winOdds}`,
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});