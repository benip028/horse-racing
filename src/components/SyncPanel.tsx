"use client";

import { useEffect, useState } from "react";

interface SyncResponse {
  market: string;
  status: string;
  syncMode?: "bootstrap" | "incremental" | "refresh-latest";
  upToDate?: boolean;
  message?: string;
  racesProcessed: number;
  entriesProcessed: number;
  savedToDatabase: number;
  supabaseConfigured: boolean;
  errors: string[];
  durationMs: number;
}

interface BackfillResponse {
  status: string;
  message: string;
  totalRaces: number;
  updatedRaces: number;
  skippedRaces: number;
  failedRaces: number;
  removedRaces: number;
  durationMs: number;
  errors: string[];
}

interface DashboardStats {
  configured: boolean;
  totalRaces: number;
  totalEntries: number;
  latestRaceDate: string | null;
  recentRaces: Array<{
    id: string;
    market: string;
    race_date: string;
    venue: string;
    race_no: number;
    race_class: string | null;
    distance_m: number | null;
    going: string | null;
  }>;
  lastSync: {
    status: string;
    records_count: number;
    started_at: string;
    completed_at: string | null;
  } | null;
}

const BOOTSTRAP_DONE_KEY = "hkjc_bootstrap_done";
const BOOTSTRAP_MIN_RACES = 120;

export default function SyncPanel() {
  const [loading, setLoading] = useState<
    "bootstrap" | "incremental" | "refresh-latest" | "backfill-names" | null
  >(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<SyncResponse | null>(null);
  const [backfillResult, setBackfillResult] = useState<BackfillResponse | null>(
    null,
  );
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapDone, setBootstrapDone] = useState(false);

  function markBootstrapDone() {
    localStorage.setItem(BOOTSTRAP_DONE_KEY, "1");
    setBootstrapDone(true);
  }

  async function refreshStats() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch("/api/stats", { signal: controller.signal });
      const data = await res.json();
      setStats(data);
      if (data.totalRaces >= BOOTSTRAP_MIN_RACES) {
        markBootstrapDone();
      }
    } catch {
      /* 頁面已有伺服器端統計；勿阻塞 UI */
    } finally {
      window.clearTimeout(timeout);
    }
  }

  useEffect(() => {
    setBootstrapDone(localStorage.getItem(BOOTSTRAP_DONE_KEY) === "1");
    refreshStats();
  }, []);

  async function handleBackfillNames() {
    setLoading("backfill-names");
    setError(null);
    setBackfillResult(null);
    setResult(null);
    setProgress("正在將歷史馬名重刷為中文（約 5–15 分鐘），請勿關閉頁面...");

    try {
      const res = await fetch("/api/sync/hkjc/backfill-names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saveToDb: true }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "重刷失敗");

      setBackfillResult(data);
      setProgress(null);
      await refreshStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "重刷失敗");
      setProgress(null);
    } finally {
      setLoading(null);
    }
  }

  async function handleSync(mode: "bootstrap" | "incremental" | "refresh-latest") {
    setLoading(mode);
    setError(null);
    setResult(null);
    setBackfillResult(null);
    setProgress(
      mode === "bootstrap"
        ? "初次匯入歷史資料中（約 3 個月），請勿關閉頁面..."
        : mode === "refresh-latest"
          ? "正在刷新本賽馬日完整排位表..."
          : "正在增量更新最新賽事資料（含刷新最新賽馬日排位）...",
    );

    try {
      const res = await fetch("/api/sync/hkjc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, saveToDb: true }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "提取失敗");

      setResult(data);
      setProgress(null);
      await refreshStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "提取失敗");
      setProgress(null);
    } finally {
      setLoading(null);
    }
  }

  const needsBootstrap = (stats?.totalRaces ?? 0) < 50;
  const isBusy = loading !== null;
  const bootstrapLocked =
    bootstrapDone || (stats?.totalRaces ?? 0) >= BOOTSTRAP_MIN_RACES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button
          onClick={() => handleSync("incremental")}
          disabled={isBusy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading === "incremental" ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              更新中...
            </>
          ) : (
            <>更新最新賽事</>
          )}
        </button>

        <button
          onClick={() => handleSync("refresh-latest")}
          disabled={isBusy || !stats?.latestRaceDate}
          title={
            !stats?.latestRaceDate
              ? "需先有賽事資料"
              : "重抓最新賽馬日完整排位（解決馬匹數量不符）"
          }
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-6 py-4 text-base font-semibold text-sky-900 shadow-sm transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400"
        >
          {loading === "refresh-latest" ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-sky-700 border-t-transparent" />
              刷新中...
            </>
          ) : (
            <>刷新本賽馬日排位</>
          )}
        </button>

        <button
          onClick={() => handleSync("bootstrap")}
          disabled={isBusy || bootstrapLocked}
          title={
            bootstrapLocked
              ? "歷史資料已匯入，請使用「更新最新賽事」"
              : undefined
          }
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-6 py-4 text-base font-semibold text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400 disabled:hover:bg-zinc-100"
        >
          {loading === "bootstrap" ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-amber-700 border-t-transparent" />
              匯入中...
            </>
          ) : bootstrapLocked ? (
            <>歷史已匯入 ✓</>
          ) : (
            <>初次匯入歷史（約 3 個月）</>
          )}
        </button>
      </div>

      <button
        onClick={() => handleBackfillNames()}
        disabled={isBusy || (stats?.totalRaces ?? 0) === 0}
        title="將資料庫內英文馬名、騎師、練馬師名稱重刷為中文"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-6 py-4 text-base font-semibold text-violet-900 shadow-sm transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400"
      >
        {loading === "backfill-names" ? (
          <>
            <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-violet-700 border-t-transparent" />
            重刷中文馬名中...
          </>
        ) : (
          <>重刷歷史中文馬名</>
        )}
      </button>

      {bootstrapLocked && !isBusy && (
        <p className="text-sm text-zinc-500">
          歷史資料已建立，「初次匯入」已停用。日常請使用「更新最新賽事」。
        </p>
      )}

      {needsBootstrap && !bootstrapLocked && !isBusy && (
        <p className="text-sm text-amber-800">
          資料庫賽事較少，建議先按「初次匯入歷史」建立分析所需的歷史資料，之後只需按「更新最新賽事」。
        </p>
      )}

      {stats?.latestRaceDate && (
        <p className="text-xs text-zinc-500">
          資料庫最新賽馬日：{stats.latestRaceDate}
          {(() => {
            const hkToday = new Date().toLocaleDateString("en-CA", {
              timeZone: "Asia/Hong_Kong",
            });
            if (stats.latestRaceDate.slice(0, 10) < hkToday) {
              return ` · 今日（${hkToday}）請按「更新最新賽事」補入`;
            }
            if (stats.latestRaceDate.slice(0, 10) === hkToday) {
              return ` · 已含今日，临場可再按「刷新本賽馬日排位」`;
            }
            return null;
          })()}
        </p>
      )}

      {isBusy && (
        <p className="text-sm text-amber-800">
          {progress}
          {loading === "bootstrap"
            ? "（預計 15–30 分鐘，僅需執行一次）"
            : loading === "refresh-latest"
              ? "（只重抓最新賽馬日，預計 1–3 分鐘）"
              : loading === "backfill-names"
                ? "（重刷所有英文馬名為中文，預計 5–15 分鐘）"
                : "（補新日 + 刷新最新排位，預計 2–10 分鐘）"}
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {backfillResult && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
          <p className="font-semibold">中文馬名重刷完成</p>
          <p className="mt-1">{backfillResult.message}</p>
          <ul className="mt-2 space-y-1">
            <li>狀態：{backfillResult.status === "success" ? "成功" : "失敗"}</li>
            <li>資料庫賽事：{backfillResult.totalRaces} 場</li>
            <li>已更新：{backfillResult.updatedRaces} 場</li>
            <li>略過：{backfillResult.skippedRaces} 場</li>
            <li>移除無效場次：{backfillResult.removedRaces} 場</li>
            <li>耗時：{(backfillResult.durationMs / 1000 / 60).toFixed(1)} 分鐘</li>
          </ul>
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">
            {result.upToDate ? "已是最新" : "提取完成"}
          </p>
          {result.message && <p className="mt-1">{result.message}</p>}
          <ul className="mt-2 space-y-1">
            <li>
              模式：
              {result.syncMode === "bootstrap"
                ? "初次匯入"
                : result.syncMode === "refresh-latest"
                  ? "刷新本賽馬日"
                  : "增量更新"}
            </li>
            <li>狀態：{result.status === "success" ? "成功" : "失敗"}</li>
            <li>賽事：{result.racesProcessed} 場</li>
            <li>參賽紀錄：{result.entriesProcessed} 筆</li>
            <li>寫入資料庫：{result.savedToDatabase} 場</li>
            <li>耗時：{(result.durationMs / 1000 / 60).toFixed(1)} 分鐘</li>
            {result.errors.length > 0 && (
              <li className="text-amber-800">錯誤：{result.errors.length} 筆</li>
            )}
          </ul>
        </div>
      )}

      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="總賽事" value={stats.totalRaces} />
          <StatCard label="總參賽紀錄" value={stats.totalEntries} />
          <StatCard
            label="資料庫"
            value={stats.configured ? "已連線" : "未設定"}
          />
        </div>
      )}

      {stats?.lastSync && (
        <p className="text-xs text-zinc-500">
          上次提取：
          {new Date(stats.lastSync.started_at).toLocaleString("zh-HK")} ·{" "}
          {stats.lastSync.records_count} 場 ·{" "}
          {stats.lastSync.status === "success" ? "成功" : stats.lastSync.status}
        </p>
      )}

      {stats?.recentRaces && stats.recentRaces.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-semibold text-zinc-700">最近賽事</h3>
          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3">日期</th>
                  <th className="px-4 py-3">馬場</th>
                  <th className="px-4 py-3">場次</th>
                  <th className="px-4 py-3">班次</th>
                  <th className="px-4 py-3">距離</th>
                  <th className="px-4 py-3">場地</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentRaces.map((race) => (
                  <tr key={race.id} className="border-t border-zinc-100">
                    <td className="px-4 py-3">{race.race_date}</td>
                    <td className="px-4 py-3">{race.venue}</td>
                    <td className="px-4 py-3">R{race.race_no}</td>
                    <td className="px-4 py-3">{race.race_class ?? "-"}</td>
                    <td className="px-4 py-3">
                      {race.distance_m ? `${race.distance_m}m` : "-"}
                    </td>
                    <td className="px-4 py-3">{race.going ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-zinc-900">{value}</div>
    </div>
  );
}
