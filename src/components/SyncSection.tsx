"use client";

import dynamic from "next/dynamic";

const SyncPanel = dynamic(() => import("@/components/SyncPanel"), {
  ssr: false,
  loading: () => (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-500">
      載入提取面板中...
    </div>
  ),
});

export default function SyncSection() {
  return <SyncPanel />;
}
