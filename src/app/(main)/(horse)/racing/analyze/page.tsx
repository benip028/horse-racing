import AnalyzeSection from "@/components/AnalyzeSection";

export default function RacingAnalyzePage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">V3.8 專業分析</h1>
        <p className="mt-1 text-sm text-zinc-500">
          選擇已收錄賽事，推算三重彩、四連環、獨贏、位置、連贏、位置Q；未完賽可開啟即時追蹤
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