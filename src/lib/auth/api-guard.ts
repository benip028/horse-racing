import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type { MemberFeature } from "@/lib/auth/access";
import { canAccessFeature } from "@/lib/auth/access";
import { isAuthRequired, isSupabaseAuthConfigured } from "@/lib/auth/config";
import { getCurrentMember, type CurrentMember } from "@/lib/auth/session";

export function isGuardResponse(
  value: CurrentMember | NextResponse,
): value is NextResponse {
  return value instanceof NextResponse;
}

/** 已啟用登入時須有 session；未啟用時允許匿名（本機除錯） */
export async function requireApiMember(): Promise<
  CurrentMember | NextResponse
> {
  if (!isAuthRequired()) {
    const member = await getCurrentMember();
    if (member) return member;
    return {
      userId: "anonymous",
      email: undefined,
      plan: "free",
      permissions: {},
    };
  }

  if (!isSupabaseAuthConfigured()) {
    return NextResponse.json(
      { error: "未設定 Supabase Auth" },
      { status: 503 },
    );
  }

  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "請先登入" }, { status: 401 });
  }
  return member;
}

export async function requireApiFeature(
  feature: MemberFeature,
): Promise<CurrentMember | NextResponse> {
  const member = await requireApiMember();
  if (isGuardResponse(member)) return member;
  if (!canAccessFeature(feature, member.plan, member.permissions)) {
    return NextResponse.json(
      { error: "權限不足，需要較高會員等級或管理員" },
      { status: 403 },
    );
  }
  return member;
}

export async function requireApiAdmin(): Promise<
  CurrentMember | NextResponse
> {
  return requireApiFeature("sync.hkjc");
}

/** 可選：SYNC_API_SECRET 與管理員二擇一 */
export async function assertSyncAuthorized(
  request: NextRequest,
): Promise<NextResponse | null> {
  const secret = process.env.SYNC_API_SECRET?.trim();
  if (secret && request.headers.get("x-sync-secret") === secret) {
    return null;
  }
  const admin = await requireApiAdmin();
  if (isGuardResponse(admin)) return admin;
  return null;
}