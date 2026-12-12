import { NextRequest, NextResponse } from "next/server";
import {
  createAdminMember,
  listAdminMembers,
  parsePlanInput,
} from "@/lib/admin/members";
import { isGuardResponse, requireApiAdmin } from "@/lib/auth/api-guard";
import { isServiceRoleConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

function serviceRoleError() {
  return NextResponse.json(
    {
      error:
        "後台會員管理需要 SUPABASE_SERVICE_ROLE_KEY（僅伺服器使用，勿公開）",
    },
    { status: 503 },
  );
}

export async function GET(request: NextRequest) {
  const admin = await requireApiAdmin();
  if (isGuardResponse(admin)) return admin;
  if (!isServiceRoleConfigured()) return serviceRoleError();

  const sp = request.nextUrl.searchParams;
  const q = sp.get("q") ?? undefined;
  const limit = Number(sp.get("limit") ?? 50);
  const offset = Number(sp.get("offset") ?? 0);

  try {
    const result = await listAdminMembers({ q, limit, offset });
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "讀取會員列表失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireApiAdmin();
  if (isGuardResponse(admin)) return admin;
  if (!isServiceRoleConfigured()) return serviceRoleError();

  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : undefined;
  const plan = parsePlanInput(body.plan) ?? "free";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "請提供有效電郵" }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "密碼至少 8 字" },
      { status: 400 },
    );
  }

  try {
    const member = await createAdminMember({
      email,
      password,
      displayName,
      plan,
    });
    return NextResponse.json({ member });
  } catch (e) {
    const message = e instanceof Error ? e.message : "建立會員失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}