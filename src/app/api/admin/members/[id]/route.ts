import { NextRequest, NextResponse } from "next/server";
import {
  assertCanChangeAdminPlan,
  assertCanDeleteAdmin,
  assertNotSelfDelete,
} from "@/lib/admin/member-guards";
import {
  deleteAdminMember,
  getAdminMember,
  parsePlanInput,
  updateAdminMember,
} from "@/lib/admin/members";
import { isGuardResponse, requireApiAdmin } from "@/lib/auth/api-guard";
import { normalizeProfilePermissions } from "@/lib/auth/permissions";
import { isServiceRoleConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function serviceRoleError() {
  return NextResponse.json(
    {
      error:
        "後台會員管理需要 SUPABASE_SERVICE_ROLE_KEY（僅伺服器使用，勿公開）",
    },
    { status: 503 },
  );
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const admin = await requireApiAdmin();
  if (isGuardResponse(admin)) return admin;
  if (!isServiceRoleConfigured()) return serviceRoleError();

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));

  const existing = await getAdminMember(id);
  if (!existing) {
    return NextResponse.json({ error: "找不到會員" }, { status: 404 });
  }

  const plan = parsePlanInput(body.plan);
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : undefined;
  const permissions =
    body.permissions != null
      ? normalizeProfilePermissions(body.permissions)
      : undefined;

  if (plan && plan !== existing.plan) {
    const blocked = await assertCanChangeAdminPlan(
      id,
      admin.userId,
      plan,
      existing.plan,
    );
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 400 });
    }
  }

  if (displayName !== undefined) {
    if (!displayName || displayName.length > 40) {
      return NextResponse.json(
        { error: "暱稱須為 1～40 字" },
        { status: 400 },
      );
    }
  }

  try {
    const member = await updateAdminMember(id, {
      plan: plan ?? undefined,
      displayName,
      permissions,
    });
    return NextResponse.json({ member });
  } catch (e) {
    const message = e instanceof Error ? e.message : "更新失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const admin = await requireApiAdmin();
  if (isGuardResponse(admin)) return admin;
  if (!isServiceRoleConfigured()) return serviceRoleError();

  const { id } = await context.params;

  const selfBlock = assertNotSelfDelete(id, admin.userId);
  if (selfBlock) {
    return NextResponse.json({ error: selfBlock }, { status: 400 });
  }

  const existing = await getAdminMember(id);
  if (!existing) {
    return NextResponse.json({ error: "找不到會員" }, { status: 404 });
  }

  const adminBlock = await assertCanDeleteAdmin(id, existing.plan);
  if (adminBlock) {
    return NextResponse.json({ error: adminBlock }, { status: 400 });
  }

  try {
    await deleteAdminMember(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "刪除失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}