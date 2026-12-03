"use client";

import dynamic from "next/dynamic";

const PostRaceReviewPanel = dynamic(
  () => import("@/components/PostRaceReviewPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-500">
        載入賽後覆盤面板中...
      </div>
    ),
  },
);

export default function PostRaceReviewSection() {
  return <PostRaceReviewPanel />;
}
