"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FootballAnalysisResult, FootballMatchRow } from "@/types/football";
import FootballFundamentalsPanel from "@/components/football/FootballFundamentalsPanel";
import FootballMarketPanel from "@/components/football/FootballMarketPanel";
import FootballPhaseCPanel from "@/components/football/FootballPhaseCPanel";
import FootballPhaseDPanel from "@/components/football/FootballPhaseDPanel";
import { useFbConfig } from "./useFbConfig";

const CONFIDENCE_LABEL = {
  high: "高",
  medium: "中",
  low: "低",
} as const;

function MarketTable({
  title,
  condition,
  breakdown,
}: {
  title: string;
  condition?: string | null;
  breakdown: NonNullable<FootballAnalysisResult["had"]>;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-zinc-800">
        {title}
        {condition ? (
          <span className="ml-2 text-xs font-normal text-zinc-500">
            盤口 {condition}
          </span>
        ) : null}
      </h3>
      <p className="mt-1 text-xs text-zinc-500">
        莊家抽水（overround）{(breakdown.overround * 100 - 100).toFixed(1)}%
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="pb-2">選項</th>
            <th className="pb-2">賠率</th>
            <th className="pb-2">公平%</th>
            <th className="pb-2">EV%</th>
          </tr>
        </thead>
        <tbody>
          {breakdown.legs.map((leg) => (
            <tr key={leg.key} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{leg.label}</td>
              <td className="py-2 tabular-nums">{leg.odds.toFixed(2)}</td>
              <td className="py-2 tabular-nums">
                {(leg.fairProb * 100).toFixed(1)}%
              </td>
              <td
                className={`py-2 tabular-nums ${leg.ev >= 0 ? "text-emerald-700" : "text-zinc-600"}`}
              >
                {(leg.ev * 100).toFixed(1)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FootballAnalyzePanel() {
  const [fbConfig] = useFbConfig();
  const [matches, setMatches] = useState<FootballMatchRow[]>([]);
  const [matchId, setMatchId] = useState("");
  const [result, setResult] = useState<FootballAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [marketKey, setMarketKey] = useState(0);
  const matchIdRef = useRef(matchId);
  matchIdRef.current = matchId;

  const loadMatches = useCallback(async () => {
    const res = await fetch("/api/football/matches", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "載入賽事失敗");
    const list = (data.matches ?? []) as FootballMatchRow[];
    setMatches(list);
    if (!matchIdRef.current && list[0]?.id) {
      setMatchId(list[0].id);
    }
  }, []);

  const runAnalyze = useCallback(
    async (id: string) => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/football/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId: id, fbConfig }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "分析失敗");
        const parsed = data as FootballAnalysisResult & {
          savedToDatabase?: boolean;
          supabaseConfigured?: boolean;
        };
        setResult(parsed);
        if (parsed.supabaseConfigured === false) {
          setSaveHint("Supabase 未設定，分析不會寫入資料庫（覆盤需先設定）");
        } else if (parsed.savedToDatabase) {
          const snap = (parsed as { oddsSnapshotSaved?: boolean }).oddsSnapshotSaved;
          setSaveHint(
            snap
              ? "已寫入分析與盤口快照（Phase A），可供覆盤與初臨對比"
              : "已寫入分析；盤口快照失敗（請確認 migration 009）",
          );
          setMarketKey((k) => k + 1);
        } else {
          setSaveHint("分析完成，但未寫入資料庫（請確認已執行 migration 008、009）");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "分析失敗");
      } finally {
        setLoading(false);
      }
    },
    [fbConfig],
  );

  useEffect(() => {
    void loadMatches().catch((e) =>
      setError(e instanceof Error ? e.message : "載入失敗"),
    );
  }, [loadMatches]);

  useEffect(() => {
    if (!autoRefresh || !matchId) return;
    const ms = Math.max(5, fbConfig.liveRefreshSec) * 1000;
    const timer = setInterval(() => {
      void runAnalyze(matchId);
    }, ms);
    return () => clearInterval(timer);
  }, [autoRefresh, matchId, fbConfig.liveRefreshSec, runAnalyze]);

  const selected = matches.find((m) => m.id === matchId);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
        <p className="text-sm text-zinc-700">
          依馬會即時賠率做<strong>比例去水</strong>與
          <strong> EV</strong>，輸出主客和／讓球／大細建議。與賽馬 V3.8
          無關；門檻請在
          <Link href="/football/settings" className="text-sky-700 underline">
            足球參數
          </Link>
          調整。
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <Button
          onClick={() => void loadMatches()}
          disabled={loading}
          variant="secondary"
        >
          重新載入賽事
        </Button>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">選擇賽事</span>
          <select
            value={matchId}
            onChange={(e) => {
              setMatchId(e.target.value);
              setResult(null);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2"
            disabled={matches.length === 0}
          >
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.matchDate} · {m.homeTeam} v {m.awayTeam} · {m.tournament}
              </option>
            ))}
          </select>
        </label>
        <Button
          onClick={() => void runAnalyze(matchId)}
          disabled={loading || !matchId}
        >
          {loading ? "分析中…" : "執行分析"}
        </Button>
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
            disabled={!matchId}
          />
          臨場每 {fbConfig.liveRefreshSec} 秒更新
        </label>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {selected && (
        <MatchSummary
          row={selected}
          kick={selected.kickOffTime}
          score={selected.score}
        />
      )}

      {result && (
        <>
          {result.fundamentals && (
            <FootballFundamentalsPanel data={result.fundamentals} />
          )}

          {result.phaseC && (
            <FootballPhaseCPanel
              data={result.phaseC}
              marketFair={
                result.had
                  ? {
                      home:
                        result.had.legs.find((l) => l.key === "home")
                          ?.fairProb ?? 0,
                      draw:
                        result.had.legs.find((l) => l.key === "draw")
                          ?.fairProb ?? 0,
                      away:
                        result.had.legs.find((l) => l.key === "away")
                          ?.fairProb ?? 0,
                    }
                  : null
              }
            />
          )}

          {result.phaseD && <FootballPhaseDPanel data={result.phaseD} />}

          <FootballMarketPanel key={`${matchId}-${marketKey}`} matchId={matchId} />

          <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5">
            <p className="text-xs font-semibold uppercase text-emerald-800">
              分析摘要
            </p>
            <p className="mt-2 text-lg font-bold text-emerald-950">
              {result.summary}
            </p>
            <p className="mt-2 text-xs text-emerald-800">{result.disclaimer}</p>
            <p className="mt-1 text-xs text-emerald-700">
              分析時間：
              {new Date(result.analyzedAt).toLocaleString("zh-HK", {
                timeZone: "Asia/Hong_Kong",
              })}
            </p>
            {saveHint && (
              <p className="mt-2 text-xs font-medium text-emerald-900">
                {saveHint}
              </p>
            )}
          </div>

          {result.poisson && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-4">
              <h3 className="text-sm font-semibold text-teal-900">
                {result.phaseC ? "Dixon–Coles 波膽" : "Poisson 模型（xG 簡化）"}
              </h3>
              <p className="mt-1 text-xs text-teal-800">
                λ主 {result.poisson.lambdaHome.toFixed(2)} · λ客{" "}
                {result.poisson.lambdaAway.toFixed(2)}
                {result.poisson.meanGoals != null &&
                  ` · 總入球均值 ${result.poisson.meanGoals.toFixed(2)}`}
              </p>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs text-teal-700">
                  <tr>
                    <th className="pb-2">波膽</th>
                    <th className="pb-2">模型%</th>
                    <th className="pb-2">馬會賠率</th>
                    <th className="pb-2">模型 EV%</th>
                  </tr>
                </thead>
                <tbody>
                  {result.poisson.topScores.map((s) => (
                    <tr key={s.label} className="border-t border-teal-100">
                      <td className="py-2 font-semibold">{s.label}</td>
                      <td className="py-2">
                        {(s.modelProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-2">
                        {s.crsOdds?.toFixed(2) ?? "—"}
                      </td>
                      <td className="py-2">
                        {s.modelEv != null
                          ? `${(s.modelEv * 100).toFixed(1)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.ttg && (
            <details className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
              <summary className="cursor-pointer font-semibold text-zinc-800">
                總入球 TTG 分布
              </summary>
              <div className="mt-3 rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
                <p>
                  <strong className="text-zinc-800">TTG</strong>{" "}
                  為馬會足球盤「總入球」彩池（全場總入球數：0、1、2…7+
                  等），賠率來自馬會 API，並非系統自製分布。
                </p>
                <p className="mt-1.5">
                  下方「公平%」為除酖後隱含概率；系統再以此加權得出{" "}
                  <strong className="text-zinc-800">總入球均值</strong>
                  {result.poisson?.meanGoals != null && (
                    <>
                      （本場約{" "}
                      <span className="tabular-nums font-medium text-zinc-800">
                        {result.poisson.meanGoals.toFixed(2)}
                      </span>
                      ）
                    </>
                  )}
                  ，供 Poisson／Dixon–Coles 估 λ 與波膽。與{" "}
                  <strong className="text-zinc-800">HIL 大細</strong>{" "}
                  不同：HIL 是買某一條盤口線的過／細，TTG 是買「剛好幾粒」。
                </p>
                <p className="mt-1.5 text-zinc-500">
                  若馬會未開 TTG 盤，此區塊不會顯示，模型亦可能無法估算 λ。
                </p>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-zinc-600">
                {result.ttg.legs.map((l) => (
                  <li key={l.key}>
                    {l.label}：{l.odds.toFixed(2)} · 公平{" "}
                    {(l.fairProb * 100).toFixed(1)}%
                  </li>
                ))}
              </ul>
            </details>
          )}

          {result.picks.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {result.picks.map((p) => (
                <div
                  key={`${p.market}-${p.selectionKey}`}
                  className="rounded-xl border border-violet-200 bg-violet-50 p-4"
                >
                  <p className="text-xs font-semibold text-violet-700">
                    {p.market} 建議
                  </p>
                  <p className="mt-1 text-xl font-bold text-violet-950">
                    {p.selection} @ {p.odds.toFixed(2)}
                  </p>
                  <p className="mt-1 text-xs text-violet-800">
                    信心 {CONFIDENCE_LABEL[p.confidence]} · EV{" "}
                    {(p.ev * 100).toFixed(1)}%
                  </p>
                  <p className="mt-2 text-sm text-violet-900">{p.reason}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {result.had && (
              <MarketTable title="主客和 HAD" breakdown={result.had} />
            )}
            {result.hha && (
              <MarketTable
                title="讓球 HHA"
                condition={result.hhaCondition}
                breakdown={result.hha}
              />
            )}
            {result.hil && (
              <MarketTable
                title="大細 HIL"
                condition={result.hilCondition}
                breakdown={result.hil}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Button({
  children,
  onClick,
  disabled,
  variant = "primary",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary";
}) {
  const cls =
    variant === "primary"
      ? "bg-sky-600 text-white hover:bg-sky-700"
      : "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${cls}`}
    >
      {children}
    </button>
  );
}

function MatchSummary({
  row,
  kick,
  score,
}: {
  row: FootballMatchRow;
  kick: string;
  score: string | null;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm">
      <span className="font-semibold">
        {row.homeTeam} vs {row.awayTeam}
      </span>
      <span className="mx-2 text-zinc-400">|</span>
      {row.tournament}
      <span className="mx-2 text-zinc-400">|</span>
      開球 {kick || "—"}
      {score && (
        <>
          <span className="mx-2 text-zinc-400">|</span>
          比分 {score}
        </>
      )}
    </div>
  );
}