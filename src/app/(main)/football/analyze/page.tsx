import FootballAnalyzePanel from "@/components/football/FootballAnalyzePanel";

export default function FootballAnalyzePage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">足球專業分析</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Phase D xG／PPDA 代理與 HHA／HIL 走勢；C 模型融合；B／A 基本面與盤口（008–010）
        </p>
      </div>
      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <FootballAnalyzePanel />
      </section>
    </>
  );
}