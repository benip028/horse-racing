import FootballBacktestPanel from "@/components/football/FootballBacktestPanel";

export default function FootballReportsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">
          足球表現報告
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          覆盤命中率、Poisson 首推、市場隱含 xG 與參數調整建議（Phase 3）
        </p>
      </div>
      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <FootballBacktestPanel />
      </section>
    </>
  );
}