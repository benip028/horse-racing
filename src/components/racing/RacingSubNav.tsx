"use client";

import ModuleSubNav from "@/components/layout/ModuleSubNav";

const TABS = [
  { href: "/racing", label: "資料總表", exact: true },
  { href: "/racing/analyze", label: "專業分析", exact: false },
  { href: "/racing/review", label: "賽後覆盤", exact: false },
  { href: "/racing/reports", label: "表現報告", exact: false },
  { href: "/racing/settings", label: "參數調整", exact: false },
] as const;

export default function RacingSubNav() {
  return <ModuleSubNav tabs={TABS} accent="emerald" />;
}