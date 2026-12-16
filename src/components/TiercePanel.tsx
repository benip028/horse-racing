"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type {
  AdjustmentRecommendation,
  HorseScoreResult,
  RaceAnalysisResult,
} from "@/types/analysis";
import { useV38Config } from "@/components/V38TuningPanel";
import {
  buildLateOddsAdvice,
  type LateOddsAdvice,
} from "@/lib/analysis/late-odds-advice";
import Link from "next/link";
import {
  AdminRacingSettingsLink,
  useIsAdminRacingSettingsVisible,
} from "@/components/auth/AdminRacingSettingsLink";
import { isOverseasMarket } from "@/lib/collectors/hkjc/meeting-venue";
import {
  liveRefreshCheckboxLabel,
  resolvePreRaceRefreshSec,
  type PreRaceRefreshPlan,
} from "@/lib/analysis/pre-race-refresh";
import {
  applyReviewAdjustmentsToConfig,
  diffReviewApply,
} from "@/lib/analysis/apply-review-adjustments";
import { loadV38ConfigFromStorage } from "@/lib/analysis/v38-config";
import { applyV38Config } from "@/lib/analysis/v38-tune-history";

interface RecentRace {
  id: string;
  market?: string;
  race_date: string;
  venue: string;
  race_no: number;
  race_class: string | null;
  distance_m: number | null;
  status?: string | null;
  going?: string | null;
}

interface OddsMeta {
  capturedAt: string | null;
  source: string | null;
  count: number;
}

function formatOddsTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-HK", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const ODDS_SOURCE_LABEL: Record<string, string> = {
  live: "即時 HKJC",
  final: "賽果最終賠率",
  snapshot: "已存快照",
};

const REVIEW_ADJUSTMENTS_KEY = "hkjc_last_review_adjustments";

function CollapsibleBlock({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <details className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50/80">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-zinc-800">
        {title}
        {hint && (
          <span className="mt-0.5 block text-xs font-normal text-zinc-500">
            {hint}
          </span>
        )}
      </summary>
      <div className="border-t border-zinc-200 px-4 py-3">{children}</div>
    </details>
  );
}

interface SavedAnalysis {
  id: string;
  race_date: string;
  venue: string;
  race_no: number;
  tierce_primary: string | null;
  tierce_backup: string | null;
  trio_pick: string | null;
  pace_forecast: string | null;
  track_bias: string | null;
  ai_narrative: string | null;
  horse_scores: HorseScoreResult[];
  created_at: string;
}

interface RaceResultsView {
  raceId: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  status: string;
  hasResults: boolean;
  topFour: Array<{
    horseNo: number;
    horseName: string;
    placing: number | null;
    draw: number | null;
    winOdds: number | null;
  }>;
  entries: RaceResultsView["topFour"];
  dividends: Array<{
    pool: string;
    winningCombination: string | null;
    dividend: number | null;
  }>;
  highlights: {
    tierce: string | null;
    quartet: string | null;
    first4: string | null;
  };
}

export default function TiercePanel() {
  const [loading, setLoading] = useState(false);
  const [oddsRefreshing, setOddsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RaceAnalysisResult | null>(null);
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [recentRaces, setRecentRaces] = useState<RecentRace[]>([]);
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null);
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysis[]>([]);
  const [useAi, setUseAi] = useState(false);
  const [v38Config] = useV38Config();
  const [oddsMeta, setOddsMeta] = useState<OddsMeta | null>(null);
  const [autoRefreshOdds, setAutoRefreshOdds] = useState(false);
  const [liveUpdating, setLiveUpdating] = useState(false);
  const [lateOddsAdvice, setLateOddsAdvice] = useState<LateOddsAdvice | null>(
    null,
  );
  const [lastLiveUpdate, setLastLiveUpdate] = useState<string | null>(null);
  const [racePostTimeMs, setRacePostTimeMs] = useState<number | null>(null);
  const [refreshPlan, setRefreshPlan] = useState<PreRaceRefreshPlan>(() =>
    resolvePreRaceRefreshSec(undefined, null),
  );
  const resultBeforeLiveRef = useRef<RaceAnalysisResult | null>(null);
  /** 本場「V3.8 全面分析」結果，作為開跑前首推基準（即時刷新不覆寫） */
  const openingAnalysisRef = useRef<RaceAnalysisResult | null>(null);
  const [openingPrimaryLine, setOpeningPrimaryLine] = useState<string | null>(
    null,
  );
  const [completedRaceIds, setCompletedRaceIds] = useState<Set<string>>(
    new Set(),
  );
  const [overseasSyncing, setOverseasSyncing] = useState(false);
  const [overseasSyncNote, setOverseasSyncNote] = useState<string | null>(null);
  const [raceResults, setRaceResults] = useState<RaceResultsView | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsSyncing, setResultsSyncing] = useState(false);
  const [resultsNote, setResultsNote] = useState<string | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewAdjustments, setReviewAdjustments] = useState<
    AdjustmentRecommendation[] | null
  >(null);
  const [reviewSummary, setReviewSummary] = useState<string | null>(null);
  const [applyingReviewParams, setApplyingReviewParams] = useState(false);
  const [applyReviewParamsNote, setApplyReviewParamsNote] = useState<
    string | null
  >(null);
  const { visible: canAdjustParams } = useIsAdminRacingSettingsVisible();

  const hasOverseasRace = recentRaces.some((r) =>
    isOverseasMarket(r.market),
  );
  const selectedRace = recentRaces.find((r) => r.id === selectedRaceId);
  const isUpcoming = selectedRaceId
    ? !completedRaceIds.has(selectedRaceId)
    : false;

  async function loadOddsMeta(raceId: string) {
    try {
      const res = await fetch(`/api/odds/refresh?raceId=${raceId}`);
      const data = await res.json();
      if (data.latest) {
        setOddsMeta({
          capturedAt: data.latest.capturedAt,
          source: data.latest.source,
          count: data.latest.snapshot?.length ?? 0,
        });
      } else {
        setOddsMeta(null);
      }
    } catch {
      setOddsMeta(null);
    }
  }

  async function refreshOddsOnly(): Promise<boolean> {
    if (!selectedRaceId) return false;
    try {
      const res = await fetch("/api/odds/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raceId: selectedRaceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "刷新賠率失敗");
      setOddsMeta({
        capturedAt: data.capturedAt,
        source: "live",
        count: data.count ?? 0,
      });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "刷新賠率失敗");
      return false;
    }
  }

  async function handleRefreshOdds() {
    if (!selectedRaceId) return;
    setOddsRefreshing(true);
    setError(null);
    try {
      await refreshOddsOnly();
    } finally {
      setOddsRefreshing(false);
    }
  }

  async function runQuickAnalyze(
    previous: RaceAnalysisResult | null,
  ): Promise<RaceAnalysisResult | null> {
    if (!selectedRaceId) return null;
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raceId: selectedRaceId,
          useAi: false,
          refreshOdds: false,
          saveAnalysis: false,
          lateOddsMode: true,
          v38Config,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "分析失敗");
      const { aiNarrative: _n, ...analysis } = data;
      const next = analysis as RaceAnalysisResult;
      setResult(next);
      if (next.oddsCapturedAt) {
        setOddsMeta({
          capturedAt: next.oddsCapturedAt,
          source: next.oddsSource ?? "live",
          count: next.oddsSnapshot?.length ?? 0,
        });
      }
      const advice = buildLateOddsAdvice(
        previous,
        next,
        openingAnalysisRef.current,
      );
      setLateOddsAdvice(advice);
      setLastLiveUpdate(new Date().toISOString());
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "即時分析失敗");
      return null;
    }
  }

  const runLiveUpdateCycle = useCallback(async () => {
    if (!selectedRaceId || !isUpcoming) return;
    setLiveUpdating(true);
    setError(null);
    try {
      const ok = await refreshOddsOnly();
      if (!ok) return;
      const baseline = resultBeforeLiveRef.current;
      const next = await runQuickAnalyze(baseline);
      if (next) resultBeforeLiveRef.current = next;
    } finally {
      setLiveUpdating(false);
    }
  }, [selectedRaceId, isUpcoming, v38Config]);

  const liveCycleRef = useRef(runLiveUpdateCycle);
  liveCycleRef.current = runLiveUpdateCycle;

  async function syncOverseasFromAnalyze() {
    setOverseasSyncing(true);
    setOverseasSyncNote(null);
    setError(null);
    try {
      const res = await fetch("/api/sync/overseas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saveToDb: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "同步失敗");
      setOverseasSyncNote(data.message ?? "同步完成");
      if ((data.racesProcessed ?? 0) === 0) {
        setOverseasSyncNote(
          `未取得海外場次：${(data.errors ?? []).join("；") || "請稍後再試或到資料總表同步"}`,
        );
      }
      await loadContext();
    } catch (e) {
      setOverseasSyncNote(e instanceof Error ? e.message : "同步失敗");
    } finally {
      setOverseasSyncing(false);
    }
  }

  async function loadRaceResults(raceId: string) {
    setResultsLoading(true);
    setResultsNote(null);
    try {
      const res = await fetch(`/api/race-results?raceId=${raceId}`);
      if (res.ok) {
        setRaceResults((await res.json()) as RaceResultsView);
      } else {
        setRaceResults(null);
      }
    } catch {
      setRaceResults(null);
    } finally {
      setResultsLoading(false);
    }
  }

  function handleApplyReviewParamsOneClick() {
    if (!reviewAdjustments?.length) return;
    setApplyingReviewParams(true);
    setApplyReviewParamsNote(null);
    try {
      const prev = loadV38ConfigFromStorage();
      const { config: next, appliedLabels, skippedReason } =
        applyReviewAdjustmentsToConfig(prev, reviewAdjustments);
      if (!appliedLabels.length) {
        setApplyReviewParamsNote(skippedReason ?? "無需變更");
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
      setApplyReviewParamsNote(
        `已套用：${appliedLabels.join("；")}（${changes.length} 項變更）`,
      );
    } catch (e) {
      setApplyReviewParamsNote(
        e instanceof Error ? e.message : "套用失敗",
      );
    } finally {
      setApplyingReviewParams(false);
    }
  }

  async function handlePostRaceReview() {
    if (!selectedRaceId) return;
    setReviewLoading(true);
    setReviewSummary(null);
    setReviewAdjustments(null);
    setError(null);
    try {
      const res = await fetch("/api/analyze/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raceId: selectedRaceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "覆盤失敗");
      const adjs = (data.adjustments ?? []) as AdjustmentRecommendation[];
      setReviewAdjustments(adjs);
      setReviewSummary(
        typeof data.summary === "string" ? data.summary : "覆盤完成",
      );
      localStorage.setItem(REVIEW_ADJUSTMENTS_KEY, JSON.stringify(adjs));
    } catch (e) {
      setError(e instanceof Error ? e.message : "覆盤失敗");
    } finally {
      setReviewLoading(false);
    }
  }

  async function handleSyncRaceResults(scope: "race" | "meeting") {
    if (!selectedRaceId) return;
    setResultsSyncing(true);
    setResultsNote(null);
    setError(null);
    try {
      const res = await fetch("/api/race-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raceId: selectedRaceId, scope }),
      });
      const data = await res.json();
      setResultsNote(data.message ?? (data.ok ? "已更新" : "未取得賽果"));
      if (data.errors?.length) {
        setResultsNote(
          `${data.message}（${(data.errors as string[]).slice(0, 2).join("；")}）`,
        );
      }
      if (data.view) setRaceResults(data.view as RaceResultsView);
      else await loadRaceResults(selectedRaceId);
      await loadContext();
    } catch (e) {
      setResultsNote(e instanceof Error ? e.message : "更新賽果失敗");
    } finally {
      setResultsSyncing(false);
    }
  }

  async function loadContext() {
    const [statsRes, listRes] = await Promise.all([
      fetch("/api/stats"),
      fetch("/api/analyze/list"),
    ]);
    const stats = await statsRes.json();
    const list = await listRes.json();
    const races =
      (stats.analyzeRaces?.length ?? 0) > 0
        ? stats.analyzeRaces
        : stats.recentRaces;
    const deduped: RecentRace[] = [];
    const seen = new Set<string>();
    for (const r of races ?? []) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      deduped.push(r);
    }
    setRecentRaces(deduped);
    setCompletedRaceIds(
      new Set((stats.completedRaces ?? []).map((r: { id: string }) => r.id)),
    );
    setSavedAnalyses(list.analyses ?? []);
    const pickList =
      (stats.analyzeRaces?.length ?? 0) > 0
        ? stats.analyzeRaces
        : stats.recentRaces;
    if (!selectedRaceId && pickList?.[0]?.id) {
      setSelectedRaceId(pickList[0].id);
    }
  }

  useEffect(() => {
    loadContext();
  }, []);

  useEffect(() => {
    if (selectedRaceId) {
      loadOddsMeta(selectedRaceId);
      void loadRaceResults(selectedRaceId);
    } else {
      setRaceResults(null);
    }
    setReviewAdjustments(null);
    setReviewSummary(null);
    setApplyReviewParamsNote(null);
    setLateOddsAdvice(null);
    setRacePostTimeMs(null);
    openingAnalysisRef.current = null;
    resultBeforeLiveRef.current = null;
    setOpeningPrimaryLine(null);
    if (!selectedRaceId) return;
    fetch(`/api/race-timing?raceId=${selectedRaceId}`)
      .then((r) => r.json())
      .then((d) => setRacePostTimeMs(d.postTimeMs ?? null))
      .catch(() => setRacePostTimeMs(null));
  }, [selectedRaceId]);

  useEffect(() => {
    setRefreshPlan(resolvePreRaceRefreshSec(v38Config, racePostTimeMs));
    if (!autoRefreshOdds) return;
    const timer = setInterval(() => {
      setRefreshPlan(resolvePreRaceRefreshSec(v38Config, racePostTimeMs));
    }, 15_000);
    return () => clearInterval(timer);
  }, [
    autoRefreshOdds,
    racePostTimeMs,
    v38Config.preRaceRefreshSecNormal,
    v38Config.preRaceRefreshSecFinal,
    v38Config.preRaceRefreshSecUrgent,
  ]);

  useEffect(() => {
    if (!autoRefreshOdds || !selectedRaceId || !isUpcoming) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timer = setTimeout(async () => {
        if (cancelled) return;
        const plan = resolvePreRaceRefreshSec(v38Config, racePostTimeMs);
        setRefreshPlan(plan);
        await liveCycleRef.current();
        scheduleNext(plan.sec * 1000);
      }, delayMs);
    };

    void (async () => {
      const plan = resolvePreRaceRefreshSec(v38Config, racePostTimeMs);
      setRefreshPlan(plan);
      await liveCycleRef.current();
      scheduleNext(plan.sec * 1000);
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    autoRefreshOdds,
    selectedRaceId,
    isUpcoming,
    racePostTimeMs,
    v38Config.preRaceRefreshSecNormal,
    v38Config.preRaceRefreshSecFinal,
    v38Config.preRaceRefreshSecUrgent,
  ]);

  useEffect(() => {
    if (autoRefreshOdds && result) {
      resultBeforeLiveRef.current = result;
    }
  }, [autoRefreshOdds]);

  async function handleAnalyze() {
    setLoading(true);
    setError(null);
    setResult(null);
    setAiNarrative(null);

    try {
      const body: Record<string, unknown> = { useAi, v38Config };
      if (selectedRaceId) body.raceId = selectedRaceId;

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "分析失敗");

      const { aiNarrative: narrative, ...analysis } = data;
      setResult(analysis as RaceAnalysisResult);
      openingAnalysisRef.current = analysis as RaceAnalysisResult;
      resultBeforeLiveRef.current = analysis as RaceAnalysisResult;
      setOpeningPrimaryLine(
        (analysis as RaceAnalysisResult).tiercePrimary.combination,
      );
      setLateOddsAdvice(null);
      setAiNarrative(narrative ?? null);
      if (analysis.oddsCapturedAt) {
        setOddsMeta({
          capturedAt: analysis.oddsCapturedAt,
          source: analysis.oddsSource ?? "live",
          count: analysis.oddsSnapshot?.length ?? 0,
        });
      }
      await loadContext();
    } catch (err) {
      setError(err instanceof Error ? err.message : "分析失敗");
    } finally {
      setLoading(false);
    }
  }

  const paceLabel = {
    fast: "快步速",
    medium: "中步速",
    slow: "慢步速",
  };

  const biasLabel = {
    inner: "內檔有利",
    mid: "中檔有利",
    outer: "外檔有利",
    neutral: "跑道均衡",
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4 sm:p-6">
        <p className="text-sm text-zinc-600">
          根據 V3.8 框架，推算三重彩、四連環、獨贏、位置、連贏、位置Q 等投注策略。
        </p>
        <AdminRacingSettingsLink className="mt-3 inline-flex min-h-[44px] items-center rounded-xl border border-violet-300 bg-white px-4 py-2 text-sm font-medium text-violet-800 active:bg-violet-50">
          前往參數調整 →
        </AdminRacingSettingsLink>

        {selectedRace && (
          <div className="mt-3 rounded-lg border border-violet-300 bg-white px-4 py-3">
            <p className="text-xs text-zinc-500">目前選定分析場次</p>
            <p className="text-base font-bold text-violet-900">
              {selectedRace.race_date} · {selectedRace.venue} · 第
              {selectedRace.race_no}場
              {selectedRace.distance_m ? ` · ${selectedRace.distance_m}m` : ""}
              {selectedRace.going ? ` · ${selectedRace.going}` : ""}
            </p>
          </div>
        )}

        <CollapsibleBlock
          title="海外轉播 — 進階"
          hint="多數賽馬日可略過"
        >
          <p className="text-sm text-indigo-950">
            下拉清單只顯示<strong>已寫入資料庫</strong>的賽事。未見海外場次時，請先同步當日所有馬會海外轉播（不限單一國家）。
          </p>
          <button
            type="button"
            onClick={() => syncOverseasFromAnalyze()}
            disabled={overseasSyncing || loading}
            className="mt-3 min-h-[44px] rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {overseasSyncing ? "同步海外賽事中…" : "一鍵同步今日海外轉播"}
          </button>
          {overseasSyncNote && (
            <p className="mt-2 text-xs text-indigo-800">{overseasSyncNote}</p>
          )}
          {hasOverseasRace && (
            <p className="mt-2 text-xs font-medium text-emerald-800">
              已載入海外場，請在下拉選場地名含國家／馬場的場次。
            </p>
          )}
        </CollapsibleBlock>

        {recentRaces.length > 0 && (
          <div className="mt-4">
            <label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              選擇賽事
            </label>
            <select
              value={selectedRaceId ?? ""}
              onChange={(e) => setSelectedRaceId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              disabled={loading}
            >
              {recentRaces.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.race_date} · {r.venue} · R{r.race_no}
                  {r.distance_m ? ` · ${r.distance_m}m` : ""}
                  {completedRaceIds.has(r.id) ? " · 已完賽" : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedRaceId && selectedRace && !isOverseasMarket(selectedRace.market) && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-emerald-950">賽果</p>
                <p className="mt-1 text-xs text-emerald-900">
                  從馬會賽果頁寫入名次與派彩；開跑後可按更新。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleSyncRaceResults("race")}
                  disabled={resultsSyncing || loading}
                  className="min-h-[44px] rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {resultsSyncing ? "更新中…" : "更新本場賽果"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncRaceResults("meeting")}
                  disabled={resultsSyncing || loading}
                  className="min-h-[44px] rounded-lg border border-emerald-400 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 disabled:opacity-60"
                >
                  更新本賽馬日全部
                </button>
              </div>
            </div>
            {resultsNote && (
              <p className="mt-2 text-xs text-emerald-800">{resultsNote}</p>
            )}
            {resultsLoading ? (
              <p className="mt-3 text-sm text-emerald-800">載入賽果中…</p>
            ) : raceResults?.hasResults ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm font-bold text-emerald-950">
                  前四名：
                  {raceResults.topFour
                    .map(
                      (e) =>
                        `#${e.horseNo}${e.horseName ? ` ${e.horseName}` : ""}`,
                    )
                    .join(" → ")}
                </p>
                {(raceResults.highlights.tierce ||
                  raceResults.highlights.quartet ||
                  raceResults.highlights.first4) && (
                  <ul className="space-y-1 text-xs text-emerald-900">
                    {raceResults.highlights.tierce && (
                      <li>三重彩：{raceResults.highlights.tierce}</li>
                    )}
                    {raceResults.highlights.quartet && (
                      <li>四連環：{raceResults.highlights.quartet}</li>
                    )}
                    {raceResults.highlights.first4 && (
                      <li>四寶獎：{raceResults.highlights.first4}</li>
                    )}
                  </ul>
                )}
                <div className="overflow-x-auto rounded-lg border border-emerald-200 bg-white">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-emerald-50 text-emerald-800">
                      <tr>
                        <th className="px-3 py-2">名次</th>
                        <th className="px-3 py-2">馬號</th>
                        <th className="px-3 py-2">馬名</th>
                        <th className="px-3 py-2">檔</th>
                        <th className="px-3 py-2">獨贏</th>
                      </tr>
                    </thead>
                    <tbody>
                      {raceResults.entries
                        .filter((e) => e.placing != null)
                        .map((e) => (
                          <tr
                            key={e.horseNo}
                            className="border-t border-emerald-100"
                          >
                            <td className="px-3 py-2 font-semibold">
                              {e.placing}
                            </td>
                            <td className="px-3 py-2">{e.horseNo}</td>
                            <td className="px-3 py-2">{e.horseName || "—"}</td>
                            <td className="px-3 py-2">{e.draw ?? "—"}</td>
                            <td className="px-3 py-2">
                              {e.winOdds ?? "—"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-emerald-900">
                資料庫暫無名次。場次已跑完請按「更新本場賽果」；未開跑則會顯示空白。
              </p>
            )}
          </div>
        )}

        {raceResults?.hasResults &&
          selectedRace &&
          !isOverseasMarket(selectedRace.market) && (
          <div className="mt-4 rounded-xl border border-violet-300 bg-violet-50/90 p-4">
            <p className="text-sm font-semibold text-violet-950">賽後如何調參（建議流程）</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-violet-900">
              <li>
                <strong>賽前</strong>：跑「V3.8 全面分析」並存檔（覆盤會對比當時主推）。
              </li>
              <li>
                <strong>賽後</strong>：已更新賽果 → 按下方「覆盤本場」產生建議。
              </li>
              <li>
                <strong>套用</strong>：管理員可到「參數調整」或下方一鍵套用覆盤建議（全站生效）。
              </li>
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePostRaceReview()}
                disabled={reviewLoading || loading}
                className="min-h-[44px] rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {reviewLoading ? "覆盤中…" : "② 覆盤本場"}
              </button>
              {canAdjustParams &&
                reviewAdjustments &&
                reviewAdjustments.length > 0 && (
                <button
                  type="button"
                  onClick={handleApplyReviewParamsOneClick}
                  disabled={applyingReviewParams || reviewLoading}
                  className="min-h-[44px] rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {applyingReviewParams ? "套用中…" : "③ 一鍵套用參數（管理員）"}
                </button>
              )}
              <AdminRacingSettingsLink className="inline-flex min-h-[44px] items-center rounded-lg border border-violet-400 bg-white px-4 py-2 text-sm font-semibold text-violet-900">
                進階參數
              </AdminRacingSettingsLink>
              <Link
                href={
                  selectedRaceId
                    ? `/racing/review?raceId=${selectedRaceId}`
                    : "/racing/review"
                }
                className="inline-flex min-h-[44px] items-center rounded-lg border border-violet-300 px-4 py-2 text-sm font-medium text-violet-800"
              >
                完整覆盤報告
              </Link>
            </div>
            {reviewSummary && (
              <p className="mt-3 text-xs text-violet-900">{reviewSummary}</p>
            )}
            {applyReviewParamsNote && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                {applyReviewParamsNote}
              </p>
            )}
            {reviewAdjustments && reviewAdjustments.length > 0 && (
              <ul className="mt-2 space-y-2 text-xs text-violet-950">
                {reviewAdjustments
                  .filter((a) => a.priority === "high")
                  .slice(0, 3)
                  .map((a, i) => (
                    <li
                      key={`${a.area}-${i}`}
                      className="rounded-lg border border-violet-200 bg-white px-3 py-2"
                    >
                      <span className="font-semibold">{a.area}</span>：{a.suggestion}
                    </li>
                  ))}
              </ul>
            )}
            {reviewAdjustments?.length === 0 && reviewSummary && (
              <p className="mt-2 text-xs text-violet-800">
                本場無高優先調整項，可維持現有參數。
              </p>
            )}
          </div>
        )}

        <label className="mt-4 flex items-center gap-2 text-sm text-zinc-600">
          <input
            type="checkbox"
            checked={useAi}
            onChange={(e) => setUseAi(e.target.checked)}
            disabled={loading}
            className="rounded border-zinc-300"
          />
          啟用 DeepSeek AI 敘述（需設定 DEEPSEEK_API_KEY）
        </label>

        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-blue-900">獨贏賠率</p>
              <p className="mt-1 text-xs text-blue-800">
                {isUpcoming
                  ? "分析前會自動抓取 HKJC 即時賠率"
                  : "已完賽場次使用賽果最終賠率"}
              </p>
            </div>
            {oddsMeta && (
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-blue-800">
                {ODDS_SOURCE_LABEL[oddsMeta.source ?? ""] ?? oddsMeta.source} ·{" "}
                {oddsMeta.count} 匹
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-blue-950">
            快照時間：<strong>{formatOddsTime(oddsMeta?.capturedAt)}</strong>
          </p>
          {isUpcoming && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={handleRefreshOdds}
                disabled={oddsRefreshing || !selectedRaceId}
                className="min-h-[44px] rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-sm font-medium text-blue-900 active:bg-blue-50 disabled:opacity-60"
              >
                {oddsRefreshing ? "刷新中..." : "刷新即時賠率"}
              </button>
              <label className="flex min-h-[44px] flex-1 items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm text-blue-900">
                <input
                  type="checkbox"
                  checked={autoRefreshOdds}
                  onChange={(e) => setAutoRefreshOdds(e.target.checked)}
                  className="mt-0.5 shrink-0 rounded border-blue-300"
                />
                <span>{liveRefreshCheckboxLabel(refreshPlan)}</span>
              </label>
              <p className="text-xs text-blue-800">
                請先按「V3.8 全面分析」鎖定開跑前首推；即時刷新只會依賠率微調，預設不會自動覆蓋主推。
              </p>
              {(liveUpdating || autoRefreshOdds) && (
                <p className="text-xs text-blue-800">
                  {liveUpdating
                    ? "正在刷新賠率並重算三重彩…"
                    : lastLiveUpdate
                      ? `上次即時更新：${formatOddsTime(lastLiveUpdate)}${
                          refreshPlan.minutesToPost != null &&
                          refreshPlan.minutesToPost > 0
                            ? ` · 距開跑約 ${Math.ceil(refreshPlan.minutesToPost)} 分鐘`
                            : ""
                        }`
                      : racePostTimeMs
                        ? "即時追蹤已開啟，開跑前會自動加速刷新"
                        : "即時追蹤已開啟（未取得開跑時間，使用一般間隔）"}
                </p>
              )}
            </div>
          )}
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading || recentRaces.length === 0}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {loading ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              V3.8 分析中...
            </>
          ) : (
            <>V3.8 全面分析</>
          )}
        </button>

        {recentRaces.length === 0 && (
          <p className="mt-3 text-sm text-amber-800">
            請先提取賽事資料，才能進行分析。
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {lateOddsAdvice && (
        <LateOddsAdvicePanel advice={lateOddsAdvice} />
      )}

      {result && (
        <div className="space-y-4">
          {result.raceContext && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-sm text-teal-950">
              <p className="font-semibold">{result.raceContext.summary}</p>
              {result.raceContext.labels.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-teal-900">
                  {result.raceContext.labels.map((label) => (
                    <li key={label}>· {label}</li>
                  ))}
                </ul>
              )}
              {result.raceContext.upsetMultiplier > 1.05 && (
                <p className="mt-2 text-xs text-teal-800">
                  冷門保底已調至{" "}
                  {Math.round(result.raceContext.effectiveLongshotMin * 100)}%
                  （一般 {Math.round((result.raceContext.effectiveLongshotMin / result.raceContext.upsetMultiplier) * 100)}% ×{" "}
                  {result.raceContext.upsetMultiplier.toFixed(2)}）
                </p>
              )}
            </div>
          )}

          {result.oddsSource && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              本次分析賠率：
              <strong className="ml-1">
                {ODDS_SOURCE_LABEL[result.oddsSource] ?? result.oddsSource}
              </strong>
              {result.oddsCapturedAt && (
                <span className="ml-2 text-blue-700">
                  （{formatOddsTime(result.oddsCapturedAt)}）
                </span>
              )}
            </div>
          )}

          {result.calibrationHint && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
              {result.calibrationHint}
            </div>
          )}

          {result.trueMoneyHint && (
            <div className="rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">
              <p className="font-semibold text-cyan-900">同步真錢</p>
              <p className="mt-1">{result.trueMoneyHint}</p>
            </div>
          )}

          {result.quartetDoubleBanker && (
            <div className="rounded-xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 to-white p-4 sm:p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-emerald-950">
                    四連環 · 雙膽方案
                  </h3>
                  <p className="mt-1 text-xs text-emerald-900">
                    {result.quartetDoubleBanker.summary}
                  </p>
                </div>
                <span className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                  共 {result.quartetDoubleBanker.comboCount} 注
                </span>
              </div>
              <p className="mt-3 rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-emerald-950">
                {result.quartetDoubleBanker.hkjcNotation}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {result.quartetDoubleBanker.bankers.map((b) => (
                  <div
                    key={b.horseNo}
                    className="rounded-lg border border-emerald-200 bg-white/90 px-3 py-2.5"
                  >
                    <p className="text-xs font-semibold text-emerald-800">
                      {b.role}
                    </p>
                    <p className="text-lg font-bold text-zinc-900">
                      {b.horseNo}. {b.horseName}
                      {b.winOdds != null ? (
                        <span className="ml-2 text-sm font-normal text-zinc-500">
                          {b.winOdds}倍
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600">{b.reason}</p>
                    {b.remark && (
                      <p className="mt-1 text-xs font-medium text-rose-700">
                        {b.remark}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                  腳池（配對其餘兩席）
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.quartetDoubleBanker.legPool.map((l) => (
                    <span
                      key={l.horseNo}
                      className={`rounded-full border px-3 py-1 text-sm ${
                        l.fundDecoyLevel === "high"
                          ? "border-rose-400 bg-rose-50 text-rose-950"
                          : l.fundDecoyLevel === "watch"
                            ? "border-amber-400 bg-amber-50 text-amber-950"
                            : "border-emerald-300 bg-emerald-50 text-emerald-950"
                      }`}
                      title={l.reason}
                    >
                      {l.horseNo} {l.horseName}
                      {l.winOdds != null ? ` (${l.winOdds})` : ""}
                      {l.fundDecoyLevel === "high"
                        ? " ·吸資高"
                        : l.fundDecoyLevel === "watch"
                          ? " ·吸資中"
                          : ""}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-3 text-xs text-emerald-900">
                副膽規則：須 A/B 級、概率 ≥ 頭膽 85%；C 級或吸資（中／高）只作腳並標註。
              </p>
              <p className="mt-2 text-xs text-emerald-800">
                馬會下注：選「四連環」→ 設雙膽為上表兩匹，再勾選腳池號碼完成配對。
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-emerald-200 text-xs text-emerald-800">
                      <th className="px-2 py-2">#</th>
                      <th className="px-2 py-2">四連環號碼</th>
                      <th className="px-2 py-2">建議注碼</th>
                      <th className="px-2 py-2">說明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.quartetDoubleBanker.tickets.map((t, i) => (
                      <tr
                        key={t.combination}
                        className="border-b border-emerald-100"
                      >
                        <td className="px-2 py-2 text-zinc-500">{i + 1}</td>
                        <td className="px-2 py-2 font-mono font-bold text-zinc-900">
                          {t.combination}
                        </td>
                        <td className="px-2 py-2">{t.stakeAmount}</td>
                        <td className="px-2 py-2 text-xs text-zinc-600">
                          {t.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.comboProbabilities && (
            <CollapsibleBlock
              title="組合概率（Harville）與 EV — 進階"
              hint="日常投注可略過"
            >
              <div className="sm:p-1">
              <h3 className="sr-only">組合概率</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <ProbRow
                  label="三重彩主推"
                  prob={result.comboProbabilities.tiercePrimary}
                  ev={result.comboProbabilities.ev.tiercePrimary}
                />
                <ProbRow
                  label="三重彩防冷"
                  prob={result.comboProbabilities.tierceBackup}
                />
                <ProbRow
                  label="單T"
                  prob={result.comboProbabilities.trio}
                />
                <ProbRow
                  label="連贏"
                  prob={result.comboProbabilities.quinellaMain}
                  ev={result.comboProbabilities.ev.quinellaMain}
                />
                <ProbRow
                  label="獨贏核心"
                  prob={result.comboProbabilities.winBanker}
                  ev={result.comboProbabilities.ev.winBanker}
                />
              </div>
              </div>
            </CollapsibleBlock>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <InfoCard
              label="步速預測"
              value={paceLabel[result.paceForecast]}
            />
            <InfoCard
              label="跑道偏差"
              value={biasLabel[result.trackBias.bias]}
            />
            <InfoCard label="距離類型" value={result.distanceClass} />
          </div>

          {openingPrimaryLine &&
            openingPrimaryLine !== result.tiercePrimary.combination && (
              <div className="rounded-xl border-2 border-violet-300 bg-violet-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                  開跑前首推（V3.8 全面分析鎖定）
                </p>
                <p className="mt-1 text-xl font-bold text-violet-950">
                  {openingPrimaryLine}
                </p>
                <p className="mt-1 text-xs text-violet-800">
                  下方「主推」為即時臨場重算
                  {result.tierceModel &&
                  result.tierceModel.combination !== result.tiercePrimary.combination
                    ? `；模型 ${result.tierceModel.combination}`
                    : ""}
                  。若要臨場自動改主推，請到 V3.8 參數開啟「被買集群自動覆蓋主推」。
                </p>
              </div>
            )}

          <div className="grid gap-4 md:grid-cols-2">
            <TierceCard
              title={result.tiercePrimary.label}
              combination={result.tiercePrimary.combination}
              reason={result.tiercePrimary.reason}
              variant="primary"
            />
            <TierceCard
              title={result.tierceBackup.label}
              combination={result.tierceBackup.combination}
              reason={result.tierceBackup.reason}
              variant="backup"
            />
          </div>

          {result.tierceLateSteam &&
            result.lateSteamCluster?.active &&
            !result.lateSteamCluster.overrideApplied && (
              <TierceCard
                title={result.tierceLateSteam.label}
                combination={result.tierceLateSteam.combination}
                reason={result.tierceLateSteam.reason}
                variant="backup"
              />
            )}

          {result.lateSteamCluster?.active && (
            <div className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-sm text-orange-950">
              <p className="font-semibold">
                臨場被買集群
                {result.lateSteamCluster.overrideApplied
                  ? "（已覆蓋主推）"
                  : "（建議參考）"}
              </p>
              <p className="mt-1 text-xs text-orange-900">
                {result.lateSteamCluster.steamedCount} 匹被買 · 集群 #
                {result.lateSteamCluster.clusterHorseNos.join("、#")} · 信心{" "}
                {Math.round(result.lateSteamCluster.confidence * 100)}%
              </p>
              {result.tierceModel && (
                <p className="mt-2 text-xs text-orange-800">
                  模型主推：{result.tierceModel.combination}
                </p>
              )}
              {result.tierceLateSteam && !result.lateSteamCluster.overrideApplied && (
                <p className="mt-2 font-medium">
                  被買建議：{result.tierceLateSteam.combination}
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-zinc-700">單T（不分順序）</h3>
            <p className="mt-2 text-lg font-bold text-zinc-900">{result.trioPick}</p>
          </div>

          {result.quartetCombos?.length > 0 && (
            <CollapsibleBlock
              title="四連環 A–F 分散策略（$100）— 進階"
              hint="主買雙膽可只看上方綠色區"
            >
              <StrategyTable
                headers={["組合", "四連環", "理由", "注碼"]}
                rows={result.quartetCombos.map((c) => [
                  c.label,
                  c.combination,
                  c.reason,
                  `${c.stakePct} (${c.stakeAmount})`,
                ])}
              />
            </CollapsibleBlock>
          )}

          {result.winPlaceStrategy && (
            <CollapsibleBlock
              title={`獨贏 / 位置 / 連贏 / 位置Q（${result.winPlaceStrategy.budgetLabel}）— 進階`}
              hint="非主玩法可收合"
            >
              <div className="space-y-4 text-sm">
                <div>
                  <p className="font-semibold text-zinc-800">獨贏</p>
                  <p className="mt-1 text-zinc-700">
                    {result.winPlaceStrategy.win.display}（
                    {result.winPlaceStrategy.win.stake}）
                  </p>
                  <p className="text-xs text-zinc-500">
                    {result.winPlaceStrategy.win.reason}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-zinc-800">位置</p>
                  <ul className="mt-1 space-y-1 text-zinc-700">
                    {result.winPlaceStrategy.place.map((p) => (
                      <li key={p.horseNo}>
                        {p.display}（{p.stake}）— {p.reason}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-zinc-800">連贏</p>
                  <ul className="mt-1 space-y-1 text-zinc-700">
                    {result.winPlaceStrategy.quinella.map((q) => (
                      <li key={q.combination}>
                        {q.display}（{q.stake}）— {q.reason}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-zinc-800">位置Q</p>
                  <p className="mt-1 text-zinc-700">
                    {result.winPlaceStrategy.quinellaPlace.display}（
                    {result.winPlaceStrategy.quinellaPlace.stake}）
                  </p>
                  <p className="text-xs text-zinc-500">
                    {result.winPlaceStrategy.quinellaPlace.reason}
                  </p>
                </div>
              </div>
            </CollapsibleBlock>
          )}

          {result.actualTierce && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
              <h3 className="text-sm font-semibold text-amber-900">實際三重彩</h3>
              <p className="mt-2 text-lg font-bold text-amber-900">
                {result.actualTierce}
              </p>
            </div>
          )}

          {aiNarrative && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
              <h3 className="text-sm font-semibold text-blue-900">AI 分析摘要</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-blue-900">
                {aiNarrative}
              </p>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-zinc-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3">馬號</th>
                  <th className="px-4 py-3">馬名</th>
                  <th className="px-4 py-3">檔位</th>
                  <th className="px-4 py-3">賠率</th>
                  <th className="px-4 py-3">評級</th>
                  <th className="px-4 py-3">概率</th>
                  <th className="px-4 py-3">跑法</th>
                  <th className="px-4 py-3">吸資</th>
                </tr>
              </thead>
              <tbody>
                {result.horseScores.slice(0, 10).map((h) => (
                  <tr key={h.horseNo} className="border-t border-zinc-100">
                    <td className="px-4 py-3 font-semibold">{h.horseNo}</td>
                    <td className="px-4 py-3">{h.horseName}</td>
                    <td className="px-4 py-3">{h.draw}</td>
                    <td className="px-4 py-3">
                      {h.winOdds ? `${h.winOdds}` : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <GradeBadge grade={h.grade} />
                    </td>
                    <td className="px-4 py-3">
                      {(h.adjustedProbability * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">{h.runningStyle}</td>
                    <td className="px-4 py-3 text-xs">
                      <FundDecoyBadge decoy={h.fundDecoy} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <V38Checks checks={result.v38Checks} />
        </div>
      )}

      {savedAnalyses.length > 0 && !result && (
        <div>
          <h3 className="mb-3 text-sm font-semibold text-zinc-700">最近分析紀錄</h3>
          <div className="space-y-2">
            {savedAnalyses.slice(0, 5).map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm"
              >
                <span className="font-medium">
                  {a.race_date} · {a.venue} · R{a.race_no}
                </span>
                <span className="ml-3 text-violet-700">
                  主推：{a.tierce_primary ?? "-"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <FundDecoyReferenceFooter fundDecoyHint={result?.fundDecoyHint} />
    </div>
  );
}

function TierceCard({
  title,
  combination,
  reason,
  variant,
}: {
  title: string;
  combination: string;
  reason: string;
  variant: "primary" | "backup";
}) {
  const colors =
    variant === "primary"
      ? "border-violet-300 bg-violet-50"
      : "border-orange-300 bg-orange-50";

  return (
    <div className={`rounded-xl border p-5 ${colors}`}>
      <h3 className="text-sm font-semibold text-zinc-700">{title}</h3>
      <p className="mt-2 text-2xl font-bold tracking-wide text-zinc-900">
        {combination}
      </p>
      <p className="mt-2 text-sm text-zinc-600">{reason}</p>
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-zinc-900">{value}</div>
    </div>
  );
}

function GradeBadge({ grade }: { grade: string }) {
  const colors: Record<string, string> = {
    A: "bg-emerald-100 text-emerald-800",
    B: "bg-blue-100 text-blue-800",
    C: "bg-amber-100 text-amber-800",
    D: "bg-zinc-100 text-zinc-600",
  };
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-semibold ${colors[grade] ?? colors.D}`}
    >
      {grade}
    </span>
  );
}

function FundDecoyReferenceFooter({
  fundDecoyHint,
}: {
  fundDecoyHint?: string | null;
}) {
  return (
    <div className="mt-8 rounded-xl border border-rose-200 bg-rose-50/50 p-4 sm:p-5 text-sm text-rose-950">
      <h3 className="text-base font-bold text-rose-900">吸資馬說明（參考）</h3>
      <p className="mt-2 text-xs text-rose-800">
        以下為盤口行為啟發式提示，<strong>非</strong>馬會內部資金或操盤證據。準度依賴賽前
        「即時追蹤」累積的獨贏／連贏快照。
      </p>
      {fundDecoyHint && (
        <div className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-2">
          <p className="text-xs font-semibold text-rose-900">本場觀察</p>
          <p className="mt-1 text-sm text-rose-950">{fundDecoyHint}</p>
        </div>
      )}
      <details className="mt-4">
        <summary className="cursor-pointer text-xs font-semibold text-rose-900">
          展開完整說明（標記／集群／副膽規則）
        </summary>
      <ul className="mt-3 list-none space-y-2 text-xs text-rose-900 sm:text-sm">
        <li>
          <span className="font-semibold">標記含義：</span>
          「中」＝可能有單匹熱錢／假熱跡象；「高」＝不宜鎖四連環膽，系統會改膽或降腳並標註
          <strong> 吸資馬</strong>。
        </li>
        <li>
          <span className="font-semibold">常見訊號：</span>
          臨場被買但<strong>不在</strong>多匹同步「被買集群」；主推頭馬有熱錢卻不在集群；開跑前最後
          約 60 秒獨贏回升；獨贏偏熱但連贏（Q）資金熱度跟不上（WIN/Q 背離）；同廐副車搶鏡被買。
        </li>
        <li>
          <span className="font-semibold">對照真錢：</span>
          青色「同步真錢」＝被買集群與模型前排重合，較適合作四連環膽，與吸資標記相反方向。
        </li>
        <li>
          <span className="font-semibold">四連環雙膽：</span>
          副膽須 <strong>A/B 級</strong>且概率 ≥ 頭膽 <strong>85%</strong>；C/D
          級或吸資（中／高）只作腳池（晶片標 ·吸資中／·吸資高）。高吸資不當主／副膽。
        </li>
        <li>
          <span className="font-semibold">參數：</span>
          V3.8 → 臨場被買集群區可調門檻、最後窗口秒數、四連環避吸資膽等。賽後至「賽馬覆盤」可看吸資 vs
          集群入前四率校準。
        </li>
      </ul>
      </details>
    </div>
  );
}

function FundDecoyBadge({
  decoy,
}: {
  decoy?: import("@/types/analysis").FundDecoyAssessment;
}) {
  if (!decoy || decoy.level === "none") {
    return <span className="text-zinc-400">—</span>;
  }
  const cls =
    decoy.level === "high"
      ? "bg-rose-100 text-rose-800"
      : "bg-amber-100 text-amber-900";
  const label = decoy.level === "high" ? "高" : "中";
  return (
    <span
      className={`rounded px-2 py-0.5 font-semibold ${cls}`}
      title={decoy.signals.join("；")}
    >
      {label} {decoy.score}
    </span>
  );
}

function LateOddsAdvicePanel({ advice }: { advice: LateOddsAdvice }) {
  const actionLabel: Record<LateOddsAdvice["action"], string> = {
    keep: "維持主推",
    switch: "改跟新主推",
    dual: "主推 + 防冷",
    watch: "繼續觀察",
  };
  const actionColor: Record<LateOddsAdvice["action"], string> = {
    keep: "bg-emerald-600",
    switch: "bg-red-600",
    dual: "bg-amber-600",
    watch: "bg-blue-600",
  };

  return (
    <div className="rounded-xl border-2 border-orange-300 bg-orange-50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-bold text-orange-950">
          賽前賠率急變 · 投注調整
        </h3>
        <span
          className={`rounded-full px-3 py-0.5 text-xs font-bold text-white ${actionColor[advice.action]}`}
        >
          {actionLabel[advice.action]}
        </span>
        <span className="text-xs text-orange-800">
          {formatOddsTime(advice.updatedAt)}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-orange-200 bg-white p-3">
          <p className="text-xs font-semibold text-orange-800">建議買 · 三重彩主推</p>
          <p className="mt-1 text-lg font-bold text-orange-950">
            {advice.buyPrimary}
          </p>
          {advice.openingPrimary &&
            advice.openingPrimary !== advice.buyPrimary && (
              <p className="mt-1 text-xs font-medium text-violet-800">
                開跑前首推：{advice.openingPrimary}
              </p>
            )}
          {advice.modelPrimary &&
            advice.modelPrimary !== advice.buyPrimary &&
            advice.modelPrimary !== advice.openingPrimary && (
              <p className="mt-1 text-xs text-orange-800">
                臨場模型：{advice.modelPrimary}
              </p>
            )}
          {advice.tiercePrimaryChanged && (
            <p className="mt-1 text-xs text-red-700">
              上一輪：{advice.previousPrimary}
            </p>
          )}
        </div>
        <div className="rounded-lg border border-orange-200 bg-white p-3">
          <p className="text-xs font-semibold text-orange-800">建議買 · 防冷</p>
          <p className="mt-1 text-lg font-bold text-orange-950">
            {advice.buyBackup}
          </p>
        </div>
        <div className="rounded-lg border border-orange-200 bg-white p-3">
          <p className="text-xs font-semibold text-orange-800">建議買 · 單T</p>
          <p className="mt-1 text-sm font-bold text-orange-950">
            {advice.buyTrio}
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-2 text-sm text-orange-950">
        {advice.recommendations.map((r) => (
          <li key={r} className="flex gap-2">
            <span className="text-orange-500">•</span>
            <span>{r}</span>
          </li>
        ))}
      </ul>

      {advice.drifts.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-orange-200 bg-white">
          <table className="min-w-full text-xs">
            <thead className="bg-orange-50 text-orange-800">
              <tr>
                <th className="px-2 py-2 text-left">馬號</th>
                <th className="px-2 py-2 text-left">賠率變化</th>
                <th className="px-2 py-2 text-left">訊號</th>
              </tr>
            </thead>
            <tbody>
              {advice.drifts.slice(0, 6).map((d) => (
                <tr key={d.horseNo} className="border-t border-orange-100">
                  <td className="px-2 py-2 font-medium">
                    #{d.horseNo} {d.horseName}
                  </td>
                  <td className="px-2 py-2">
                    {d.previousOdds.toFixed(1)} → {d.currentOdds.toFixed(1)}
                  </td>
                  <td className="px-2 py-2">
                    {d.signal === "steam" ? "被買 ↓" : "飛車 ↑"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StrategySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-zinc-700">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function StrategyTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: string[][];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-zinc-100">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 align-top text-zinc-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function V38Checks({ checks }: { checks: Record<string, boolean> }) {
  const labels: Record<string, string> = {
    outerMinGuaranteed: "外檔最低概率保障",
    longshotMin5pct: "冷門 ≥20倍 最低 5%",
    hasUnder10xInTop4: "前四含 ≤10倍馬",
    comboAHas3Under10x: "≤10倍馬 ≥3 匹",
    largeField: "大場（≥20匹）",
    noAutoExcludeOuter: "外檔未自動排除",
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-zinc-700">V3.8 合規檢查</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {Object.entries(checks).map(([key, ok]) => (
          <span
            key={key}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              ok
                ? "bg-emerald-100 text-emerald-800"
                : "bg-red-100 text-red-800"
            }`}
          >
            {labels[key] ?? key}: {ok ? "✓" : "✗"}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProbRow({
  label,
  prob,
  ev,
}: {
  label: string;
  prob: number;
  ev?: number | null;
}) {
  return (
    <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 font-bold text-zinc-900">
        {(prob * 100).toFixed(2)}%
      </div>
      {ev != null && (
        <div
          className={`text-xs ${ev >= 0 ? "text-emerald-700" : "text-red-600"}`}
        >
          EV {ev >= 0 ? "+" : ""}
          {(ev * 100).toFixed(1)}%
        </div>
      )}
    </div>
  );
}
