export type MemberPlan = "free" | "pro" | "admin";

export const PLAN_LABEL: Record<MemberPlan, string> = {
  free: "免費會員",
  pro: "專業會員",
  admin: "管理員",
};

export const PLAN_FEATURES: Record<MemberPlan, string[]> = {
  free: ["賽馬／足球分析", "賽果同步", "覆盤與報告"],
  pro: ["免費會員全部功能", "優先支援（規劃中）", "進階回測批次（規劃中）"],
  admin: ["全部功能", "後台管理（規劃中）"],
};

export function parseMemberPlan(raw: string | null | undefined): MemberPlan {
  if (raw === "pro" || raw === "admin") return raw;
  return "free";
}