"use client";

import ModuleSubNav from "@/components/layout/ModuleSubNav";
import { useMemberPlan } from "@/components/auth/useMemberPlan";

const BASE_TABS = [
  { href: "/football", label: "資料總表", exact: true },
  { href: "/football/analyze", label: "專業分析", exact: false },
  { href: "/football/review", label: "賽後覆盤", exact: false },
  { href: "/football/reports", label: "表現報告", exact: false },
] as const;

const ADMIN_TAB = {
  href: "/football/settings",
  label: "參數調整",
  exact: false as const,
};

export default function FootballSubNav() {
  const { isAdmin, loading } = useMemberPlan();
  const tabs = loading || !isAdmin ? [...BASE_TABS] : [...BASE_TABS, ADMIN_TAB];
  return <ModuleSubNav tabs={tabs} accent="sky" />;
}