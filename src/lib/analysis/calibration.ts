import type { CalibrationReport, ProbabilityGrade } from "@/types/analysis";

export type { CalibrationReport, CalibrationBucket } from "@/types/analysis";

export function buildCalibrationReport(
  samples: Array<{
    grade: ProbabilityGrade;
    predictedProb: number;
    actualPlacing: number | null;
  }>,
): CalibrationReport {
  const grades: ProbabilityGrade[] = ["A", "B", "C", "D"];
  const buckets: CalibrationReport["buckets"] = [];

  for (const grade of grades) {
    const group = samples.filter((s) => s.grade === grade);
    if (group.length === 0) {
      buckets.push({
        grade,
        predictedAvgProb: 0,
        actualTop4Rate: 0,
        actualWinRate: 0,
        sampleSize: 0,
        calibrationError: 0,
      });
      continue;
    }
    const predictedAvgProb =
      group.reduce((a, s) => a + s.predictedProb, 0) / group.length;
    const top4 = group.filter((s) => s.actualPlacing && s.actualPlacing <= 4);
    const wins = group.filter((s) => s.actualPlacing === 1);
    const actualTop4Rate = top4.length / group.length;
    const actualWinRate = wins.length / group.length;
    buckets.push({
      grade,
      predictedAvgProb,
      actualTop4Rate,
      actualWinRate,
      sampleSize: group.length,
      calibrationError: predictedAvgProb - actualTop4Rate,
    });
  }

  const withResult = samples.filter((s) => s.actualPlacing != null);
  const overallTop4Rate =
    withResult.length > 0
      ? withResult.filter((s) => s.actualPlacing! <= 4).length / withResult.length
      : 0;
  const overallPredictedTop4 =
    withResult.length > 0
      ? withResult.reduce((a, s) => a + s.predictedProb, 0) / withResult.length
      : 0;

  const worst = [...buckets]
    .filter((b) => b.sampleSize >= 5)
    .sort((a, b) => Math.abs(b.calibrationError) - Math.abs(a.calibrationError))[0];

  let recommendation = "樣本不足，請累積更多覆盤後再校準。";
  if (worst) {
    if (worst.calibrationError > 0.08) {
      recommendation = `${worst.grade}級預測偏高（高估 ${Math.round(worst.calibrationError * 100)}%），建議提高 grade${worst.grade} 門檻或降低相關加成。`;
    } else if (worst.calibrationError < -0.08) {
      recommendation = `${worst.grade}級預測偏低（低估 ${Math.round(Math.abs(worst.calibrationError) * 100)}%），建議降低 grade${worst.grade} 門檻。`;
    } else {
      recommendation = "各級別校准誤差在可接受範圍，維持現有參數並繼續累積樣本。";
    }
  }

  return {
    buckets,
    overallTop4Rate,
    overallPredictedTop4,
    sampleRaces: new Set(samples.map((_, i) => i)).size,
    recommendation,
  };
}
