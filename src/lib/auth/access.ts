import type { MemberPlan } from "@/lib/auth/membership";
import type { ProfilePermissions } from "@/lib/auth/permissions";

export type MemberFeature =
  | "racing.analyze"
  | "racing.review"
  | "racing.reports"
  | "racing.settings"
  | "football.analyze"
  | "football.review"
  | "football.reports"
  | "football.settings"
  | "sync.hkjc"
  | "sync.overseas"
  | "sync.backfill";

export const MEMBER_FEATURES: MemberFeature[] = [
  "racing.analyze",
  "racing.review",
  "racing.reports",
  "racing.settings",
  "football.analyze",
  "football.review",
  "football.reports",
  "football.settings",
  "sync.hkjc",
  "sync.overseas",
  "sync.backfill",
];

export const MEMBER_FEATURE_LABEL: Record<MemberFeature, string> = {
  "racing.analyze": "賽馬分析",
  "racing.review": "賽馬覆盤",
  "racing.reports": "賽馬報告",
  "racing.settings": "賽馬參數",
  "football.analyze": "足球分析",
  "football.review": "足球覆盤",
  "football.reports": "足球報告",
  "football.settings": "足球參數",
  "sync.hkjc": "HKJC 同步",
  "sync.overseas": "海外同步",
  "sync.backfill": "馬名重刷",
};

const FEATURE_MIN_PLAN: Record<MemberFeature, MemberPlan> = {
  "racing.analyze": "free",
  "racing.review": "free",
  "racing.reports": "free",
  "racing.settings": "admin",
  "football.analyze": "free",
  "football.review": "free",
  "football.reports": "free",
  "football.settings": "admin",
  "sync.hkjc": "admin",
  "sync.overseas": "admin",
  "sync.backfill": "admin",
};

const PLAN_RANK: Record<MemberPlan, number> = {
  free: 0,
  pro: 1,
  admin: 2,
};

export function planMeets(min: MemberPlan, actual: MemberPlan): boolean {
  return PLAN_RANK[actual] >= PLAN_RANK[min];
}

export function canAccessFeature(
  feature: MemberFeature,
  plan: MemberPlan,
  overrides?: ProfilePermissions | null,
): boolean {
  const deny = overrides?.deny ?? [];
  if (deny.includes(feature)) return false;
  const allow = overrides?.allow ?? [];
  if (allow.includes(feature)) return true;
  return planMeets(FEATURE_MIN_PLAN[feature], plan);
}

export function minPlanForFeature(feature: MemberFeature): MemberPlan {
  return FEATURE_MIN_PLAN[feature];
}