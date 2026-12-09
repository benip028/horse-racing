import { redirect } from "next/navigation";
import { isSupabaseAuthConfigured } from "@/lib/auth/config";
import { parseMemberPlan, type MemberPlan } from "@/lib/auth/membership";
import { createAuthServerClient } from "@/lib/supabase/server-auth";

export type CurrentMember = {
  userId: string;
  email: string | undefined;
  plan: MemberPlan;
};

export async function getCurrentMember(): Promise<CurrentMember | null> {
  if (!isSupabaseAuthConfigured()) return null;

  const supabase = await createAuthServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    email: user.email,
    plan: parseMemberPlan(profile?.plan as string | undefined),
  };
}

export async function requireAdminMember(
  redirectTo = "/racing/analyze",
): Promise<CurrentMember> {
  const member = await getCurrentMember();
  if (!member) {
    redirect(
      `/login?next=${encodeURIComponent("/racing/settings")}`,
    );
  }
  if (member.plan !== "admin") {
    redirect(redirectTo);
  }
  return member;
}