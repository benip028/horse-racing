"use client";

import ApplyRecommendedV38Button from "@/components/ApplyRecommendedV38Button";
import Link from "next/link";

/** 開啟此頁即自動寫入建議參數至本機 */
export default function ApplyRecommendedPage() {
  return (
    <div>
      <p className="mb-4 text-sm text-zinc-600">正在依回測寫入建議 V3.8 參數…</p>
      <ApplyRecommendedV38Button autoRun />
      <Link
        href="/racing/settings"
        className="mt-6 inline-block text-sm font-medium text-violet-700 underline"
      >
        返回參數調整
      </Link>
    </div>
  );
}