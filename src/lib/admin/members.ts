import { parseMemberPlan, type MemberPlan } from "@/lib/auth/membership";
import {
  normalizeProfilePermissions,
  type ProfilePermissions,
} from "@/lib/auth/permissions";
import { createServiceRoleClient } from "@/lib/supabase/server";

export type AdminMemberRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  plan: MemberPlan;
  permissions: ProfilePermissions;
  createdAt: string;
  updatedAt: string;
};

function mapRow(row: Record<string, unknown>): AdminMemberRow {
  return {
    id: row.id as string,
    email: (row.email as string | null) ?? null,
    displayName: (row.display_name as string | null) ?? null,
    plan: parseMemberPlan(row.plan as string),
    permissions: normalizeProfilePermissions(
      row.permissions as ProfilePermissions,
    ),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function countAdminMembers(): Promise<number> {
  const db = createServiceRoleClient();
  if (!db) return 0;
  const { count, error } = await db
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("plan", "admin");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function listAdminMembers(options: {
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ members: AdminMemberRow[]; total: number }> {
  const db = createServiceRoleClient();
  if (!db) throw new Error("未設定 SUPABASE_SERVICE_ROLE_KEY");

  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);
  const q = options.q?.trim();

  let query = db
    .from("profiles")
    .select(
      "id, email, display_name, plan, permissions, created_at, updated_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (q) {
    const pattern = `%${q.replace(/%/g, "")}%`;
    query = query.or(`email.ilike.${pattern},display_name.ilike.${pattern}`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    members: (data ?? []).map((row) => mapRow(row as Record<string, unknown>)),
    total: count ?? 0,
  };
}

export async function getAdminMember(
  id: string,
): Promise<AdminMemberRow | null> {
  const db = createServiceRoleClient();
  if (!db) throw new Error("未設定 SUPABASE_SERVICE_ROLE_KEY");

  const { data, error } = await db
    .from("profiles")
    .select(
      "id, email, display_name, plan, permissions, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapRow(data as Record<string, unknown>);
}

export async function updateAdminMember(
  id: string,
  patch: {
    plan?: MemberPlan;
    displayName?: string;
    permissions?: ProfilePermissions;
  },
): Promise<AdminMemberRow> {
  const db = createServiceRoleClient();
  if (!db) throw new Error("未設定 SUPABASE_SERVICE_ROLE_KEY");

  const update: Record<string, unknown> = {};
  if (patch.plan != null) update.plan = patch.plan;
  if (patch.displayName != null) update.display_name = patch.displayName;
  if (patch.permissions != null) {
    update.permissions = normalizeProfilePermissions(patch.permissions);
  }

  const { data, error } = await db
    .from("profiles")
    .update(update)
    .eq("id", id)
    .select(
      "id, email, display_name, plan, permissions, created_at, updated_at",
    )
    .single();

  if (error) throw new Error(error.message);
  return mapRow(data as Record<string, unknown>);
}

export async function createAdminMember(input: {
  email: string;
  password: string;
  displayName?: string;
  plan?: MemberPlan;
}): Promise<AdminMemberRow> {
  const db = createServiceRoleClient();
  if (!db) throw new Error("未設定 SUPABASE_SERVICE_ROLE_KEY");

  const email = input.email.trim().toLowerCase();
  const { data: authData, error: authError } = await db.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: input.displayName
      ? { display_name: input.displayName.trim() }
      : undefined,
  });

  if (authError) throw new Error(authError.message);
  const userId = authData.user?.id;
  if (!userId) throw new Error("建立使用者失敗");

  if (input.plan && input.plan !== "free") {
    await db.from("profiles").update({ plan: input.plan }).eq("id", userId);
  }
  if (input.displayName?.trim()) {
    await db
      .from("profiles")
      .update({ display_name: input.displayName.trim() })
      .eq("id", userId);
  }

  const member = await getAdminMember(userId);
  if (!member) throw new Error("找不到新建會員");
  return member;
}

export async function deleteAdminMember(id: string): Promise<void> {
  const db = createServiceRoleClient();
  if (!db) throw new Error("未設定 SUPABASE_SERVICE_ROLE_KEY");

  const { error } = await db.auth.admin.deleteUser(id);
  if (error) throw new Error(error.message);
}

export function parsePlanInput(raw: unknown): MemberPlan | null {
  if (raw === "free" || raw === "pro" || raw === "admin") return raw;
  return null;
}