"use client";

import { useEffect, useState } from "react";
import type { V38Config } from "@/lib/analysis/v38-config";
import {
  loadV38ConfigFromStorage,
  V38_CONFIG_STORAGE_KEY,
} from "@/lib/analysis/v38-config";
import { formatParamValue } from "@/lib/analysis/auto-tune";
import { applyV38Config } from "@/lib/analysis/v38-tune-history";

interface RecommendedResponse {
  config: V38Config;
  baseLabel: string;
  report: {
    totalReviews: number;
    avgTop4Overlap: number;
  };
  changesFromDefault: Array<{
    key: keyof V38Config;
    before: number;
    after: number;
  }>;
}

export default function ApplyRecommendedV38Button({
  autoRun = false,
}: {
  autoRun?: boolean;
}) {
  const [loading, setLoading] = useState(autoRun);
  const [message, setMessage] = useState<string | null>(null);
  const [details, setDetails] = useState<string[] | null>(null);

  async function applyRecommended() {
    setLoading(true);
    setMessage(null);
    setDetails(null);
    try {
      const res = await fetch("/api/v38/recommended", { cache: "no-store" });
      const data = (await res.json()) as RecommendedResponse & {
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "取得建議參數失敗");

      const prev = loadV38ConfigFromStorage();
      const changes = data.changesFromDefault.map((c) => ({
        key: c.key,
        before: prev[c.key],
        after: data.config[c.key],
        reason: `建議值（預設 ${formatParamValue(c.key, c.before)}）`,
      }));

      applyV38Config(data.config, {
        source: "auto-tune",
        label: data.baseLabel,
        previousConfig: prev,
        changes,
      });
      window.dispatchEvent(new Event("hkjc-v38-config-updated"));

      setMessage(
        `已寫入建議參數（${data.baseLabel}；覆盤 ${data.report.totalReviews} 場，平均前四重合 ${data.report.avgTop4Overlap.toFixed(2)}/4）。下一場分析即生效。`,
      );
      setDetails(
        data.changesFromDefault.slice(0, 12).map(
          (c) =>
            `${String(c.key)}：${formatParamValue(c.key, c.before)} → ${formatParamValue(c.key, c.after)}`,
        ),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "套用失敗");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (autoRun) void applyRecommended();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 僅在自動套用頁執行一次
  }, [autoRun]);

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4">
      <p className="text-sm font-semibold text-emerald-950">系統建議參數</p>
      <p className="mt-1 text-xs text-emerald-900">
        由預設出發，依你資料庫覆盤與概率校准合併計算（不疊加本機已偏移的舊值，避免越調越偏）。
      </p>
      <button
        type="button"
        onClick={() => applyRecommended()}
        disabled={loading}
        className="mt-3 min-h-[44px] rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {loading ? "計算並套用中…" : "一鍵套用建議參數"}
      </button>
      {message && (
        <p className="mt-3 text-sm text-emerald-950">{message}</p>
      )}
      {details && details.length > 0 && (
        <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-emerald-900">
          {details.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-emerald-800">
        儲存鍵：{V38_CONFIG_STORAGE_KEY}（可於調參歷史還原）
      </p>
    </div>
  );
}