"use client";

import dynamic from "next/dynamic";

const TiercePanel = dynamic(() => import("@/components/TiercePanel"), {
  ssr: false,
  loading: () => (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-500">
      載入分析面板中...
    </div>
  ),
});

export default function AnalyzeSection() {
  return <TiercePanel />;
}
