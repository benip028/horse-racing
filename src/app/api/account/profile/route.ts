import { NextRequest, NextResponse } from "next/server";
import { createAuthServerClient } from "@/lib/supabase/server-auth";

export async function PATCH(request: NextRequest) {
  const supabase = await createAuthServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "未設定 Supabase" }, { status: 400 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "請先登入" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";

  if (!displayName || displayName.length > 40) {
    return NextResponse.json(
      { error: "暱稱須為 1～40 字" },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, displayName });
}