"use client";

import { useCallback, useEffect, useState } from "react";
import type { FootballMatchRow, FootballMatchesResponse } from "@/types/football";

const STATUS_LABEL: Record<string, string> = {
  SELLINGSTARTED: "受注",
  MATCHSTARTED: "進行中",
  MATCHENDED: "完場",
  PAYOUTSTARTED: "派彩",
  PAYOUTENDED: "已派彩",
};

function statusText(code: string) {
  return STATUS_LABEL[code] ?? code;
}

export default function FootballMatchesPanel() {
  const [rows, setRows] = useState<FootballMatchRow[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 28_000);
    try {
      const res = await fetch("/api/football/matches", {
        cache: "no-store",
        signal: controller.signal,
      });
      const data: FootballMatchesResponse & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? "載入失敗");
      setRows(data.matches ?? []);
      setFetchedAt(data.fetchedAt ?? null);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setError("載入逾時（馬會回應較慢）。請稍後再按「重新整理」。");
      } else {
        setError(err instanceof Error ? err.message : "載入失敗");
      }
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const q = filter.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) =>
          r.homeTeam.toLowerCase().includes(q) ||
          r.awayTeam.toLowerCase().includes(q) ||
          r.tournament.toLowerCase().includes(q),
      )
    : rows;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            placeholder="搜尋隊伍、聯賽…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full min-w-[12rem] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm sm:w-64"
          />
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {loading ? "更新中…" : "重新整理"}
          </button>
        </div>
        {fetchedAt && (
          <p className="text-xs text-zinc-500">
            資料來源：馬會 · 更新{" "}
            {new Date(fetchedAt).toLocaleString("zh-HK", {
              timeZone: "Asia/Hong_Kong",
            })}{" "}
            · 共 {filtered.length} 場
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-[960px] w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-3">日期</th>
              <th className="px-3 py-3">開球</th>
              <th className="px-3 py-3">聯賽</th>
              <th className="px-3 py-3">主隊</th>
              <th className="px-3 py-3">客隊</th>
              <th className="px-3 py-3">狀態</th>
              <th className="px-3 py-3">比分</th>
              <th className="px-3 py-3 text-center" colSpan={3}>
                主客和 (HAD)
              </th>
              <th className="px-3 py-3">讓球</th>
              <th className="px-3 py-3 text-center" colSpan={3}>
                讓球 (HHA)
              </th>
              <th className="px-3 py-3">大細</th>
              <th className="px-3 py-3">大</th>
              <th className="px-3 py-3">細</th>
            </tr>
            <tr className="border-t border-zinc-100 text-[10px] normal-case text-zinc-400">
              <th colSpan={7} />
              <th className="px-3 py-1 font-medium">主</th>
              <th className="px-3 py-1 font-medium">和</th>
              <th className="px-3 py-1 font-medium">客</th>
              <th />
              <th className="px-3 py-1 font-medium">主</th>
              <th className="px-3 py-1 font-medium">和</th>
              <th className="px-3 py-1 font-medium">客</th>
              <th colSpan={3} />
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={17} className="px-4 py-12 text-center text-zinc-500">
                  正在向馬會取得足球賽程與賠率…
                </td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={17} className="px-4 py-12 text-center text-zinc-500">
                  沒有符合的賽事
                </td>
              </tr>
            )}
            {filtered.map((r) => (
              <tr
                key={r.id}
                className="border-t border-zinc-100 hover:bg-sky-50/40"
              >
                <td className="whitespace-nowrap px-3 py-2.5">{r.matchDate}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-zinc-600">
                  {r.kickOffTime || "—"}
                </td>
                <td className="max-w-[8rem] truncate px-3 py-2.5 text-xs text-zinc-600">
                  {r.tournament || "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {r.homeTeam}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {r.awayTeam}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                  {statusText(r.status)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                  {r.score ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hadHome ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hadDraw ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hadAway ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-zinc-600">
                  {r.hhaCondition ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hhaHome ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hhaDraw ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hhaAway ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-zinc-600">
                  {r.hilCondition ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hilOver ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {r.hilUnder ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-zinc-500">
        本頁僅顯示馬會足球投注站資料（主客和、讓球、大細主要盤口），供參考；不寫入
        Supabase，亦無足球分析模型。
      </p>
    </div>
  );
}