"use client";

import { useEffect, useState, type ReactNode } from "react";
import type {
  AdjustmentRecommendation,
  PostRaceReviewResult,
} from "@/types/analysis";
import type { FundDecoyAggregateStats } from "@/lib/analysis/fund-decoy-stats";
import Link from "next/link";
import {
  AdminRacingSettingsLink,
  useIsAdminRacingSettingsVisible,
} from "@/components/auth/AdminRacingSettingsLink";
import { useSearchParams } from "next/navigation";
import {
  applyReviewAdjustmentsToConfig,
  diffReviewApply,
} from "@/lib/analysis/apply-review-adjustments";
import { loadV38ConfigFromStorage } from "@/lib/analysis/v38-config";
import { applyV38Config } from "@/lib/analysis/v38-tune-history";

interface RecentRace {
  id: string;
  race_date: string;
  venue: string;
  race_no: number;
  distance_m?: number | null;
}

const REVIEW_ADJUSTMENTS_KEY = "hkjc_last_review_adjustments";

function formatRaceLabel(r: RecentRace) {
  return `${r.race_date} · ${r.venue} · 第${r.race_no}場${r.distance_m ? ` · ${r.distance_m}m` : ""}`;
}

export default function PostRaceReviewPanel() {
  const { visible: adminSettingsVisible } = useIsAdminRacingSettingsVisible();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PostRaceReviewResult | null>(null);
  const [completedRaces, setCompletedRaces] = useState<RecentRace[]>([]);
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null);
  const [aggregateStats, setAggregateStats] =
    useState<FundDecoyAggregateStats | null>(null);
  const [aggregateLoading, setAggregateLoading] = useState(false);
  const [applyingParams, setApplyingParams] = useState(false);
  const [applyParamsNote, setApplyParamsNote] = useState<string | null>(null);

  async function loadCompletedRaces() {
    const res = await fetch("/api/stats", { cache: "no-store" });
    const data = await res.json();
    const races = data.completedRaces ?? data.recentRaces ?? [];
    setCompletedRaces(races);
    setSelectedRaceId((prev) => {
      if (prev && races.some((r: RecentRace) => r.id === prev)) return prev;
      return races[0]?.id ?? null;
    });
  }

  useEffect(() => {
    void loadCompletedRaces();
  }, []);

  useEffect(() => {
    const id = searchParams.get("raceId");
    if (id) setSelectedRaceId(id);
  }, [searchParams]);

  async function loadAggregateStats() {
    setAggregateLoading(true);
    try {
      const res = await fetch("/api/analyze/fund-decoy-stats?limit=25", {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) setAggregateStats(data as FundDecoyAggregateStats);
    } finally {
      setAggregateLoading(false);
    }
  }

  useEffect(() => {
    void loadAggregateStats();
  }, []);

  const selectedRace = completedRaces.find((r) => r.id === selectedRaceId);

  function handleApplyReviewParams() {
    if (!result?.adjustments?.length) return;
    setApplyingParams(true);
    setApplyParamsNote(null);
    try {
      const prev = loadV38ConfigFromStorage();
      const { config: next, appliedLabels, skippedReason } =
        applyReviewAdjustmentsToConfig(prev, result.adjustments);
      if (!appliedLabels.length) {
        setApplyParamsNote(skippedReason ?? "無需變更");
        return;
      }
      const changes = diffReviewApply(prev, next);
      applyV38Config(next, {
        source: "preset",
        label: `覆盤一鍵套用：${appliedLabels.join("、")}`,
        previousConfig: prev,
        changes,
      });
      window.dispatchEvent(new Event("hkjc-v38-config-updated"));
      setApplyParamsNote(
        `已套用：${appliedLabels.join("；")}（共 ${changes.length} 項參數變更）。下一場「全面分析」會使用新設定。`,
      );
    } catch (e) {
      setApplyParamsNote(
        e instanceof Error ? e.message : "套用失敗",
      );
    } finally {
      setApplyingParams(false);
    }
  }

  async function handleReview() {
    setLoading(true);
    setError(null);
    setResult(null);
    setApplyParamsNote(null);
    try {
      const res = await fetch("/api/analyze/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raceId: selectedRaceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "覆盤失敗");
      setResult(data as PostRaceReviewResult);
      localStorage.setItem(
        REVIEW_ADJUSTMENTS_KEY,
        JSON.stringify((data as PostRaceReviewResult).adjustments),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "覆盤失敗");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-6">
        <p className="text-sm text-zinc-600">
          賽後覆盤會對比<strong> 賽前預測 vs 實際賽果</strong>
          ，檢視獨贏、連贏、單T、三重彩是否命中，並產生 V3.8 權重調整建議。
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          最佳流程：賽前先按「V3.8 全面分析」→ 賽後再按「賽後覆盤」。
        </p>

        <p className="mt-2 text-xs text-zinc-500">
          只列出<strong>已有賽果（名次）</strong>的場次。新賽馬日或當日未跑完的場次，請先到首頁按
          <strong>「更新最新賽事」</strong>同步賽果後，再重新整理本頁。
        </p>

        {selectedRace && (
          <div className="mt-3 rounded-lg border border-sky-300 bg-white px-4 py-3">
            <p className="text-xs text-zinc-500">目前選定覆盤場次</p>
            <p className="text-base font-bold text-sky-900">
              {formatRaceLabel(selectedRace)}
            </p>
          </div>
        )}

        {completedRaces.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                選擇已完賽場次
              </label>
              <button
                type="button"
                onClick={() => void loadCompletedRaces()}
                className="text-xs font-medium text-sky-700 hover:underline"
                disabled={loading}
              >
                重新載入列表
              </button>
            </div>
            <select
              value={selectedRaceId ?? ""}
              onChange={(e) => {
                setSelectedRaceId(e.target.value);
                setResult(null);
              }}
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              disabled={loading}
            >
              {completedRaces.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatRaceLabel(r)}
                </option>
              ))}
            </select>
          </div>
        )}

        {completedRaces.length === 0 && (
          <p className="mt-3 text-sm text-amber-800">
            資料庫尚無已完賽場次（需有名次資料）。請先執行「更新最新賽事」。
          </p>
        )}

        <button
          onClick={handleReview}
          disabled={loading || !selectedRaceId || completedRaces.length === 0}
          className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 py-3 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
        >
          {loading ? "覆盤分析中..." : "賽後覆盤與調整建議"}
        </button>
      </div>

      {aggregateStats && aggregateStats.racesWithSnapshots > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-rose-950">
              吸資 vs 真錢｜歷史校準（最近 {aggregateStats.racesSampled} 場完賽，
              {aggregateStats.racesWithSnapshots} 場有賠率快照）
            </h3>
            <button
              type="button"
              onClick={() => void loadAggregateStats()}
              disabled={aggregateLoading}
              className="text-xs font-medium text-rose-800 hover:underline"
            >
              {aggregateLoading ? "計算中…" : "重新計算"}
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <FundDecoyStatCard
              title="高吸資標記 → 入前四"
              value={
                aggregateStats.highTop4Rate != null
                  ? `${aggregateStats.highTop4Rate}%（${aggregateStats.highTop4Hit}/${aggregateStats.highFlagged}）`
                  : "樣本不足"
              }
              hint="愈低愈適合避膽（假熱多）"
            />
            <FundDecoyStatCard
              title="被買集群馬 → 入前四"
              value={
                aggregateStats.clusterTop4Rate != null
                  ? `${aggregateStats.clusterTop4Rate}%（${aggregateStats.clusterTop4Hit}/${aggregateStats.clusterHorseFlags}）`
                  : "樣本不足"
              }
              hint="愈高愈可信作同步真錢"
            />
          </div>
          {aggregateStats.sampleHighMisses.length > 0 && (
            <p className="mt-3 text-xs text-rose-900">
              近期高吸資未入前四例：{" "}
              {aggregateStats.sampleHighMisses
                .slice(0, 4)
                .map(
                  (x) =>
                    `${x.raceDate} R${x.raceNo} #${x.horseNo}→[${x.actualTop4.join(",")}]`,
                )
                .join("；")}
            </p>
          )}
          <p className="mt-2 text-xs text-rose-800">
            門檻可在 V3.8 → 臨場被買集群區調「吸資觀察／高風險門檻」。若高吸資入前四率明顯低於集群，維持避膽策略。
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">
              覆盤場次
            </p>
            <p className="mt-1 text-lg font-bold text-sky-950">
              {result.raceDate} · {result.venue} · 第{result.raceNo}場
            </p>
            <h3 className="mt-3 text-sm font-semibold text-sky-900">覆盤摘要</h3>
            <p className="mt-2 text-sm text-sky-900">{result.summary}</p>
            {!result.hasPreRaceAnalysis && (
              <p className="mt-2 text-xs text-amber-800">
                此場無賽前分析紀錄，已用賽後資料回推預測作對比（建議下次賽前先分析）。
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <StatBadge label="前四重合" value={`${result.accuracy.top4Overlap}/4`} />
            <StatBadge label="準確度" value={`${result.accuracy.scorePct}%`} />
            <StatBadge
              label="三重彩"
              value={result.accuracy.tierceHit ? "命中 ✓" : "未中"}
              ok={result.accuracy.tierceHit}
            />
            <StatBadge
              label="獨贏"
              value={result.accuracy.winHit ? "命中 ✓" : "未中"}
              ok={result.accuracy.winHit}
            />
          </div>

          {result.fundDecoyReview &&
            (result.fundDecoyReview.highHorses.length > 0 ||
              result.fundDecoyReview.clusterHorses.length > 0) && (
              <Section title="吸資／真錢覆盤">
                {result.fundDecoyReview.highHorses.length > 0 && (
                  <p className="text-sm text-zinc-800">
                    高吸資：{" "}
                    {result.fundDecoyReview.highHorses
                      .map(
                        (h) =>
                          `#${h.horseNo}${h.hitTop4 ? "✓入前四" : "✗未入前四"}`,
                      )
                      .join("、")}
                  </p>
                )}
                {result.fundDecoyReview.clusterHorses.length > 0 && (
                  <p className="mt-2 text-sm text-zinc-800">
                    被買集群：{" "}
                    {result.fundDecoyReview.clusterHorses
                      .map(
                        (h) =>
                          `#${h.horseNo}${h.hitTop4 ? "✓入前四" : "✗未入前四"}`,
                      )
                      .join("、")}
                  </p>
                )}
              </Section>
            )}

          <Section title="實際前四名">
            <p className="text-lg font-bold text-zinc-900">
              {result.actualTop4.join(" → ")}
            </p>
            <p className="text-sm text-zinc-500">{result.actualTop4Names.join(" · ")}</p>
          </Section>

          <Section title="彩池命中對照">
            <table className="min-w-full text-sm">
              <thead className="text-xs uppercase text-zinc-500">
                <tr>
                  <th className="py-2 text-left">彩池</th>
                  <th className="py-2 text-left">預測</th>
                  <th className="py-2 text-left">實際</th>
                  <th className="py-2 text-left">結果</th>
                </tr>
              </thead>
              <tbody>
                {result.poolResults.map((p) => (
                  <tr key={p.pool} className="border-t border-zinc-100">
                    <td className="py-2 font-medium">{p.pool}</td>
                    <td className="py-2">{p.predicted}</td>
                    <td className="py-2">{p.actual ?? "-"}</td>
                    <td className="py-2">
                      <span
                        className={
                          p.hit
                            ? "text-emerald-700 font-semibold"
                            : "text-red-600"
                        }
                      >
                        {p.note}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section title="V3.8 調整建議">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              {adminSettingsVisible && (
                <button
                  type="button"
                  onClick={handleApplyReviewParams}
                  disabled={applyingParams || result.adjustments.length === 0}
                  className="min-h-[44px] rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60"
                >
                  {applyingParams ? "套用中…" : "一鍵套用覆盤建議參數（全站）"}
                </button>
              )}
              <AdminRacingSettingsLink className="text-sm font-medium text-violet-800 underline">
                進階微調
              </AdminRacingSettingsLink>
            </div>
            {applyParamsNote && (
              <p className="mb-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-950">
                {applyParamsNote}
              </p>
            )}
            <p className="mb-3 text-xs text-violet-700">
              一鍵套用<strong>僅採高優先</strong>建議（最多 3 類），避免單場過度調參。跨多場驗證請用{" "}
              <Link href="/racing/reports" className="font-semibold underline">
                表現回測
              </Link>
              的「依回測自動調參」；調參歷史可在參數頁還原。
            </p>
            <div className="space-y-3">
              {result.adjustments.map((a, i) => (
                <AdjustmentCard key={i} item={a} />
              ))}
            </div>
          </Section>

          {result.oddsDrift && result.oddsDrift.length > 0 && (
            <Section title="賠率變動（分析 vs 開跑）">
              <p className="mb-3 text-xs text-zinc-500">
                對比賽前分析鎖定的賠率快照與賽果最終賠率，變動 ≥20% 的馬匹。
              </p>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-xs uppercase text-zinc-500">
                    <tr>
                      <th className="px-2 py-2 text-left">馬號</th>
                      <th className="px-2 py-2 text-left">分析賠率</th>
                      <th className="px-2 py-2 text-left">開跑賠率</th>
                      <th className="px-2 py-2 text-left">變動</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.oddsDrift.slice(0, 10).map((d) => (
                      <tr key={d.horseNo} className="border-t border-zinc-100">
                        <td className="px-2 py-2 font-medium">{d.horseNo}</td>
                        <td className="px-2 py-2">{d.analysisOdds}倍</td>
                        <td className="px-2 py-2">{d.finalOdds}倍</td>
                        <td className="px-2 py-2">
                          <span
                            className={
                              d.changePct < 0
                                ? "text-red-600 font-medium"
                                : "text-emerald-700 font-medium"
                            }
                          >
                            {d.changePct > 0 ? "+" : ""}
                            {Math.round(d.changePct * 100)}%
                            {d.changePct < 0 ? "（被買）" : "（飛車）"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}

          <Section title="馬匹預測偏差（低估 / 高估）">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-2 py-2 text-left">馬號</th>
                    <th className="px-2 py-2 text-left">預測</th>
                    <th className="px-2 py-2 text-left">實際名次</th>
                    <th className="px-2 py-2 text-left">判定</th>
                  </tr>
                </thead>
                <tbody>
                  {result.horseReviews
                    .filter((h) => h.verdict !== "spot_on" && h.verdict !== "missed")
                    .slice(0, 12)
                    .map((h) => (
                      <tr key={h.horseNo} className="border-t border-zinc-100">
                        <td className="px-2 py-2 font-medium">
                          {h.horseNo}. {h.horseName}
                        </td>
                        <td className="px-2 py-2">
                          {h.predictedGrade}級 (#{h.predictedRank})
                        </td>
                        <td className="px-2 py-2">第 {h.actualPlacing} 名</td>
                        <td className="px-2 py-2">
                          <VerdictBadge verdict={h.verdict} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="如何調整功能（建議流程）">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-700">
              <li>
                <strong>每場賽馬日</strong>：先「V3.8 全面分析」存檔 → 賽後「賽後覆盤」
              </li>
              <li>
                <strong>累積 10+ 場覆盤</strong>：檢視重複出現的調整項目（如外檔、冷門）
              </li>
              {adminSettingsVisible ? (
                <li>
                  <strong>手動微調</strong>（管理員）：到側欄「
                  <AdminRacingSettingsLink className="text-violet-700 underline">
                    參數調整
                  </AdminRacingSettingsLink>
                  」頁拖動滑桿
                </li>
              ) : (
                <li>
                  <strong>參數調整</strong>僅限管理員；一般會員可閱讀覆盤建議，由管理員統一套用。
                </li>
              )}
              <li>
                <strong>驗證</strong>：下一個賽馬日再覆盤，看前四重合率是否上升
              </li>
              <li>
                <strong>長期</strong>：可把調整建議彙整成你的 V3.8 規則表（Phase 2 可自動套用）
              </li>
            </ol>
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-zinc-700">{title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function FundDecoyStatCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-lg border border-rose-200 bg-white p-4">
      <p className="text-xs font-semibold text-rose-900">{title}</p>
      <p className="mt-1 text-lg font-bold text-zinc-900">{value}</p>
      <p className="mt-1 text-xs text-rose-800">{hint}</p>
    </div>
  );
}

function StatBadge({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok?: boolean;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 text-center">
      <div className="text-xs text-zinc-500">{label}</div>
      <div
        className={`mt-1 text-lg font-bold ${ok === true ? "text-emerald-700" : ok === false ? "text-red-600" : "text-zinc-900"}`}
      >
        {value}
      </div>
    </div>
  );
}

function AdjustmentCard({ item }: { item: AdjustmentRecommendation }) {
  const colors = {
    high: "border-red-200 bg-red-50",
    medium: "border-amber-200 bg-amber-50",
    low: "border-zinc-200 bg-zinc-50",
  };
  return (
    <div className={`rounded-lg border p-4 ${colors[item.priority]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-800">{item.area}</span>
        <span className="text-xs uppercase text-zinc-500">{item.priority}</span>
      </div>
      <p className="mt-1 text-sm text-zinc-700">{item.finding}</p>
      <p className="mt-2 text-sm font-medium text-zinc-900">→ {item.suggestion}</p>
      {item.parameter && (
        <p className="mt-1 text-xs text-zinc-500">參數：{item.parameter}</p>
      )}
    </div>
  );
}

function VerdictBadge({ verdict }: { verdict: string }) {
  const map: Record<string, string> = {
    underrated: "bg-blue-100 text-blue-800",
    overrated: "bg-red-100 text-red-800",
    spot_on: "bg-emerald-100 text-emerald-800",
    missed: "bg-zinc-100 text-zinc-600",
  };
  const labels: Record<string, string> = {
    underrated: "低估",
    overrated: "高估",
    spot_on: "準確",
    missed: "一般",
  };
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${map[verdict] ?? map.missed}`}>
      {labels[verdict] ?? verdict}
    </span>
  );
}
