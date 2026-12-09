import AnalyzeSection from "@/components/AnalyzeSection";

export default function RacingAnalyzePage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">V3.8 專業分析</h1>
        <p className="mt-1 text-sm text-zinc-500">
          賽前：全面分析 → 四連環雙膽。賽後：更新賽果 → 覆盤本場 → 參數調整（快捷套用）。次要玩法已收合在「進階」。
        </p>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mt-2">
          <AnalyzeSection />
        </div>
      </section>
    </>
  );
}