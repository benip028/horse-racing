import { NextResponse } from "next/server";
import { parseMemberPlan } from "@/lib/auth/membership";
import { createAuthServerClient } from "@/lib/supabase/server-auth";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, user: null, profile: null });
  }

  const supabase = await createAuthServerClient();
  if (!supabase) {
    return NextResponse.json({ configured: false, user: null, profile: null });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ configured: true, user: null, profile: null });
  }

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("display_name, plan, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileRow
    ? {
        displayName: profileRow.display_name as string | null,
        plan: parseMemberPlan(profileRow.plan as string),
        createdAt: profileRow.created_at as string,
        updatedAt: profileRow.updated_at as string,
      }
    : {
        displayName: user.email?.split("@")[0] ?? null,
        plan: parseMemberPlan("free"),
        createdAt: user.created_at,
        updatedAt: user.updated_at ?? user.created_at,
      };

  return NextResponse.json({
    configured: true,
    user: { id: user.id, email: user.email },
    profile,
  });
}