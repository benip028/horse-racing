import type { MemberPlan } from "@/lib/auth/membership";
import { countAdminMembers } from "@/lib/admin/members";

export async function assertCanChangeAdminPlan(
  targetUserId: string,
  actorUserId: string,
  newPlan: MemberPlan,
  currentTargetPlan: MemberPlan,
): Promise<string | null> {
  if (currentTargetPlan !== "admin" || newPlan === "admin") return null;

  const adminCount = await countAdminMembers();
  if (adminCount <= 1 && targetUserId === actorUserId) {
    return "不可降級唯一的管理員";
  }
  if (adminCount <= 1) {
    return "系統至少需要一名管理員";
  }
  return null;
}

export function assertNotSelfDelete(
  targetUserId: string,
  actorUserId: string,
): string | null {
  if (targetUserId === actorUserId) return "不可刪除自己的帳戶";
  return null;
}

export async function assertCanDeleteAdmin(
  targetUserId: string,
  targetPlan: MemberPlan,
): Promise<string | null> {
  if (targetPlan !== "admin") return null;
  const adminCount = await countAdminMembers();
  if (adminCount <= 1) return "不可刪除唯一的管理員";
  return null;
}