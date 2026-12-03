import FootballMatchesPanel from "@/components/FootballMatchesPanel";

export default function FootballPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">足球資料</h1>
        <p className="mt-1 text-sm text-zinc-500">
          香港賽馬會足球賽程、賽果與即時賠率；專業分析請切換上方「專業分析」
        </p>
      </div>

      <section className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 sm:p-6">
        <FootballMatchesPanel />
      </section>
    </>
  );
}