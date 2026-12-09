import { fetchRaceUnified } from "../src/lib/collectors/hkjc/fetch-race";
import { fetchRacecard } from "../src/lib/collectors/hkjc/racecard";
import { analyzeRacecard } from "../src/lib/analysis/analyze-race";

async function main() {
  const r = await fetchRaceUnified("2026/12/06", "ST", 2);
  const card = await fetchRacecard({
    raceDate: "2026/12/06",
    venue: "ST",
    raceNo: 2,
  });
  if (!r || !card) {
    console.log("NO_DATA");
    return;
  }

  const top4 = r.entries
    .filter((e) => e.placing && e.placing > 0)
    .sort((a, b) => (a.placing ?? 99) - (b.placing ?? 99))
    .slice(0, 4)
    .map((e) => e.horseNo);

  console.log("實際前四:", top4.join(","));
  console.log(
    "賽道",
    r.surface,
    "場地",
    r.going,
    "路程",
    r.distanceM,
    "班別",
    r.raceClass,
  );

  const result = await analyzeRacecard(card);
  const sorted = [...result.horseScores].sort(
    (a, b) => b.adjustedProbability - a.adjustedProbability,
  );

  console.log("\n場次情境:", result.raceContext?.tags?.join("；") ?? "-");
  console.log("爆冷倍率", result.raceContext?.upsetMultiplier);
  console.log("防冷權重", result.raceContext?.tierceUpsetWeight);

  console.log("\n模型前6:");
  for (const h of sorted.slice(0, 6)) {
    console.log(
      `#${h.horseNo}`,
      `P${(h.adjustedProbability * 100).toFixed(1)}%`,
      `賠${h.winOdds}`,
      h.grade,
    );
  }

  console.log("\n主推", result.tiercePrimary.combination);
  console.log("連贏", result.winPlaceStrategy.quinella.map((q) => q.display).join(", "));
  console.log("獨贏", result.winPlaceStrategy.win.horseNo);

  for (const n of [11, 6, 14, 12]) {
    const idx = sorted.findIndex((s) => s.horseNo === n);
    const h = sorted[idx];
    if (h) {
      console.log(
        `實際 #${n} → 模型第${idx + 1}位 P${(h.adjustedProbability * 100).toFixed(1)}% 賠${h.winOdds}`,
      );
    }
  }
}

main().catch(console.error);