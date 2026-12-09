import { Suspense } from "react";
import FootballReviewPanel from "@/components/football/FootballReviewPanel";

export default function FootballReviewPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">足球賽後覆盤</h1>
        <p className="mt-1 text-sm text-zinc-500">
          比對賽前分析推介與實際賽果（主客和、波膽、大細）
        </p>
      </div>
      <section className="rounded-xl border border-violet-200 bg-violet-50/30 p-4 sm:p-6">
        <Suspense
          fallback={
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-500">
              載入覆盤面板中…
            </div>
          }
        >
          <FootballReviewPanel />
        </Suspense>
      </section>
    </>
  );
}