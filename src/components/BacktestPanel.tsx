"use client";

import { useEffect, useState } from "react";
import {
  AdminRacingSettingsLink,
  useIsAdminRacingSettingsVisible,
} from "@/components/auth/AdminRacingSettingsLink";
import type { BacktestSummary } from "@/types/analysis";
import {
  autoTuneFromBacktest,
  formatParamValue,
  type AutoTuneChange,
} from "@/lib/analysis/auto-tune";
import {
  applyV38Preset,
  getV38PresetLabel,
  type V38PresetId,
} from "@/lib/analysis/v38-presets";
import {
  loadV38ConfigFromStorage,
} from "@/lib/analysis/v38-config";
import { applyV38Config } from "@/lib/analysis/v38-tune-history";

export default function BacktestPanel() {
  const { visible: canAdjustParams } = useIsAdminRacingSettingsVisible();
  const [data, setData] = useState<BacktestSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tuning, setTuning] = useState(false);
  const [lastChanges, setLastChanges] = useState<AutoTuneChange[] | null>(null);
  const [tuneMessage, setTuneMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/reports/backtest")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setData(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "載入失敗"))
      .finally(() => setLoading(false));
  }, []);

  function handlePreset(id: V38PresetId) {
    setTuning(true);
    setTuneMessage(null);
    try {
      const current = loadV38ConfigFromStorage();
      const { config, changes } = applyV38Preset(current, id);
      const actionable = changes.filter(
        (c) => Math.abs(c.after - c.before) >= 0.0001,
      );
      if (actionable.length === 0) {
        setTuneMessage("此預設與目前參數相同，無需變更。");
        return;
      }
      applyV38Config(config, {
        source: "preset",
        label: getV38PresetLabel(id),
        previousConfig: current,
        changes: actionable.map((c) => ({
          key: c.key,
          before: c.before,
          after: c.after,
          reason: c.reason,
        })),
      });
      setLastChanges(actionable);
      setTuneMessage(
        `已套用「${getV38PresetLabel(id)}」共 ${actionable.length} 項；建議同步開啟臨場刷新。`,
      );
    } catch (e) {
      setTuneMessage(e instanceof Error ? e.message : "套用預設失敗");
    } finally {
      setTuning(false);
    }
  }

  function handleAutoTune() {
    if (!data) return;
    setTuning(true);
    setTuneMessage(null);

    try {
      const current = loadV38ConfigFromStorage();
      const { config, changes } = autoTuneFromBacktest(data, current);
      const actionable = changes.filter(
        (c) => Math.abs(c.after - c.before) >= 0.0001,
      );

      if (actionable.length === 0) {
        setTuneMessage("分析完成：目前參數已與回測結果大致吻合，無需調整。");
        setLastChanges(changes);
      } else {
        applyV38Config(config, {
          source: "auto-tune",
          label: `自動調參（${actionable.length} 項）`,
          previousConfig: current,
          changes: actionable.map((c) => ({
            key: c.key,
            before: c.before,
            after: c.after,
            reason: c.reason,
          })),
        });
        setLastChanges(actionable);
        setTuneMessage(
          `已自動調整 ${actionable.length} 項參數並儲存。可在「參數」頁查看歷史或還原。`,
        );
      }
    } catch (e) {
      setTuneMessage(e instanceof Error ? e.message : "自動調參失敗");
    } finally {
      setTuning(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        載入回測報告中...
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

  if (!data || data.totalReviews === 0) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        尚無覆盤數據。請先對已完賽場次執行「賽後覆盤」，累積至少 5 場後再查看報告。
      </div>
    );
  }

  const canAutoTune = data.totalReviews >= 5;

  return (
    <div className="space-y-6">
      {canAdjustParams ? (
      <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-emerald-900">一鍵自動調參（管理員）</h2>
        <p className="mt-1 text-sm text-emerald-800">
          依下方回測結果微調 V3.8，寫入 Supabase 全站設定；可在「參數」頁查看歷史或還原。
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={handleAutoTune}
            disabled={tuning || !canAutoTune}
            className="min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white active:bg-emerald-700 disabled:opacity-50"
          >
            {tuning ? "分析調整中..." : "依表現報告自動調參"}
          </button>
          <button
            type="button"
            onClick={() => handlePreset("awt-meeting")}
            disabled={tuning}
            className="min-h-[44px] rounded-xl border border-sky-300 bg-sky-50 px-5 py-2.5 text-sm font-semibold text-sky-900 disabled:opacity-50"
          >
            套用 AWT 賽日建議
          </button>
          <button
            type="button"
            onClick={() => handlePreset("live-steam")}
            disabled={tuning}
            className="min-h-[44px] rounded-xl border border-orange-300 bg-orange-50 px-5 py-2.5 text-sm font-semibold text-orange-900 disabled:opacity-50"
          >
            臨場追熱預設
          </button>
          <AdminRacingSettingsLink className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-emerald-300 bg-white px-5 py-2.5 text-sm font-medium text-emerald-900">
            查看參數設定 →
          </AdminRacingSettingsLink>
        </div>
        {!canAutoTune && (
          <p className="mt-2 text-xs text-amber-800">
            依回測自動調參需至少 5 場覆盤（目前 {data.totalReviews} 場）；可先按「AWT
            賽日建議」或累積覆盤後再跑自動調參。
          </p>
        )}
        {tuneMessage && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-emerald-900">
            {tuneMessage}
          </p>
        )}
        {lastChanges && lastChanges.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-lg border border-emerald-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-emerald-50/80 text-xs uppercase text-emerald-800">
                <tr>
                  <th className="px-3 py-2 text-left">參數</th>
                  <th className="px-3 py-2 text-left">調整前</th>
                  <th className="px-3 py-2 text-left">調整後</th>
                  <th className="px-3 py-2 text-left">原因</th>
                </tr>
              </thead>
              <tbody>
                {lastChanges.map((c) => (
                  <tr key={`${c.key}-${c.reason}`} className="border-t border-emerald-100">
                    <td className="px-3 py-2 font-medium">{c.label}</td>
                    <td className="px-3 py-2 text-zinc-500">
                      {c.key === "formWeight" || c.before !== c.after
                        ? formatParamValue(c.key, c.before)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 font-semibold text-emerald-800">
                      {c.before !== c.after
                        ? formatParamValue(c.key, c.after)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-zinc-600">{c.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : (
        <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
          V3.8 參數調整僅限管理員；你可查看下方統計，實際調參請由管理員在「參數調整」或表現報告處理。
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="覆盤場次" value={String(data.totalReviews)} />
        <MetricCard
          label="平均前四重合"
          value={`${data.avgTop4Overlap.toFixed(1)}/4 (${data.avgScorePct.toFixed(0)}%)`}
        />
        <MetricCard
          label="三重彩命中率"
          value={`${(data.tierceHitRate * 100).toFixed(1)}%`}
        />
        <MetricCard
          label="被買集群命中率"
          value={
            data.lateSteamClusterRate > 0
              ? `${(data.lateSteamTierceHitRate * 100).toFixed(1)}%`
              : "—"
          }
          sub={
            data.lateSteamClusterRate > 0
              ? `${Math.round(data.lateSteamClusterRate * data.totalReviews)} 場有集群`
              : "需累積覆盤"
          }
        />
        <MetricCard
          label="獨贏命中率"
          value={`${(data.winHitRate * 100).toFixed(1)}%`}
        />
        <MetricCard
          label="連贏命中率"
          value={`${(data.quinellaHitRate * 100).toFixed(1)}%`}
        />
        <MetricCard
          label="單T命中率"
          value={`${(data.trioHitRate * 100).toFixed(1)}%`}
        />
        <MetricCard
          label="模擬獨贏 ROI"
          value={`${data.simulatedWinRoi >= 0 ? "+" : ""}${(data.simulatedWinRoi * 100).toFixed(1)}%`}
          highlight={data.simulatedWinRoi >= 0 ? "good" : "bad"}
        />
        {data.baselineModel?.trained && (
          <MetricCard
            label="統計基線準確度"
            value={`${(data.baselineModel.accuracy * 100).toFixed(1)}%`}
            sub={`n=${data.baselineModel.sampleSize}`}
          />
        )}
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-zinc-900">概率校准</h2>
        <p className="mt-1 text-sm text-zinc-500">{data.calibration.recommendation}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-2 py-2 text-left">級別</th>
                <th className="px-2 py-2 text-left">預測概率</th>
                <th className="px-2 py-2 text-left">實際前四率</th>
                <th className="px-2 py-2 text-left">樣本</th>
                <th className="px-2 py-2 text-left">誤差</th>
              </tr>
            </thead>
            <tbody>
              {data.calibration.buckets.map((b) => (
                <tr key={b.grade} className="border-t border-zinc-100">
                  <td className="px-2 py-2 font-bold">{b.grade}</td>
                  <td className="px-2 py-2">
                    {b.sampleSize ? `${Math.round(b.predictedAvgProb * 100)}%` : "—"}
                  </td>
                  <td className="px-2 py-2">
                    {b.sampleSize ? `${Math.round(b.actualTop4Rate * 100)}%` : "—"}
                  </td>
                  <td className="px-2 py-2">{b.sampleSize || "—"}</td>
                  <td className="px-2 py-2">
                    {b.sampleSize
                      ? `${b.calibrationError > 0 ? "+" : ""}${Math.round(b.calibrationError * 100)}%`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <GroupTable
          title="按場地"
          rows={data.byVenue.map((v) => ({
            label: v.venue,
            races: v.races,
            top4: `${v.top4Pct}%`,
            tierce: `${v.tierceHit}%`,
          }))}
        />
        <GroupTable
          title="按途程"
          rows={data.byDistance.map((d) => ({
            label: d.distanceClass,
            races: d.races,
            top4: `${d.top4Pct}%`,
            tierce: `${d.tierceHit}%`,
          }))}
        />
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: "good" | "bad";
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <div className="text-xs text-zinc-500">{label}</div>
      <div
        className={`mt-1 text-xl font-bold ${
          highlight === "good"
            ? "text-emerald-700"
            : highlight === "bad"
              ? "text-red-600"
              : "text-zinc-900"
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-xs text-zinc-400">{sub}</div>}
    </div>
  );
}

function GroupTable({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; races: number; top4: string; tierce: string }>;
}) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-6">
      <h3 className="font-semibold text-zinc-800">{title}</h3>
      <table className="mt-3 min-w-full text-sm">
        <thead className="text-xs uppercase text-zinc-500">
          <tr>
            <th className="py-2 text-left">分組</th>
            <th className="py-2 text-left">場次</th>
            <th className="py-2 text-left">前四率</th>
            <th className="py-2 text-left">三重彩</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-zinc-100">
              <td className="py-2">{r.label}</td>
              <td className="py-2">{r.races}</td>
              <td className="py-2">{r.top4}</td>
              <td className="py-2">{r.tierce}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
