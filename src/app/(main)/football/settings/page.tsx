import FootballSettingsPanel from "@/components/football/FootballSettingsPanel";

export default function FootballSettingsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">足球參數調整</h1>
        <p className="mt-1 text-sm text-zinc-500">
          與賽馬 V3.8 分開儲存；調整後即套用於足球分析頁
        </p>
      </div>
      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <FootballSettingsPanel />
      </section>
    </>
  );
}