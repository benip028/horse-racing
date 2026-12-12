"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AdminSettingsLink,
  useIsAdminSettingsVisible,
} from "@/components/auth/AdminSettingsLink";
import { formatFootballMatchSelectLabel } from "@/lib/football/match-label";
import type { FootballAccumulatorResult } from "@/types/football";
import { useFbConfig } from "./useFbConfig";

export default function FootballAccumulatorPanel() {
  const [fbConfig] = useFbConfig();
  const { visible: adminSettingsVisible } = useIsAdminSettingsVisible();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<FootballAccumulatorResult | null>(null);
  const [minProb, setMinProb] = useState(0.28);
  const [minOdds, setMinOdds] = useState(1.5);

  async function runScan() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/football/accumulator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fbConfig,
          accaMinFairProb: minProb,
          accaMinOdds: minOdds,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "掃描失敗");
      setData(json as FootballAccumulatorResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "掃描失敗");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-amber-950">過關推薦（主客和）</p>
          <p className="mt-1 max-w-xl text-xs text-amber-900">
            掃描未開賽場次；每場用與「執行分析」相同的主客和去水／EV 規則取一膽，且
            <strong>單場賠率須達下限</strong>（預設 1.5，避免 1.0x 熱門串燒）。再組 3～7
            串 1。
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-xs text-amber-900">
            最低賠率
            <input
              type="number"
              min={1.2}
              max={8}
              step={0.05}
              value={minOdds}
              onChange={(e) => setMinOdds(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <label className="flex flex-col text-xs text-amber-900">
            最低公平%
            <input
              type="number"
              min={0.2}
              max={0.7}
              step={0.01}
              value={minProb}
              onChange={(e) => setMinProb(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => void runScan()}
            disabled={loading}
            className="min-h-[44px] rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? "掃描中…" : "掃描過關組合"}
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 text-sm text-red-700">{error}</p>
      )}

      {data && (
        <div className="mt-4 space-y-4">
          <p className="text-xs text-amber-900">
            可投注 {data.bettableCount} 場 · 達門檻 {data.qualifiedCount} 場（賠率≥
            {data.accaMinOdds.toFixed(2)}）·
            更新{" "}
            {new Date(data.scannedAt).toLocaleString("zh-HK", {
              timeZone: "Asia/Hong_Kong",
            })}
          </p>

          {data.topLegs.length === 0 ? (
            <p className="text-sm text-amber-950">
              沒有達標場次；可略調低「最低公平%」。
              {adminSettingsVisible ? (
                <>
                  或至
                  <AdminSettingsLink
                    href="/football/settings"
                    className="mx-1 underline"
                  >
                    足球參數
                  </AdminSettingsLink>
                  調整最高賠率等門檻。
                </>
              ) : (
                <> 細項門檻調整僅管理員。</>
              )}
            </p>
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold text-amber-950">
                  單場勝率最高（Top {data.topLegs.length}）
                </p>
                <ul className="mt-2 space-y-2">
                  {data.topLegs.map((leg, i) => (
                    <li
                      key={leg.matchId}
                      className="rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-sm"
                    >
                      <span className="text-xs text-zinc-500">#{i + 1} </span>
                      <Link
                        href={`/football/analyze?matchId=${encodeURIComponent(leg.matchId)}`}
                        className="font-medium text-sky-800 underline"
                      >
                        {formatFootballMatchSelectLabel({
                          id: leg.matchId,
                          frontEndId: "",
                          matchDate: leg.matchDate,
                          kickOffTime: leg.kickOffTime,
                          status: "",
                          tournament: leg.tournament,
                          homeTeam: leg.homeTeam,
                          awayTeam: leg.awayTeam,
                          score: null,
                          hadHome: null,
                          hadDraw: null,
                          hadAway: null,
                          hhaCondition: null,
                          hhaHome: null,
                          hhaDraw: null,
                          hhaAway: null,
                          hilCondition: null,
                          hilOver: null,
                          hilUnder: null,
                          poolUpdatedAt: null,
                        })}
                      </Link>
                      <span className="mt-1 block text-amber-950">
                        推介 <strong>{leg.selection}</strong> @ {leg.odds.toFixed(2)}
                        <span className="ml-2 tabular-nums text-zinc-600">
                          公平 {(leg.fairProb * 100).toFixed(1)}% · EV{" "}
                          {(leg.ev * 100).toFixed(1)}%
                        </span>
                        {leg.reason ? (
                          <span className="mt-0.5 block text-[11px] text-zinc-500">
                            {leg.reason}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {data.slips.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-amber-950">
                    建議過關（取同上排名前列場次）
                  </p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.slips.map((slip) => (
                      <div
                        key={slip.fold}
                        className="rounded-lg border-2 border-amber-400 bg-white p-3"
                      >
                        <p className="text-base font-bold text-amber-950">
                          {slip.label}
                        </p>
                        <p className="mt-1 text-xs text-zinc-600">
                          參考合賠{" "}
                          <span className="font-semibold tabular-nums text-zinc-900">
                            {slip.combinedOdds.toFixed(2)}
                          </span>
                          <span className="mx-1">·</span>
                          聯乘公平{" "}
                          <span className="tabular-nums">
                            {(slip.jointFairProb * 100).toFixed(2)}%
                          </span>
                        </p>
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-zinc-800">
                          {slip.legs.map((leg) => (
                            <li key={leg.matchId}>
                              {leg.homeTeam} v {leg.awayTeam}：{leg.selection} @
                              {leg.odds.toFixed(2)}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <p className="text-[11px] leading-relaxed text-amber-800">
            {data.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
}