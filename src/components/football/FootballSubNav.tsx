"use client";

import ModuleSubNav from "@/components/layout/ModuleSubNav";

const TABS = [
  { href: "/football", label: "資料總表", exact: true },
  { href: "/football/analyze", label: "專業分析", exact: false },
  { href: "/football/review", label: "賽後覆盤", exact: false },
  { href: "/football/reports", label: "表現報告", exact: false },
  { href: "/football/settings", label: "參數調整", exact: false },
] as const;

export default function FootballSubNav() {
  return <ModuleSubNav tabs={TABS} accent="sky" />;
}