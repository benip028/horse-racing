import FootballAnalyzePanel from "@/components/football/FootballAnalyzePanel";

export default function FootballAnalyzePage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">足球專業分析</h1>
        <p className="mt-1 text-sm text-zinc-500">
          賽前分析 → 完場更新賽果 → 覆盤 → 表現報告批次調參（與賽馬流程對齊）
        </p>
      </div>
      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <FootballAnalyzePanel />
      </section>
    </>
  );
}