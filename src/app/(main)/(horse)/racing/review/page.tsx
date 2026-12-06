import PostRaceReviewSection from "@/components/PostRaceReviewSection";

export default function RacingReviewPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">賽馬賽後覆盤</h1>
        <p className="mt-1 text-sm text-zinc-500">
          對比賽前預測與實際賽果，檢視命中率並取得 V3.8 權重調整建議
        </p>
      </div>

      <section className="rounded-xl border border-violet-200 bg-violet-50/30 p-4 sm:p-6">
        <PostRaceReviewSection />
      </section>
    </>
  );
}