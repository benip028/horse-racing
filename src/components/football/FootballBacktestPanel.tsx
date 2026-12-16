"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminSettingsLink } from "@/components/auth/AdminSettingsLink";
import { useMemberPlan } from "@/components/auth/useMemberPlan";
import {
  type FbTuningHint,
  type FootballBacktestSummary,
} from "@/lib/football/football-backtest";

type Report = FootballBacktestSummary & {
  tuningHints?: FbTuningHint[];
};

export default function FootballBacktestPanel() {
  const { isAdmin } = useMemberPlan();
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [batching, setBatching] = useState(false);
  const [tuning, setTuning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/football/reports/backtest");
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "載入失敗");
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "載入失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runBatchReview() {
    setBatching(true);
    setMessage(null);
    try {
      const res = await fetch("/api/football/reports/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "batch-review", limit: 40 }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "批次覆盤失敗");
      setMessage(
        `批次完成：覆盤 ${d.reviewed} 場，跳過無分析 ${d.skippedNoAnalysis} 場`,
      );
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "批次失敗");
    } finally {
      setBatching(false);
    }
  }

  async function applyAutoTune() {
    if (!data?.tuningHints?.length) return;
    setTuning(true);
    setMessage(null);
    try {
      const res = await fetch("/api/football/reports/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "auto-tune" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "調參失敗");
      setMessage(
        `已寫入全站足球參數（${d.applied ?? 0} 項建議），請至「參數調整」確認`,
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "調參失敗");
    } finally {
      setTuning(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        載入足球回測報告…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!data?.configured) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 未設定。請先設定資料庫並執行{" "}
        <code className="rounded bg-amber-100 px-1">008_football_schema.sql</code>
        、
        <code className="rounded bg-amber-100 px-1">009_football_odds_snapshots.sql</code>
      </div>
    );
  }

  if (data.totalReviews === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          尚無覆盤資料（已儲存分析 {data.totalAnalyses} 場）。請在「專業分析」執行分析，再按下方批次覆盤或到「賽後覆盤」逐場比對。
        </div>
        <button
          type="button"
          onClick={() => void runBatchReview()}
          disabled={batching || data.totalAnalyses === 0}
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {batching ? "批次覆盤中…" : "批次覆盤（已有分析的完賽場）"}
        </button>
        {message && <p className="text-sm text-zinc-600">{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void runBatchReview()}
          disabled={batching}
          className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium"
        >
          {batching ? "處理中…" : "批次覆盤"}
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium"
        >
          重新載入
        </button>
        {isAdmin && data.tuningHints && data.tuningHints.length > 0 && (
          <button
            type="button"
            onClick={() => void applyAutoTune()}
            disabled={tuning || data.totalReviews < 5}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {tuning ? "調參中…" : "套用回測調參（全站）"}
          </button>
        )}
        <AdminSettingsLink
          href="/football/settings"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-900"
        >
          足球參數 →
        </AdminSettingsLink>
      </div>

      {message && (
        <p className="text-sm text-emerald-800">{message}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          title="覆盤場次"
          value={String(data.totalReviews)}
          sub={`分析快照 ${data.totalAnalyses} 場`}
        />
        <Stat
          title="主客和命中"
          value={`${(data.hadHitRate * 100).toFixed(1)}%`}
          sub={`${data.hadHits}/${data.hadPicks} 次推介`}
        />
        <Stat
          title="波膽命中"
          value={`${(data.crsHitRate * 100).toFixed(1)}%`}
          sub={`${data.crsHits}/${data.crsPicks}`}
        />
        <Stat
          title="Poisson 首推"
          value={`${(data.crsModelHitRate * 100).toFixed(1)}%`}
          sub={`${data.crsModelHits}/${data.crsModelTotal}`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Stat
          title="大細命中"
          value={`${(data.hilHitRate * 100).toFixed(1)}%`}
          sub={`${data.hilHits}/${data.hilPicks}`}
        />
        <Stat
          title="單位投注 ROI（簡化）"
          value={`${(data.simulatedRoi * 100).toFixed(1)}%`}
          sub="每場 1 單位，僅計主客和是否命中（未計賠率）"
        />
      </div>

      {data.xgSummary.samples > 0 && (
        <section className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
          <h3 className="text-sm font-semibold text-teal-900">
            市場隱含 xG 摘要（Poisson λ 平均）
          </h3>
          <p className="mt-2 text-sm text-teal-800">
            樣本 {data.xgSummary.samples} 場 · λ主{" "}
            {data.xgSummary.avgLambdaHome.toFixed(2)} · λ客{" "}
            {data.xgSummary.avgLambdaAway.toFixed(2)} · 均總入球{" "}
            {data.xgSummary.avgMeanGoals.toFixed(2)}
          </p>
        </section>
      )}

      {data.tuningHints && data.tuningHints.length > 0 && (
        <section className="rounded-xl border border-violet-200 bg-violet-50/40 p-4">
          <h3 className="text-sm font-semibold text-violet-900">調參建議</h3>
          <ul className="mt-2 space-y-2 text-sm text-violet-950">
            {data.tuningHints.map((h) => (
              <li key={h.parameter}>
                <strong>{h.label}</strong>（{h.direction === "up" ? "↑" : "↓"}）—{" "}
                {h.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.recentReviews.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-3 text-left">日期</th>
                <th className="px-4 py-3 text-left">對賽</th>
                <th className="px-4 py-3 text-left">命中</th>
                <th className="px-4 py-3 text-left">摘要</th>
              </tr>
            </thead>
            <tbody>
              {data.recentReviews.map((r) => (
                <tr key={r.matchId} className="border-t border-zinc-100">
                  <td className="px-4 py-2">{r.matchDate ?? "—"}</td>
                  <td className="px-4 py-2">
                    {r.homeTeam} v {r.awayTeam}
                  </td>
                  <td className="px-4 py-2">
                    {(r.hitRate * 100).toFixed(0)}%
                  </td>
                  <td className="max-w-xs truncate px-4 py-2 text-zinc-600">
                    {r.summary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Stat({
  title,
  value,
  sub,
}: {
  title: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase text-zinc-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-zinc-900">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{sub}</p>
    </div>
  );
}