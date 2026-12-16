"use client";

import ApplyRecommendedV38Button from "@/components/ApplyRecommendedV38Button";
import V38TuningPanel, { useV38Config } from "@/components/V38TuningPanel";
import type { AdjustmentRecommendation } from "@/types/analysis";
import { useEffect, useState } from "react";

export default function RacingSettingsPage() {
  const [config, setConfig] = useV38Config();
  const [lastAdjustments, setLastAdjustments] = useState<AdjustmentRecommendation[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("hkjc_last_review_adjustments");
      if (raw) setLastAdjustments(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">V3.8 參數調整</h1>
        <p className="mt-1 text-sm text-zinc-500">
          僅管理員可調整；變更會寫入 Supabase 全站設定，所有會員分析皆用同一套參數。
        </p>
      </div>

      <div className="mb-6">
        <ApplyRecommendedV38Button />
      </div>

      <V38TuningPanel
        variant="page"
        config={config}
        onChange={setConfig}
        lastAdjustments={lastAdjustments}
      />
    </>
  );
}