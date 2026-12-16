"use client";

import { useEffect, useState } from "react";
import { useMemberPlan } from "@/components/auth/useMemberPlan";

interface SyncResponse {
  market: string;
  status: string;
  syncMode?: "bootstrap" | "incremental" | "refresh-latest";
  upToDate?: boolean;
  message?: string;
  hkToday?: string;
  latestSyncedRaceDate?: string | null;
  todayHasLocalMeeting?: boolean;
  calendarNote?: string;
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
  hkToday?: string;
  incrementalUpToDate?: boolean;
  todayRaces?: Array<{
    id: string;
    market: string;
    race_date: string;
    venue: string;
    race_no: number;
    race_class: string | null;
    distance_m: number | null;
    going: string | null;
  }>;
  todayOverseasRaces?: DashboardStats["todayRaces"];
  todayJpRaces?: DashboardStats["todayRaces"];
}

const BOOTSTRAP_DONE_KEY = "hkjc_bootstrap_done";
const BOOTSTRAP_MIN_RACES = 120;

export default function SyncPanel() {
  const { isAdmin, loading: planLoading } = useMemberPlan();
  const [loading, setLoading] = useState<
    | "bootstrap"
    | "incremental"
    | "refresh-latest"
    | "backfill-names"
    | "overseas"
    | null
  >(null);
  const [overseasResult, setOverseasResult] = useState<{
    message?: string;
    racesProcessed?: number;
    errors?: string[];
  } | null>(null);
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

  async function handleOverseasSync() {
    setLoading("overseas");
    setError(null);
    setOverseasResult(null);
    setProgress("正在同步當日所有海外轉播（依馬會會場列表）…");

    try {
      const res = await fetch("/api/sync/overseas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saveToDb: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "海外同步失敗");
      setOverseasResult(data);
      setProgress(null);
      await refreshStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "海外同步失敗");
      setProgress(null);
    } finally {
      setLoading(null);
    }
  }

  async function handleSync(
    mode: "bootstrap" | "incremental" | "refresh-latest",
    options?: { raceDate?: string },
  ) {
    setLoading(mode);
    setError(null);
    setResult(null);
    setBackfillResult(null);
    setProgress(
      mode === "bootstrap"
        ? "初次匯入歷史資料中（約 3 個月），請勿關閉頁面..."
        : mode === "refresh-latest"
          ? "正在刷新本賽馬日完整排位表..."
          : "正在補抓新賽馬日（不重複抓取已入庫賽馬日）...",
    );

    try {
      const res = await fetch("/api/sync/hkjc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          saveToDb: true,
          ...(options?.raceDate ? { raceDate: options.raceDate } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const hint =
          data.needsBootstrap
            ? "（請改按「初次匯入歷史」）"
            : "";
        throw new Error((data.error || "提取失敗") + hint);
      }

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
  const canRunIncremental =
    Boolean(stats?.latestRaceDate) && (stats?.totalRaces ?? 0) >= 50;
  const incrementalUpToDate = stats?.incrementalUpToDate === true;
  const incrementalLocked = canRunIncremental && incrementalUpToDate;

  return (
    <div className="space-y-6">
      {!planLoading && !isAdmin && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          更新賽事資料僅限管理員。請按底部「帳戶」登出，再用管理員帳號登入。
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button
          onClick={() => handleSync("incremental")}
          disabled={isBusy || !canRunIncremental || incrementalLocked}
          title={
            !canRunIncremental
              ? stats?.latestRaceDate
                ? "歷史賽事不足，請先匯入歷史"
                : "資料庫尚無賽事，請先「初次匯入歷史」"
              : incrementalLocked
                ? "馬會賽期已對齊資料庫；臨場賠率請用「刷新本賽馬日排位」"
                : undefined
          }
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:border disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-500 disabled:opacity-100"
        >
          {loading === "incremental" ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              更新中...
            </>
          ) : incrementalLocked ? (
            <>賽事已是最新 ✓</>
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

      <section className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-4">
        <h3 className="text-sm font-semibold text-indigo-950">海外轉播賽事</h3>
        <p className="mt-1 text-xs text-indigo-900">
          一次同步當日馬會列出的<strong>所有海外會場</strong>（日本 S1、其他國家轉播等），與
          bet.hkjc 海外賽一致；可至「專業分析」下拉選海外場次。
        </p>
        <button
          type="button"
          onClick={() => handleOverseasSync()}
          disabled={isBusy}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading === "overseas" ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              同步海外賽事中…
            </>
          ) : (
            <>同步今日海外轉播</>
          )}
        </button>
        {overseasResult?.message && (
          <p className="mt-2 text-sm text-indigo-900">{overseasResult.message}</p>
        )}
        {(() => {
          const overseas =
            stats?.todayOverseasRaces ?? stats?.todayJpRaces ?? [];
          if (overseas.length === 0) return null;
          const venues = [...new Set(overseas.map((r) => r.venue))].slice(0, 3);
          return (
            <p className="mt-2 text-xs text-indigo-800">
              今日已載入 {overseas.length} 場海外賽
              {venues.length > 0 ? `（${venues.join("；")}）` : ""}
            </p>
          );
        })()}
      </section>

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

      {incrementalLocked && !isBusy && (
        <p className="text-sm text-zinc-500">
          增量已對齊最近賽馬日，「更新最新賽事」已停用。已完場賽馬日不會重抓；臨場請用「刷新本賽馬日排位」。
        </p>
      )}

      {bootstrapLocked && !isBusy && !incrementalLocked && (
        <p className="text-sm text-zinc-500">
          歷史資料已建立，「初次匯入」已停用。日常請使用「更新最新賽事」。
        </p>
      )}

      {needsBootstrap && !bootstrapLocked && !isBusy && (
        <p className="text-sm text-amber-800">
          資料庫賽事較少，建議先按「初次匯入歷史」建立分析所需的歷史資料，之後只需按「更新最新賽事」。
        </p>
      )}

      {stats?.hkToday &&
        stats.latestRaceDate &&
        stats.latestRaceDate.slice(0, 10) < stats.hkToday &&
        (stats.todayRaces?.length ?? 0) === 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            香港今日為 <strong>{stats.hkToday}</strong>，資料庫最近賽馬日仍為{" "}
            {stats.latestRaceDate.slice(0, 10)}。請先按{" "}
            <strong>「更新最新賽事」</strong>
            ；若仍無今日場次，可能馬會尚未開排位或今日為<strong>海外轉播</strong>
            （請用下方「同步今日海外轉播」）。
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                handleSync("refresh-latest", { raceDate: stats.hkToday })
              }
              className="mt-2 block w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              強制抓取 {stats.hkToday} 排位（GraphQL）
            </button>
          </div>
        )}

      {stats?.latestRaceDate && (
        <p className="text-xs text-zinc-500">
          資料庫最新賽馬日：{stats.latestRaceDate}
          {(() => {
            const hkToday =
              stats.hkToday ??
              new Date().toLocaleDateString("en-CA", {
                timeZone: "Asia/Hong_Kong",
              });
            if (stats.latestRaceDate.slice(0, 10) < hkToday) {
              return ` · 香港今日 ${hkToday}：請按「更新最新賽事」補上最近賽馬日`;
            }
            if (stats.latestRaceDate.slice(0, 10) === hkToday) {
              return ` · 已含今日賽馬日；臨場賠率請再按「刷新本賽馬日排位」`;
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
                : "（只補新賽馬日；臨場排位另按「刷新本賽馬日」，預計 1–5 分鐘）"}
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
          {result.calendarNote && (
            <p className="mt-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sky-950">
              {result.calendarNote}
            </p>
          )}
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
            <li>
              寫入資料庫：{result.savedToDatabase} 場
              <span className="text-emerald-800/80">
                （同一場賽事會覆寫更新，不會再新增重複列；同步日誌與盤口快照會另計筆數）
              </span>
            </li>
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

      {stats && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-zinc-700">
            今日賽事（香港 {stats.hkToday ?? "—"}）
          </h3>
          <p className="mb-3 text-xs text-zinc-500">
            首頁僅顯示當日曆日賽事；歷史場次仍在資料庫，可於「專業分析」選擇。
          </p>
          {(stats.todayRaces?.length ?? 0) > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-zinc-200">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">馬場</th>
                    <th className="px-4 py-3">場次</th>
                    <th className="px-4 py-3">班次</th>
                    <th className="px-4 py-3">距離</th>
                    <th className="px-4 py-3">場地</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.todayRaces!.map((race) => (
                    <tr key={race.id} className="border-t border-zinc-100">
                      <td className="px-4 py-3">{race.venue}</td>
                      <td className="px-4 py-3">R{race.race_no}</td>
                      <td className="max-w-[10rem] truncate px-4 py-3" title={race.race_class ?? undefined}>
                        {race.race_class ?? "-"}
                      </td>
                      <td className="px-4 py-3">
                        {race.distance_m ? `${race.distance_m}m` : "-"}
                      </td>
                      <td className="max-w-[8rem] truncate px-4 py-3" title={race.going ?? undefined}>
                        {race.going ?? "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
              今日尚無寫入資料庫的賽事。若馬會今日有賽馬（如沙田），請按上方「更新最新賽事」。
            </p>
          )}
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
