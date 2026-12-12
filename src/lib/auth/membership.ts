export type MemberPlan = "free" | "pro" | "admin";

export const PLAN_LABEL: Record<MemberPlan, string> = {
  free: "免費會員",
  pro: "專業會員",
  admin: "管理員",
};

export const PLAN_FEATURES: Record<MemberPlan, string[]> = {
  free: [
    "賽馬／足球分析、賽果同步、覆盤與報告",
    "覆盤頁可一鍵套用建議參數",
    "參數調整頁僅管理員",
  ],
  pro: [
    "與免費會員相同（付費權益規劃中）",
    "專業回測批次、優先支援（規劃中）",
  ],
  admin: [
    "免費會員全部功能",
    "賽馬／足球參數調整",
    "HKJC／海外同步與馬名重刷",
  ],
};

export function parseMemberPlan(raw: string | null | undefined): MemberPlan {
  if (raw === "pro" || raw === "admin") return raw;
  return "free";
}