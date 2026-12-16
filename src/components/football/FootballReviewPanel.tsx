"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatFootballMatchSelectLabel } from "@/lib/football/match-label";
import type {
  FootballMatchRow,
  FootballReviewResult,
} from "@/types/football";

export default function FootballReviewPanel() {
  const searchParams = useSearchParams();
  const urlMatchId = searchParams.get("matchId") ?? "";
  const [matches, setMatches] = useState<FootballMatchRow[]>([]);
  const [matchId, setMatchId] = useState(urlMatchId);
  const [result, setResult] = useState<FootballReviewResult | null>(null);
  const [hadAnalysis, setHadAnalysis] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const loadMatches = useCallback(async () => {
    const res = await fetch("/api/football/matches", { cache: "no-store" });
    const data = await res.json();
    const list = (data.matches ?? []) as FootballMatchRow[];
    const ended = list.filter(
      (m) => m.score != null || /END|PAYOUT|COMPLETE/i.test(m.status),
    );
    const pick = ended.length > 0 ? ended : list;
    setMatches(pick);
    setMatchId((prev) => {
      const want = prev || urlMatchId;
      if (want && pick.some((m) => m.id === want)) return want;
      return pick[0]?.id ?? "";
    });
  }, [urlMatchId]);

  useEffect(() => {
    void loadMatches().catch(() => undefined);
  }, [loadMatches]);

  async function runReview() {
    if (!matchId) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/football/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, saveReview: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "覆盤失敗");
      setResult(data as FootballReviewResult);
      setHadAnalysis(Boolean(data.hadAnalysis));
      setSaved(Boolean(data.savedToDatabase));
    } catch (err) {
      setError(err instanceof Error ? err.message : "覆盤失敗");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-zinc-600">
        比對<strong>已儲存賽前分析</strong>與實際比分。請先在「專業分析」執行分析（會寫入
        Supabase）。若無快照，覆盤僅顯示賽果。
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">選擇場次</span>
          <select
            value={matchId}
            onChange={(e) => setMatchId(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2"
          >
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {formatFootballMatchSelectLabel(m)}
                {m.score ? `（${m.score}）` : ""}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void runReview()}
          disabled={loading || !matchId}
          className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading ? "覆盤中…" : "賽後覆盤"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {result.integrity?.computed && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                result.integrity.level === "high" ||
                result.integrity.level === "elevated"
                  ? "border-rose-300 bg-rose-50"
                  : result.integrity.level === "moderate"
                    ? "border-amber-300 bg-amber-50"
                    : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <p className="font-bold text-zinc-900">
                操盤疑雲指數：{result.integrity.score}/100（
                {result.integrity.levelLabel}）
              </p>
              <p className="mt-1 text-zinc-800">{result.integrity.summary}</p>
              {result.integrity.signals.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-zinc-700">
                  {result.integrity.signals.map((s) => (
                    <li key={s.id}>{s.text}</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-zinc-500">
                {result.integrity.disclaimer}
              </p>
            </div>
          )}

          {!result.integrity?.computed && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              無開賽前盤口快照，無法估算操盤疑雲指數；請下次在「專業分析」至少按一次以記錄初盤。
            </p>
          )}

          <div className="rounded-xl border border-violet-200 bg-violet-50 p-5">
            <p className="text-lg font-bold text-violet-950">{result.summary}</p>
            <p className="mt-2 text-xs text-violet-800">
              {hadAnalysis
                ? "已比對儲存分析"
                : "未找到賽前分析快照（請先於分析頁執行並確認 Supabase 已寫入）"}
              {saved && " · 覆盤已寫入資料庫"}
            </p>
          </div>

          {result.hits.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
              <table className="min-w-full text-sm">
                <thead className="bg-zinc-50 text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 text-left">盤口</th>
                    <th className="px-4 py-3 text-left">推介</th>
                    <th className="px-4 py-3 text-left">結果</th>
                    <th className="px-4 py-3 text-left">說明</th>
                  </tr>
                </thead>
                <tbody>
                  {result.hits.map((h) => (
                    <tr key={`${h.market}-${h.predicted}`} className="border-t">
                      <td className="px-4 py-2">{h.market}</td>
                      <td className="px-4 py-2">{h.predicted}</td>
                      <td className="px-4 py-2">
                        {h.hit ? (
                          <span className="text-emerald-700">✓ 命中</span>
                        ) : (
                          <span className="text-zinc-500">未中</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-zinc-600">{h.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}