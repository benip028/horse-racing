"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_V38_CONFIG,
  V38_PARAM_META,
  loadV38ConfigFromStorage,
  saveV38ConfigToStorage,
  type V38Config,
} from "@/lib/analysis/v38-config";
import {
  applyV38Config,
  clearTuneHistory,
  configsEqual,
  loadTuneHistory,
  rollbackToTuneHistoryEntry,
  sourceLabel,
  type V38TuneHistoryEntry,
} from "@/lib/analysis/v38-tune-history";
import { formatParamValue } from "@/lib/analysis/auto-tune";
import {
  applyV38Preset,
  getV38PresetLabel,
  type V38PresetId,
} from "@/lib/analysis/v38-presets";
import type { AdjustmentRecommendation } from "@/types/analysis";

interface V38TuningPanelProps {
  config: V38Config;
  onChange: (config: V38Config) => void;
  lastAdjustments?: AdjustmentRecommendation[];
  variant?: "page" | "embedded";
}

const PARAM_GROUPS: Array<{ title: string; keys: Array<keyof V38Config> }> = [
  {
    title: "權重與保底",
    keys: ["formWeight", "longshotMin", "longshotMinLong", "outerHotPenalty"],
  },
  {
    title: "馬房與步速",
    keys: ["stableMain", "stableShield", "paceFastFront", "paceSlowBack"],
  },
  {
    title: "檔位偏差",
    keys: [
      "drawBiasInner",
      "drawBiasOuter",
      "drawBiasMid",
      "minOuterSprint",
      "minOuterMile",
      "minOuterLong",
    ],
  },
  {
    title: "分級門檻",
    keys: ["gradeA", "gradeB", "gradeC"],
  },
  {
    title: "Phase 2 擴充",
    keys: [
      "jockeyTrainerBoost",
      "sameCourseBoost",
      "ratingBoost",
      "oddsSteamBoost",
      "oddsDriftPenalty",
      "sectionalBackBoost",
      "lateOddsSteamThreshold",
      "lateOddsSteamBoost",
      "tierceSteamPriority",
    ],
  },
  {
    title: "臨場被買集群",
    keys: [
      "lateOddsFormWeight",
      "lateSteamClusterMinHorses",
      "lateSteamClusterDropPct",
      "lateSteamClusterWindowMin",
      "lateSteamVelocityWindowSec",
      "lateSteamVelocityWeight",
      "lateSteamClusterProbRank",
      "lateSteamClusterMinConfidence",
      "lateSteamClusterAutoOverride",
      "fundDecoyProbPenalty",
      "fundDecoyBlockQuartetBanker",
      "fundDecoyFinalSecWindow",
      "fundDecoyFinalMinuteWeight",
      "fundDecoyWatchScore",
      "fundDecoyHighScore",
      "fundDecoyDemoteTierceHead",
      "preRaceRefreshSecNormal",
      "preRaceRefreshSecFinal",
      "preRaceRefreshSecUrgent",
    ],
  },
  {
    title: "賽道與爆冷",
    keys: [
      "straightDrawWeight",
      "straightFrontBoost",
      "upsetGriffin",
      "upsetClass2",
      "upsetClass5",
      "upsetWetDirtNewJockey",
      "upsetAwtExtra",
      "tierceUpsetWeight",
    ],
  },
];

const PRESET_LABELS: Record<"outer" | "longshot" | "hot" | "pace", string> = {
  outer: "覆盤預設：提高外檔保底",
  longshot: "覆盤預設：提高冷門概率",
  hot: "覆盤預設：加大熱折讓",
  pace: "覆盤預設：加後上加成",
};

function formatValue(v: number, unit: "x" | "%" | "ratio"): string {
  if (unit === "x") return `${v.toFixed(2)}x`;
  if (unit === "ratio") return `${Math.round(v * 100)}%`;
  return `${Math.round(v * 100)}%`;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-HK", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export { loadV38ConfigFromStorage, saveV38ConfigToStorage } from "@/lib/analysis/v38-config";

export default function V38TuningPanel({
  config,
  onChange,
  lastAdjustments = [],
  variant = "page",
}: V38TuningPanelProps) {
  const [open, setOpen] = useState(variant === "page");
  const [history, setHistory] = useState<V38TuneHistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(variant === "page");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sessionStartRef = useRef<V38Config | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshHistory = useCallback(() => {
    setHistory(loadTuneHistory());
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function scheduleManualHistory(next: V38Config) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const baseline = sessionStartRef.current;
      sessionStartRef.current = null;
      if (!baseline || configsEqual(baseline, next)) return;
      applyV38Config(next, {
        source: "manual",
        label: "手動滑桿調整",
        previousConfig: baseline,
      });
      refreshHistory();
    }, 2500);
  }

  function update(key: keyof V38Config, value: number) {
    if (!sessionStartRef.current) {
      sessionStartRef.current = { ...config };
    }
    const next = { ...config, [key]: value };
    onChange(next);
    saveV38ConfigToStorage(next);
    scheduleManualHistory(next);
  }

  function resetDefaults() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    sessionStartRef.current = null;
    const prev = loadV38ConfigFromStorage();
    const next = { ...DEFAULT_V38_CONFIG };
    onChange(next);
    applyV38Config(next, {
      source: "reset",
      label: "還原預設值",
      previousConfig: prev,
    });
    refreshHistory();
  }

  function applyBuiltInPreset(id: V38PresetId) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    sessionStartRef.current = null;
    const prev = loadV38ConfigFromStorage();
    const { config: next, changes } = applyV38Preset(config, id);
    onChange(next);
    applyV38Config(next, {
      source: "preset",
      label: getV38PresetLabel(id),
      previousConfig: prev,
      changes: changes.map((c) => ({
        key: c.key,
        before: c.before,
        after: c.after,
        reason: c.reason,
      })),
    });
    refreshHistory();
  }

  function applyReviewPreset(preset: "outer" | "longshot" | "hot" | "pace") {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    sessionStartRef.current = null;
    const prev = loadV38ConfigFromStorage();
    const next = { ...config };
    if (preset === "outer") {
      next.minOuterSprint = Math.min(0.2, next.minOuterSprint + 0.02);
      next.minOuterMile = Math.min(0.2, next.minOuterMile + 0.02);
      next.minOuterLong = Math.min(0.2, next.minOuterLong + 0.02);
      next.drawBiasOuter = Math.min(1.3, next.drawBiasOuter + 0.05);
    }
    if (preset === "longshot") {
      next.longshotMin = Math.min(0.15, next.longshotMin + 0.03);
      next.longshotMinLong = Math.min(0.2, next.longshotMinLong + 0.03);
    }
    if (preset === "hot") {
      next.outerHotPenalty = Math.max(0.3, next.outerHotPenalty - 0.1);
    }
    if (preset === "pace") {
      next.paceSlowBack = Math.min(1.3, next.paceSlowBack + 0.05);
    }
    onChange(next);
    applyV38Config(next, {
      source: "preset",
      label: PRESET_LABELS[preset],
      previousConfig: prev,
    });
    refreshHistory();
  }

  function handleRollback(entryId: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    sessionStartRef.current = null;
    const restored = rollbackToTuneHistoryEntry(entryId);
    if (restored) {
      onChange(restored);
      refreshHistory();
    }
  }

  function handleClearHistory() {
    if (!window.confirm("確定清除所有調參歷史？此操作無法復原。")) return;
    clearTuneHistory();
    refreshHistory();
    setExpandedId(null);
  }

  const metaMap = new Map(V38_PARAM_META.map((m) => [m.key, m]));
  const currentMatches = (entry: V38TuneHistoryEntry) =>
    configsEqual(config, entry.config);

  const content = (
    <>
      {lastAdjustments.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">
            依覆盤建議快速套用
          </p>
          <p className="mt-1 text-xs text-amber-800">
            來自最近一次賽後覆盤的調整建議
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {lastAdjustments.some((a) => a.area.includes("外檔")) && (
              <PresetBtn label="提高外檔保底" onClick={() => applyReviewPreset("outer")} />
            )}
            {lastAdjustments.some((a) => a.area.includes("冷門")) && (
              <PresetBtn label="提高冷門概率" onClick={() => applyReviewPreset("longshot")} />
            )}
            {lastAdjustments.some((a) => a.area.includes("大熱")) && (
              <PresetBtn label="加大熱折讓" onClick={() => applyReviewPreset("hot")} />
            )}
            {lastAdjustments.some((a) => a.area.includes("步速")) && (
              <PresetBtn label="加後上加成" onClick={() => applyReviewPreset("pace")} />
            )}
          </div>
        </div>
      )}

      <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50/80 p-4">
        <p className="text-sm font-semibold text-sky-900">建議預設（一鍵套用）</p>
        <p className="mt-1 text-xs text-sky-800">
          預設會套用到全日所有場次。同卡若混有草地（例如第 3 場）與 AWT，草地場以場地狀況（Going）為主，勿只靠泥地預設；分析頁語境會顯示「跑道：草地／全天候」。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <PresetBtn
            label="AWT／泥地賽日"
            onClick={() => applyBuiltInPreset("awt-meeting")}
          />
          <PresetBtn
            label="臨場追熱"
            onClick={() => applyBuiltInPreset("live-steam")}
          />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={resetDefaults}
          className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 active:bg-zinc-50"
        >
          還原預設值
        </button>
      </div>

      <section className="mb-6 rounded-xl border border-sky-200 bg-sky-50/50 p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setHistoryOpen(!historyOpen)}
          className="flex w-full items-center justify-between text-left"
        >
          <div>
            <h3 className="text-sm font-semibold text-sky-900">調參歷史</h3>
            <p className="mt-0.5 text-xs text-sky-800">
              共 {history.length} 筆 · 可還原至先前版本
            </p>
          </div>
          <span className="text-sky-600">{historyOpen ? "▲" : "▼"}</span>
        </button>

        {historyOpen && (
          <div className="mt-4 space-y-3">
            {history.length === 0 ? (
              <p className="text-sm text-sky-800/80">
                尚無歷史。手動調整、自動調參或還原預設後會自動記錄。
              </p>
            ) : (
              <ul className="space-y-2">
                {history.map((entry) => {
                  const isCurrent = currentMatches(entry);
                  const isExpanded = expandedId === entry.id;
                  const changeCount = entry.changes?.length ?? 0;

                  return (
                    <li
                      key={entry.id}
                      className="rounded-xl border border-sky-100 bg-white p-3 shadow-sm"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">
                              {sourceLabel(entry.source)}
                            </span>
                            {isCurrent && (
                              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                                目前使用中
                              </span>
                            )}
                            <span className="text-xs text-zinc-500">
                              {formatTimestamp(entry.timestamp)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-zinc-800">
                            {entry.label}
                          </p>
                          {changeCount > 0 && (
                            <p className="mt-0.5 text-xs text-zinc-500">
                              變更 {changeCount} 項參數
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {changeCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : entry.id)
                              }
                              className="min-h-[40px] rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600"
                            >
                              {isExpanded ? "收起" : "詳情"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRollback(entry.id)}
                            disabled={isCurrent}
                            className="min-h-[40px] rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            還原至此
                          </button>
                        </div>
                      </div>

                      {isExpanded && entry.changes && entry.changes.length > 0 && (
                        <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-100 bg-zinc-50/80">
                          <table className="min-w-full text-xs">
                            <thead className="text-zinc-500">
                              <tr>
                                <th className="px-2 py-1.5 text-left">參數</th>
                                <th className="px-2 py-1.5 text-left">調整前</th>
                                <th className="px-2 py-1.5 text-left">調整後</th>
                              </tr>
                            </thead>
                            <tbody>
                              {entry.changes.map((c) => (
                                <tr
                                  key={`${entry.id}-${String(c.key)}`}
                                  className="border-t border-zinc-100"
                                >
                                  <td className="px-2 py-1.5 font-medium text-zinc-700">
                                    {metaMap.get(c.key)?.label ?? c.key}
                                  </td>
                                  <td className="px-2 py-1.5 text-zinc-500">
                                    {formatParamValue(c.key, c.before)}
                                  </td>
                                  <td className="px-2 py-1.5 font-semibold text-sky-800">
                                    {formatParamValue(c.key, c.after)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-red-600 underline-offset-2 hover:underline"
              >
                清除全部歷史
              </button>
            )}
          </div>
        )}
      </section>

      <div className="space-y-6">
        {PARAM_GROUPS.map((group) => (
          <section
            key={group.title}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <h3 className="text-sm font-semibold text-zinc-800">{group.title}</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {group.keys.map((key) => {
                const meta = metaMap.get(key);
                if (!meta) return null;
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="text-sm font-medium leading-snug text-zinc-800">
                        {meta.label}
                      </label>
                      <span className="shrink-0 rounded-lg bg-violet-100 px-2 py-0.5 text-sm font-bold text-violet-800">
                        {formatValue(config[key], meta.unit)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={meta.min}
                      max={meta.max}
                      step={meta.step}
                      value={config[key]}
                      onChange={(e) => update(key, Number(e.target.value))}
                      className="mt-4 h-3 w-full cursor-pointer touch-manipulation accent-violet-600"
                      style={{ minHeight: variant === "page" ? 28 : undefined }}
                    />
                    <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                      {meta.hint}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );

  if (variant === "embedded") {
    return (
      <div className="rounded-xl border border-violet-200 bg-violet-50/40">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
        >
          <div>
            <h3 className="text-sm font-semibold text-violet-900">
              V3.8 手動參數調整
            </h3>
            <p className="mt-0.5 text-xs text-violet-700">
              拖動滑桿調整概率、加成，設定會自動儲存至瀏覽器
            </p>
          </div>
          <span className="text-violet-600">{open ? "▲" : "▼"}</span>
        </button>
        {open && (
          <div className="border-t border-violet-200 px-4 pb-5 pt-4 sm:px-5">
            {content}
          </div>
        )}
      </div>
    );
  }

  return <div>{content}</div>;
}

function PresetBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-sm font-medium text-white active:bg-amber-700"
    >
      {label}
    </button>
  );
}

export function useV38Config() {
  const [config, setConfig] = useState<V38Config>(DEFAULT_V38_CONFIG);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { fetchRuntimeSettings } = await import(
        "@/lib/settings/runtime-config-client"
      );
      const { setRuntimeV38Cache } = await import("@/lib/analysis/v38-config");
      const data = await fetchRuntimeSettings();
      if (cancelled) return;
      const merged = data?.v38 ?? DEFAULT_V38_CONFIG;
      setRuntimeV38Cache(merged);
      setConfig(merged);
    })();
    const onExternal = () => setConfig(loadV38ConfigFromStorage());
    window.addEventListener("hkjc-v38-config-updated", onExternal);
    return () => {
      cancelled = true;
      window.removeEventListener("hkjc-v38-config-updated", onExternal);
    };
  }, []);

  return [config, setConfig] as const;
}
