import BacktestPanel from "@/components/BacktestPanel";

export default function RacingReportsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">表現報告</h1>
        <p className="mt-1 text-sm text-zinc-500">
          回測覆盤數據、概率校准、按場地/途程分組統計
        </p>
      </div>
      <BacktestPanel />
    </>
  );
}